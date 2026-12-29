// Notifications (v0.5.0, us-diari ticket 02): task assigned, client comment, due-soon daily digest, long session.
// Always in the in-app inbox; by email too when SMTP is configured and the person keeps it on. A notification is only
// created for someone who can see the resource, and it stores the resource's name, never content (e.g. comment text).
import { and, count, countDistinct, desc, eq, exists, inArray, isNull, lt, ne, notInArray, or, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../database'
import {
  CLIENT_NOTIFICATION_KINDS, clientAsks, clientRequests, comments, deliverableVersions, deliverables, EMAIL_OFF_KINDS, internalMemberships, NOTIFICATION_KINDS, PUSH_DEFAULT_KINDS, TEAM_NOTIFICATION_KINDS, notificationPreferences, notifications, projects, tasks, timeEntries, user,
} from '../database/schema'
import ca from '../../i18n/locales/ca.json'
import { addDays, toZoned } from '../../shared/utils/tz'
import type { NoticeOrder } from '../../shared/utils/notice-order'
import { type Actor, activePeople, loadActor } from './access/actor'
import { fail } from './errors'
import { enqueueMail, fill } from './mail'
import { notificationHeadline } from './notify-text'
import { sharedFile } from './portal/access'
import { outwardTitle } from './portal/conversations'
import { portalRecipients, readerSees } from './portal/readers'
import { requireVisibleProject } from './projects'
import { enqueuePush } from './push/outbox'
import { getSettings } from './settings'
import { listTasks, requireVisibleTask } from './tasks'

export type NotificationKind = typeof NOTIFICATION_KINDS[number]
const OPEN = ['pending', 'ready', 'in_progress', 'blocked', 'in_review'] as const
const appUrl = () => (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, '')

/** The recipient as an actor, or null if they cannot be notified (deactivated, not internal). */
export async function recipient(userId: string, db: DbOrTx = getDb()) {
  try {
    const a = await loadActor(userId, db)
    return a.role === 'client' ? null : a
  }
  catch { return null }
}
const sees = async (check: () => Promise<unknown>) => check().then(() => true, () => false)

/** A client's notice is about one project, and shows (and is mailed) only while they can see it. */
type Audience =
  | { kind: typeof CLIENT_NOTIFICATION_KINDS[number], projectId: string }
  | { kind: typeof TEAM_NOTIFICATION_KINDS[number], projectId?: never }
export type NotifyInput = Audience & {
  userId: string, title: string, resourceType: string, resourceId: string, path: string, dedupeKey?: string
  /** Whoever did it, shown beside the notice to the team; left out when nobody did (a schedule, an automation rule). */
  actorId?: string | null
  /** Client notices use their own mail template (portal-client 05); these are its variables (never content). */
  clientMail?: { template: 'clientPublished' | 'clientReply' | 'clientComment' | 'clientReminder', vars: Record<string, string> }
}
/** Who a notice is by: the person or agent acting, nobody when an automation rule runs as its creator. */
export const doneBy = (actor: Pick<Actor, 'userId' | 'automation'>) => (actor.automation ? null : actor.userId)
const isClientKind = (k: string) => (CLIENT_NOTIFICATION_KINDS as readonly string[]).includes(k)
export const kindsFor = (actor: { role: string }) => (actor.role === 'client' ? CLIENT_NOTIFICATION_KINDS : TEAM_NOTIFICATION_KINDS) as readonly NotificationKind[]

export async function notify(db: DbOrTx, n: NotifyInput) {
  const [row] = await db.insert(notifications).values({
    userId: n.userId, kind: n.kind, title: n.title, resourceType: n.resourceType, resourceId: n.resourceId, path: n.path, projectId: n.projectId, dedupeKey: n.dedupeKey ?? null, actorId: n.actorId ?? null,
  }).onConflictDoNothing().returning({ id: notifications.id })
  if (!row) return false
  const [pref] = await db.select({ email: notificationPreferences.email, push: notificationPreferences.push }).from(notificationPreferences)
    .where(and(eq(notificationPreferences.userId, n.userId), eq(notificationPreferences.kind, n.kind)))
  const [u] = await db.select({ email: user.email, kind: user.kind }).from(user).where(eq(user.id, n.userId))
  const byEmail = emailOn(n.kind, pref?.email)
  if (byEmail && n.clientMail) {
    await enqueueMail(db, n.clientMail.template, u!.email, n.clientMail.vars, { readerId: n.userId, projectId: n.projectId! })
  }
  else if (byEmail && u?.kind === 'person' && !isClientKind(n.kind)) {
    await enqueueMail(db, 'notification', u.email, { headline: notificationHeadline(n.kind, n.title), link: `${appUrl()}${n.path}` })
  }
  // Push (installable-app 06): the team's people only, for the kinds each person keeps on, to each of their devices.
  if (u?.kind === 'person' && !isClientKind(n.kind) && pushOn(n.kind, pref?.push)) {
    await enqueuePush(db, { notificationId: row.id, userId: n.userId, kind: n.kind })
  }
  return true
}

/** Called after a task is created or reassigned. Self-assignment and invisible tasks do not notify. */
export async function notifyTaskAssigned(actor: Actor, task: { id: string, title: string, projectId: string, assigneeId: string | null }) {
  if (!task.assigneeId || task.assigneeId === actor.userId) return
  const to = await recipient(task.assigneeId)
  if (!to || !(await sees(() => requireVisibleTask(to, task.id)))) return
  await notify(getDb(), { userId: to.userId, kind: 'task_assigned', title: task.title, resourceType: 'task', resourceId: task.id, path: `/projects/${task.projectId}?task=${task.id}`, actorId: doneBy(actor) })
}

/** A client commented on a deliverable: its project's owner, its creator and the team members who discussed it. */
export async function notifyClientComment(db: DbOrTx, deliverableId: string, authorId: string) {
  const [d] = await db.select({ id: deliverables.id, title: deliverables.title, projectId: deliverables.projectId, createdBy: deliverables.createdBy, ownerId: projects.ownerId })
    .from(deliverables).innerJoin(projects, eq(projects.id, deliverables.projectId)).where(eq(deliverables.id, deliverableId))
  if (!d) return
  const authors = await db.selectDistinct({ id: comments.authorId }).from(comments).innerJoin(user, eq(user.id, comments.authorId))
    .where(and(eq(comments.resourceType, 'deliverable'), eq(comments.resourceId, deliverableId), ne(user.role, 'client')))
  for (const id of new Set([d.ownerId, d.createdBy, ...authors.map(a => a.id)])) {
    const to = await recipient(id, db)
    if (!to || !(await sees(() => requireVisibleProject(to, d.projectId, db)))) continue
    await notify(db, { userId: id, kind: 'client_comment', title: d.title, resourceType: 'deliverable', resourceId: d.id, path: `/projects/${d.projectId}`, actorId: authorId })
  }
}

/**
 * The client approved or asked for changes on a version: the project owner and whoever published it (if they can
 * still see the project). Only the deliverable's name and version number, never the comment.
 */
export async function notifyVersionDecision(db: DbOrTx, versionId: string, decision: 'approved' | 'changes_requested', decisionId: string, decidedBy: string) {
  const [v] = await db.select({ number: deliverableVersions.number, publishedBy: deliverableVersions.publishedBy, deliverableId: deliverables.id, title: deliverables.title, projectId: deliverables.projectId, ownerId: projects.ownerId })
    .from(deliverableVersions).innerJoin(deliverables, eq(deliverables.id, deliverableVersions.deliverableId))
    .innerJoin(projects, eq(projects.id, deliverables.projectId)).where(eq(deliverableVersions.id, versionId))
  if (!v) return
  for (const id of new Set([v.ownerId, v.publishedBy].filter(Boolean) as string[])) {
    const to = await recipient(id, db)
    if (!to || !(await sees(() => requireVisibleProject(to, v.projectId, db)))) continue
    await notify(db, {
      userId: id, kind: decision === 'approved' ? 'version_approved' : 'version_changes_requested', title: `${v.title} v${v.number}`,
      resourceType: 'deliverable', resourceId: v.deliverableId, path: `/projects/${v.projectId}`, dedupeKey: `decision:${decisionId}`, actorId: decidedBy,
    })
  }
}

/** A client sent what was asked: the project owner, and who wrote and published the ask (if they still see the project). */
export async function notifyAskAnswered(db: DbOrTx, askId: string, answerId: string, sentBy: string) {
  const [a] = await db.select({ title: clientAsks.title, authorId: clientAsks.authorId, publishedBy: clientAsks.publishedBy, projectId: clientAsks.projectId, ownerId: projects.ownerId })
    .from(clientAsks).innerJoin(projects, eq(projects.id, clientAsks.projectId)).where(eq(clientAsks.id, askId))
  if (!a) return
  for (const id of new Set([a.ownerId, a.authorId, a.publishedBy].filter(Boolean) as string[])) {
    const to = await recipient(id, db)
    if (!to || !(await sees(() => requireVisibleProject(to, a.projectId, db)))) continue
    await notify(db, {
      userId: id, kind: 'client_ask_answered', title: a.title, resourceType: 'client_ask', resourceId: askId, path: `/projects/${a.projectId}?tab=portal`,
      dedupeKey: `ask_answer:${answerId}`, actorId: sentBy,
    })
  }
}

/** A reminder of something still waiting for the client, to each person who can see it. Once a day per element. */
export async function notifyPortalReminder(db: DbOrTx, what: { resourceType: string, resourceId: string, title: string, path: string, day: string, projectId: string, project: string }, readers: { id: string }[]) {
  for (const r of readers) {
    await notify(db, {
      userId: r.id, kind: 'portal_reminder', projectId: what.projectId, title: what.title, resourceType: what.resourceType, resourceId: what.resourceId, path: what.path,
      dedupeKey: `remind:${what.resourceId}:${what.day}`, clientMail: { template: 'clientReminder', vars: { project: what.project, title: what.title, link: portalLink(what.path) } },
    })
  }
}

/** An untitled request on a notice says its project too, never the message's words: two of them must not read alike. */
function noticeTitle(r: Parameters<typeof outwardTitle>[0], project: string) {
  const title = outwardTitle(r)
  return title === r.title ? title : `${title} · ${project}`
}

/**
 * A client opened a request (owner) or replied to one (owner + team members who have written in it). Only the
 * request's title, never the message.
 */
export async function notifyRequestEvent(db: DbOrTx, requestId: string, kind: 'client_request' | 'client_request_reply', dedupeKey: string, authorId: string) {
  const [r] = await db.select({ id: clientRequests.id, kind: clientRequests.kind, title: clientRequests.title, body: clientRequests.body, projectId: clientRequests.projectId, ownerId: projects.ownerId, projectName: projects.name })
    .from(clientRequests).innerJoin(projects, eq(projects.id, clientRequests.projectId)).where(eq(clientRequests.id, requestId))
  if (!r) return
  const team = kind === 'client_request_reply'
    ? (await db.selectDistinct({ id: comments.authorId }).from(comments).innerJoin(user, eq(user.id, comments.authorId))
        .where(and(eq(comments.resourceType, 'client_request'), eq(comments.resourceId, requestId), ne(user.role, 'client')))).map(x => x.id)
    : []
  for (const id of new Set([r.ownerId, ...team])) {
    const to = await recipient(id, db)
    if (!to || !(await sees(() => requireVisibleProject(to, r.projectId, db)))) continue
    await notify(db, { userId: id, kind, title: noticeTitle(r, r.projectName), resourceType: 'client_request', resourceId: r.id, path: `/requests/${r.id}`, dedupeKey, actorId: authorId })
  }
}

/**
 * A client uploaded files: one notice per uploader, project and 10-minute window to the project owner (a batch of
 * files is one notice). Only the project's name.
 */
export async function notifyClientFiles(db: DbOrTx, projectId: string, uploaderId: string, now = new Date()) {
  const [p] = await db.select({ name: projects.name, ownerId: projects.ownerId }).from(projects).where(eq(projects.id, projectId))
  if (!p) return
  const to = await recipient(p.ownerId, db)
  if (!to || !(await sees(() => requireVisibleProject(to, projectId, db)))) return
  const bucket = Math.floor(now.getTime() / 600_000)
  await notify(db, { userId: p.ownerId, kind: 'client_files', title: p.name, resourceType: 'project', resourceId: projectId, path: `/projects/${projectId}`, dedupeKey: `files:${projectId}:${uploaderId}:${bucket}`, actorId: uploaderId })
}

// ---- client notices (portal-client 05) ----------------------------------------------------------------------------

const portalLink = (path: string) => `${appUrl()}${path}`

/**
 * What is new on a project's portal: one notice for each reader and, if they keep that email on, one mail with the
 * titles (five at most). Never a body or a note. Runs inside the transaction that publishes or delivers.
 * `publicationId` null = only replies that had reached nobody.
 */
export async function notifyPortalPublication(db: DbOrTx, project: { id: string, name: string }, { publicationId, key }: { publicationId: string | null, key: string }, readers: { id: string }[], titles: string[]) {
  const path = `/portal/projects/${project.id}`
  const listed = titles.slice(0, 5).map(t => `· ${t}`)
  if (titles.length > 5) listed.push(fill(ca.mail.itemMore, { n: String(titles.length - 5) }))
  for (const r of readers) {
    await notify(db, {
      userId: r.id, kind: 'portal_published', projectId: project.id, title: project.name, resourceType: publicationId ? 'portal_publication' : 'project', resourceId: publicationId ?? project.id, path, dedupeKey: key,
      clientMail: { template: 'clientPublished', vars: { project: project.name, items: listed.join('\n'), link: portalLink(path) } },
    })
  }
}

/**
 * The team answered a request in the client thread (or closed it with a message): whoever opened it, if a client
 * user, and the client users who replied in it — if they still see the project. Only the request's title.
 */
export async function notifyRequestReplyToClient(db: DbOrTx, requestId: string, dedupeKey: string) {
  const [r] = await db.select({ id: clientRequests.id, kind: clientRequests.kind, title: clientRequests.title, body: clientRequests.body, projectId: clientRequests.projectId, createdBy: clientRequests.createdBy, projectName: projects.name })
    .from(clientRequests).innerJoin(projects, eq(projects.id, clientRequests.projectId)).where(eq(clientRequests.id, requestId))
  if (!r) return
  const authors = await db.selectDistinct({ id: comments.authorId }).from(comments).innerJoin(user, eq(user.id, comments.authorId))
    .where(and(eq(comments.resourceType, 'client_request'), eq(comments.resourceId, requestId), eq(user.role, 'client')))
  const allowed = new Set((await portalRecipients(db, r.projectId)).map(x => x.id))
  for (const id of new Set([r.createdBy, ...authors.map(a => a.id)])) {
    if (!allowed.has(id)) continue // team-created requests, revoked access, other accounts…
    const path = `/portal/requests/${r.id}`
    const title = outwardTitle(r)
    await notify(db, {
      userId: id, kind: 'request_reply', projectId: r.projectId, title: noticeTitle(r, r.projectName), resourceType: 'client_request', resourceId: r.id, path, dedupeKey: `${dedupeKey}:${id}`,
      clientMail: { template: 'clientReply', vars: { project: r.projectName, title, link: portalLink(path) } },
    })
  }
}

/** The team wrote in the thread of a file the client sees: its readers of this moment. Only the file's title. */
export async function notifyFileReplyToClient(db: DbOrTx, deliverableId: string, commentId: string, readerIds: string[]) {
  const [d] = await db.select({ title: deliverables.title, projectId: deliverables.projectId, projectName: projects.name })
    .from(deliverables).innerJoin(projects, eq(projects.id, deliverables.projectId)).where(and(eq(deliverables.id, deliverableId), sharedFile()))
  if (!d) return
  const path = `/portal/projects/${d.projectId}/files/${deliverableId}`
  for (const id of readerIds) {
    await notify(db, {
      userId: id, kind: 'request_reply', projectId: d.projectId, title: d.title, resourceType: 'deliverable', resourceId: deliverableId, path, dedupeKey: `comment:${commentId}:${id}`,
      clientMail: { template: 'clientComment', vars: { project: d.projectName, title: d.title, link: portalLink(path) } },
    })
  }
}

/** Daily digest of open tasks assigned to each person due within 7 days (overdue included). Idempotent per local day. */
export async function runDueDigest(now = new Date()) {
  const db = getDb()
  const { timezone } = await getSettings(db)
  const today = toZoned(now, timezone).date
  const people = await db.select({ id: user.id }).from(user)
    .where(and(activePeople()))
  let created = 0
  for (const p of people) {
    const actor = await recipient(p.id)
    if (!actor) continue
    const due = (await listTasks(actor, { assigneeId: actor.userId, status: [...OPEN], dueBefore: addDays(today, 7), limit: 200 })).filter(t => t.dueDate)
    if (!due.length) continue
    if (await notify(db, { userId: p.id, kind: 'due_soon', title: String(due.length), resourceType: 'tasks', resourceId: 'due', path: '/today', dedupeKey: `due:${today}` })) created++
  }
  return created
}

/** One alert per running session older than the installation's threshold. */
export async function runLongSessionCheck() {
  const db = getDb()
  const { longSessionMinutes } = await getSettings(db)
  const open = await db.select({ id: timeEntries.id, userId: timeEntries.userId, taskId: timeEntries.taskId, title: tasks.title }).from(timeEntries)
    .innerJoin(tasks, eq(tasks.id, timeEntries.taskId))
    .where(and(isNull(timeEntries.endedAt), lt(timeEntries.startedAt, sql`now() - make_interval(mins => ${longSessionMinutes})`)))
  let created = 0
  for (const e of open) {
    const actor = await recipient(e.userId)
    if (!actor) continue
    const title = (await sees(() => requireVisibleTask(actor, e.taskId))) ? e.title : ''
    if (await notify(db, { userId: e.userId, kind: 'long_session', title, resourceType: 'time_entry', resourceId: e.id, path: '/time', dedupeKey: `session:${e.id}` })) created++
  }
  return created
}

// ---- inbox ------------------------------------------------------------------------------------------------------

// Revocation also hides existing recurring sales notices, including from the unread badge.
function ownNotices(db: DbOrTx, userId: string) {
  const hasAccounting = db.select({ id: internalMemberships.userId }).from(internalMemberships)
    .where(and(eq(internalMemberships.userId, userId), eq(internalMemberships.canManageAccounting, true)))
  return and(
    eq(notifications.userId, userId),
    or(ne(notifications.resourceType, 'recurring_invoice'), exists(hasAccounting)),
    or(notInArray(notifications.kind, [...CLIENT_NOTIFICATION_KINDS]), readerSees(userId, notifications.projectId)),
  )
}

export async function listNotifications(actor: Pick<Actor, 'userId'>, f: { unread?: boolean, limit?: number, order?: NoticeOrder }) {
  const rows = await getDb().select({
    id: notifications.id, kind: notifications.kind, title: notifications.title, resourceType: notifications.resourceType,
    resourceId: notifications.resourceId, path: notifications.path, dedupeKey: notifications.dedupeKey, readAt: notifications.readAt, createdAt: notifications.createdAt,
    actorName: user.name, actorKind: user.kind, actorRole: user.role,
  }).from(notifications).leftJoin(user, eq(user.id, notifications.actorId))
    .where(and(ownNotices(getDb(), actor.userId), f.unread ? isNull(notifications.readAt) : undefined))
    // unread_first (v0.36.3): the unread ones lead, then newest first inside each group; the limit cuts after ordering.
    .orderBy(...(f.order === 'unread_first' ? [sql`(${notifications.readAt} is null) desc`] : []), desc(notifications.createdAt), desc(notifications.id))
    .limit(Math.min(f.limit ?? 50, 200))
  return rows.map(({ actorName, actorKind, actorRole, ...notice }) => ({
    ...notice, actor: actorName === null ? null : { name: actorName, kind: actorRole === 'client' ? 'client' as const : actorKind! },
  }))
}

/**
 * How many notices a person has not read: all of them, not what fits in a page of the list. The one count behind the
 * bell's number, the app icon's badge and the badge a push carries (installable-app OR-3, OR-7).
 */
export async function countUnread(db: DbOrTx, userId: string) {
  const [row] = await db.select({ n: count() }).from(notifications).where(and(ownNotices(db, userId), isNull(notifications.readAt)))
  return row!.n
}
/** On each project, how many of a client's conversations have a reply they have not opened. */
export async function unreadConversations(userId: string) {
  const sharedNow = exists(getDb().select({ id: deliverables.id }).from(deliverables).where(and(sql`${deliverables.id}::text = ${notifications.resourceId}`, sharedFile())))
  const rows = await getDb().select({ projectId: notifications.projectId, n: countDistinct(notifications.resourceId) }).from(notifications)
    // A file that left the portal is not among the conversations any more.
    .where(and(ownNotices(getDb(), userId), eq(notifications.kind, 'request_reply'), isNull(notifications.readAt), or(ne(notifications.resourceType, 'deliverable'), sharedNow)))
    .groupBy(notifications.projectId)
  return Object.fromEntries(rows.map(r => [r.projectId!, r.n]))
}
export const unreadNotifications = async (actor: Pick<Actor, 'userId'>) => ({ unread: await countUnread(getDb(), actor.userId) })

export async function markRead(actor: Actor, input: { ids?: string[], all?: boolean }) {
  if (!input.all && !input.ids?.length) return { updated: 0 }
  const rows = await getDb().update(notifications).set({ readAt: new Date() })
    .where(and(ownNotices(getDb(), actor.userId), isNull(notifications.readAt), input.all ? undefined : inArray(notifications.id, input.ids!)))
    .returning({ id: notifications.id })
  return { updated: rows.length }
}

/**
 * Whether a person receives a kind by push: what they chose, else the kind's default — on only for the kinds that ask
 * for action (installable-app 06). The one rule for queueing a push, for sending it later and for the preferences.
 */
export const pushOn = (kind: string, chosen: boolean | null | undefined) => chosen ?? (PUSH_DEFAULT_KINDS as readonly string[]).includes(kind)

/** The same for email: on, but for the kinds that nothing waits for. */
export const emailOn = (kind: string, chosen: boolean | undefined) => chosen ?? !(EMAIL_OFF_KINDS as readonly string[]).includes(kind)

/** No longer created since v0.48.0; still accepted by the preferences so existing callers of the API keep working. */
const RETIRED_KINDS: NotificationKind[] = ['update_published', 'version_published']

/**
 * The kinds of this actor's audience only: the team never sees client kinds and vice versa. `push` is the team's
 * (client users have no push): what the person chose, else the kind's default.
 */
export async function getNotificationPreferences(actor: Actor) {
  const rows = await getDb().select().from(notificationPreferences).where(eq(notificationPreferences.userId, actor.userId))
  return kindsFor(actor).filter(kind => !RETIRED_KINDS.includes(kind)).map((kind) => {
    const row = rows.find(r => r.kind === kind)
    return { kind, inApp: true as const, email: emailOn(kind, row?.email), ...(actor.role === 'client' ? {} : { push: pushOn(kind, row?.push) }) }
  })
}

/** Change email, push or both for one kind; what is not sent stays as it was. `push: null` goes back to the kind's default. */
export async function setNotificationPreference(actor: Actor, kind: NotificationKind, input: { email?: boolean, push?: boolean | null }) {
  if (!kindsFor(actor).includes(kind)) fail(400, 'invalid_kind')
  const set = { ...(input.email === undefined ? {} : { email: input.email }), ...(input.push === undefined || actor.role === 'client' ? {} : { push: input.push }) }
  await getDb().insert(notificationPreferences).values({ userId: actor.userId, kind, email: emailOn(kind, undefined), ...set })
    .onConflictDoUpdate({ target: [notificationPreferences.userId, notificationPreferences.kind], set: { ...set, updatedAt: new Date() } })
  return getNotificationPreferences(actor)
}

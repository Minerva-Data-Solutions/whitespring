// Client activity (v0.10.0, clients-pipeline 03): meetings, calls, notes and pasted emails on a client's timeline.
// The whole internal team reads and writes them; only the author or an admin edits one; archived, never deleted. Every
// edit is audited without its text. Client users never reach any of it.
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../../database'
import { auditEvents, clientAccounts, clientActivities, clientContacts, user } from '../../database/schema'
import type { ACTIVITY_KINDS } from '../../database/schema/pipeline'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { onceByKey } from '../idempotency'
import { renderMarkdown } from '../markdown'
import { emitEvent } from '../automations/events'
import { insertStep, type StepInput } from './next-steps'

type Kind = typeof ACTIVITY_KINDS[number]
const requireInternal = (actor: Actor) => { if (actor.role === 'client') fail(403, 'forbidden') }

export interface ActivityInput {
  kind: Kind
  occurredAt?: Date | null
  subject?: string | null
  body: string
  emailDirection?: 'received' | 'sent' | null
  userIds?: string[]
  contactIds?: string[]
  /** «And now what?»: a next step created with the entry (04). */
  nextStep?: StepInput | null
}

async function requireClient(db: DbOrTx, id: string) {
  const [c] = await db.select({ id: clientAccounts.id }).from(clientAccounts).where(eq(clientAccounts.id, id))
  if (!c) notFound()
}

/** Attendees: active people of the team (never agents) and contacts of this very client. */
async function checkAttendees(db: DbOrTx, clientId: string, input: { userIds?: string[], contactIds?: string[] }) {
  const userIds = [...new Set(input.userIds ?? [])]
  const contactIds = [...new Set(input.contactIds ?? [])]
  if (userIds.length) {
    const ok = await db.select({ id: user.id }).from(user).where(and(inArray(user.id, userIds), eq(user.kind, 'person'), inArray(user.role, ['admin', 'member']), sql`coalesce(${user.banned}, false) = false`))
    if (ok.length !== userIds.length) fail(400, 'validation_error', { issues: [{ path: 'userIds', code: 'invalid_user' }] })
  }
  if (contactIds.length) {
    const ok = await db.select({ id: clientContacts.id }).from(clientContacts).where(and(inArray(clientContacts.id, contactIds), eq(clientContacts.clientId, clientId)))
    if (ok.length !== contactIds.length) fail(400, 'validation_error', { issues: [{ path: 'contactIds', code: 'not_this_client' }] })
  }
  return { userIds, contactIds }
}
function checkKind(input: { kind?: Kind, emailDirection?: string | null }, kind: Kind) {
  if (kind !== 'email' && input.emailDirection) fail(400, 'validation_error', { issues: [{ path: 'emailDirection', code: 'only_for_email' }] })
}

async function view(actor: Actor, rows: (typeof clientActivities.$inferSelect & { authorName: string, authorKind: string })[]) {
  const db = getDb()
  const uids = [...new Set(rows.flatMap(r => r.userIds))]
  const cids = [...new Set(rows.flatMap(r => r.contactIds))]
  const people = uids.length ? await db.select({ id: user.id, name: user.name }).from(user).where(inArray(user.id, uids)) : []
  const contacts = cids.length ? await db.select({ id: clientContacts.id, name: clientContacts.name }).from(clientContacts).where(inArray(clientContacts.id, cids)) : []
  return rows.map(r => ({
    id: r.id, clientId: r.clientId, kind: r.kind, occurredAt: r.occurredAt, subject: r.subject, body: r.body, bodyHtml: renderMarkdown(r.body),
    emailDirection: r.emailDirection,
    users: r.userIds.map(id => ({ id, name: people.find(p => p.id === id)?.name ?? '—' })),
    contacts: r.contactIds.map(id => ({ id, name: contacts.find(c => c.id === id)?.name ?? '—' })),
    authorId: r.authorId, authorName: r.authorName, authorKind: r.authorKind as 'person' | 'agent',
    archivedAt: r.archivedAt, version: r.version, createdAt: r.createdAt, updatedAt: r.updatedAt,
    canEdit: !r.archivedAt && (r.authorId === actor.userId || (actor.role === 'admin' && actor.kind === 'person')),
  }))
}

const select = (db: DbOrTx) => db.select({ a: clientActivities, authorName: user.name, authorKind: user.kind }).from(clientActivities).innerJoin(user, eq(user.id, clientActivities.authorId))

/** The client's timeline, newest first; archived entries only when asked. */
export async function listActivities(actor: Actor, clientId: string, f: { kind?: Kind[], includeArchived?: boolean, limit?: number } = {}) {
  requireInternal(actor)
  const db = getDb()
  await requireClient(db, clientId)
  const rows = await select(db).where(and(
    eq(clientActivities.clientId, clientId),
    f.kind?.length ? inArray(clientActivities.kind, f.kind) : undefined,
    f.includeArchived ? undefined : isNull(clientActivities.archivedAt),
  )).orderBy(desc(clientActivities.occurredAt), desc(clientActivities.createdAt)).limit(Math.min(f.limit ?? 200, 500))
  return view(actor, rows.map(r => ({ ...r.a, authorName: r.authorName, authorKind: r.authorKind })))
}

async function getOne(actor: Actor, id: string) {
  const [r] = await select(getDb()).where(eq(clientActivities.id, id))
  if (!r) notFound()
  return (await view(actor, [{ ...r!.a, authorName: r!.authorName, authorKind: r!.authorKind }]))[0]!
}

export async function createActivity(actor: Actor, clientId: string, input: ActivityInput, key?: string) {
  requireInternal(actor)
  const db = getDb()
  await requireClient(db, clientId)
  checkKind(input, input.kind)
  const att = await checkAttendees(db, clientId, input)
  const id = await onceByKey(actor.userId, key, `activities.create:${clientId}`, async (tx) => {
    const [row] = await tx.insert(clientActivities).values({
      clientId, kind: input.kind, occurredAt: input.occurredAt ?? new Date(), subject: input.subject?.trim() || null, body: input.body,
      emailDirection: input.kind === 'email' ? input.emailDirection ?? null : null, ...att, authorId: actor.userId,
    }).returning({ id: clientActivities.id })
    await audit(tx, actor, 'activity.create', 'client_activity', row!.id, { clientId, kind: input.kind })
    await emitActivityLogged(tx, actor, row!.id, input.kind, clientId)
    if (input.nextStep) await insertStep(tx, actor, clientId, input.nextStep)
    return row!.id
  })
  return getOne(actor, id)
}

/** `client.activity_logged` (06): the kind and the client, never the subject or the text. */
export async function emitActivityLogged(tx: DbOrTx, actor: Actor, activityId: string, kind: string, clientId: string) {
  const [c] = await tx.select({ name: clientAccounts.name }).from(clientAccounts).where(eq(clientAccounts.id, clientId))
  await emitEvent(tx, actor, 'client.activity_logged', null, { activityId, kind, clientId, clientName: c?.name ?? null }, clientId)
}

async function requireEditable(actor: Actor, id: string) {
  requireInternal(actor)
  const [a] = await getDb().select().from(clientActivities).where(eq(clientActivities.id, id))
  if (!a) notFound()
  if (a!.archivedAt) fail(409, 'activity_archived')
  if (a!.authorId !== actor.userId && !(actor.role === 'admin' && actor.kind === 'person')) fail(403, 'forbidden')
  return a!
}

/** Author or admin; optimistic `version`; the audit records which fields changed, never the text. */
export async function updateActivity(actor: Actor, id: string, input: Partial<Omit<ActivityInput, 'nextStep'>> & { version: number }) {
  const a = await requireEditable(actor, id)
  const db = getDb()
  const kind = input.kind ?? a.kind
  checkKind({ emailDirection: input.emailDirection === undefined ? a.emailDirection : input.emailDirection }, kind)
  const att = await checkAttendees(db, a.clientId, { userIds: input.userIds ?? a.userIds, contactIds: input.contactIds ?? a.contactIds })
  await db.transaction(async (tx) => {
    const [u] = await tx.update(clientActivities).set({
      kind, ...(input.occurredAt ? { occurredAt: input.occurredAt } : {}),
      ...(input.subject !== undefined ? { subject: input.subject?.trim() || null } : {}),
      ...(input.body !== undefined ? { body: input.body } : {}),
      emailDirection: kind === 'email' ? (input.emailDirection === undefined ? a.emailDirection : input.emailDirection) : null,
      ...att, version: sql`${clientActivities.version} + 1`, updatedAt: new Date(),
    }).where(and(eq(clientActivities.id, id), eq(clientActivities.version, input.version))).returning({ id: clientActivities.id })
    if (!u) fail(409, 'stale')
    await audit(tx, actor, 'activity.update', 'client_activity', id, { fields: Object.keys(input).filter(k => k !== 'version') })
  })
  return getOne(actor, id)
}

export async function archiveActivity(actor: Actor, id: string, input: { version: number }) {
  await requireEditable(actor, id)
  await getDb().transaction(async (tx) => {
    const [u] = await tx.update(clientActivities).set({ archivedAt: new Date(), archivedBy: actor.userId, version: sql`${clientActivities.version} + 1`, updatedAt: new Date() })
      .where(and(eq(clientActivities.id, id), eq(clientActivities.version, input.version))).returning({ id: clientActivities.id })
    if (!u) fail(409, 'stale')
    await audit(tx, actor, 'activity.archive', 'client_activity', id)
  })
  return getOne(actor, id)
}

/** Stage changes of a client from the audit trail (02), oldest first, for the timeline. */
export async function stageHistory(actor: Actor, clientId: string) {
  requireInternal(actor)
  const db = getDb()
  await requireClient(db, clientId)
  const rows = await db.select({ at: auditEvents.at, changes: auditEvents.changes, actorName: user.name })
    .from(auditEvents).leftJoin(user, eq(user.id, auditEvents.actorId))
    .where(and(eq(auditEvents.resourceType, 'client'), eq(auditEvents.resourceId, clientId), eq(auditEvents.action, 'client.stage')))
    .orderBy(asc(auditEvents.at))
  return rows.map((r) => {
    const c = (r.changes ?? {}) as { from?: string, to?: string, reason?: string }
    return { at: r.at, from: c.from ?? null, to: c.to ?? null, reason: c.reason ?? null, actorName: r.actorName }
  })
}

// The kinds of thing that reach the client portal (v0.48.0, client-portal). One entry per kind says how its draft is
// read, published, discarded and withdrawn, and what its history says. Permissions, locking and notices belong to
// publications.ts, which is the only caller.
import { and, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import ca from '../../../i18n/locales/ca.json'
import type { DbOrTx, Tx } from '../../database'
import {
  clientAsks, deliverableVersions, deliverables, milestones, portalPublicationItems, portalPublications, projectLinks, projectUpdates, projects, user, type AskKind, type PortalKind, type PublicationSnapshot,
} from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail } from '../errors'
import { renderMarkdown } from '../markdown'
import { cutText } from '../../../shared/utils/cut-text'
import { requireContact } from './contact'
import { deleteDraftVersion, publishedVersions, versionFiles } from './versions'

/** One thing prepared and not published, with what a person needs to review it (B13). */
export interface Draft {
  kind: PortalKind
  /** The project for «Com va» and the contact, which each have one. */
  id: string
  revision: number
  /** News, file or milestone title, or the new contact's name; empty for «Com va» and for removing the contact. */
  title: string
  text: string | null
  /** News: the text rendered as the client will read it. */
  bodyHtml: string | null
  /** The text or name it replaces. */
  previous: string | null
  /** File version number, and the published one the client sees now. */
  number: number | null
  replaces: number | null
  /** Milestone: true shows it, false hides it. */
  shared: boolean | null
  file: { id: string, name: string, type: string, size: number } | null
  /** An ask: what the client is asked for. */
  askKind: AskKind | null
  /** A link or a version that is a website, and the day the answer to a version or an ask is wanted by. */
  url: string | null
  dueDate: string | null
  /** A link that replaces a published one: which. */
  replacesId: string | null
  /** A version draft older than the published one cannot be published: that number, and the one it would take. */
  newerPublished: number | null
  nextNumber: number | null
  needsReply: boolean
  authorName: string | null
  mine: boolean
  updatedAt: Date
}

export type ItemState = 'published' | 'replaced' | 'withdrawn'
export interface Entry { publicationId: string, resourceId: string, snapshot: PublicationSnapshot }

export interface Context { tx: Tx, actor: Actor, project: typeof projects.$inferSelect }
/** `publicationId`: the one being made, which what goes out now remembers. */
export interface PublishContext extends Context { publicationId: string }

/** `snapshot` null = nothing changed. */
export interface Outcome { snapshot: PublicationSnapshot | null }

/** How the mail names what went out; null = not worth telling the client about. */
export function mailTitleOf(kind: PortalKind, s: PublicationSnapshot): string | null {
  if (kind === 'info') return ca.mail.itemInfo
  if (kind === 'contact') return s.title ? ca.mail.itemContact : null
  if (kind === 'version') return `${s.title} (v${s.number})`
  return kind === 'milestone' && !s.shared ? null : s.title
}

interface ItemKind {
  drafts: (db: DbOrTx, actor: Actor, project: Context['project']) => Promise<Draft[]>
  /** null = it is no longer the draft of that revision. */
  publish: (ctx: PublishContext, id: string, revision?: number) => Promise<Outcome | null>
  /**
   * false = there is no such draft; 409 stale = it changed since the revision looked at. `storageKeys` are files to
   * remove once the discard is committed.
   */
  discard: (ctx: Context, id: string, revision: number) => Promise<false | { storageKeys: string[] }>
  /** false = it is not what the client sees now. */
  withdraw: (ctx: Context, id: string, revision?: number) => Promise<boolean>
  /** The state now of each published entry of this kind; `entries` come newest first. */
  states: (db: DbOrTx, project: Context['project'], entries: Entry[]) => Promise<ItemState[]>
}

const draftOf = (draft: Pick<Draft, 'kind' | 'id' | 'revision' | 'title' | 'updatedAt'> & Partial<Draft>): Draft => ({
  text: null, bodyHtml: null, previous: null, number: null, replaces: null, shared: null, file: null, askKind: null, url: null, dueDate: null, replacesId: null, newerPublished: null, nextNumber: null, needsReply: false, authorName: null, mine: false, ...draft,
})

const nameOf = async (db: DbOrTx, userId: string | null) =>
  userId ? (await db.select({ name: user.name }).from(user).where(eq(user.id, userId)))[0]?.name ?? null : null

const touched = () => ({ version: sql`${projects.version} + 1`, updatedAt: new Date() })
/** `publishedAt` dates the sentence the client reads («Com va»); the contact does not move it. */
const sentence = (actor: Actor) => ({ ...touched(), publishedAt: new Date(), publishedBy: actor.userId })

/** The latest publication each of these things went out in. */
async function latestPublications(db: DbOrTx, projectId: string, kind: PortalKind, ids: string[]) {
  const rows = await db.selectDistinctOn([portalPublicationItems.resourceId], { id: portalPublicationItems.resourceId, publicationId: portalPublications.id })
    .from(portalPublicationItems).innerJoin(portalPublications, eq(portalPublications.id, portalPublicationItems.publicationId))
    .where(and(eq(portalPublications.projectId, projectId), eq(portalPublicationItems.kind, kind), inArray(portalPublicationItems.resourceId, ids)))
    .orderBy(portalPublicationItems.resourceId, desc(portalPublications.publishedAt), desc(portalPublications.id))
  return new Map(rows.map(r => [r.id, r.publicationId]))
}

/** The publication that put on screen what the client sees of one thing. */
export async function currentPublication(db: DbOrTx, project: Context['project'], { kind, id }: { kind: PortalKind, id: string }) {
  if (kind === 'info') return project.publishedInfoPublicationId
  if (kind === 'contact') return project.publishedContactPublicationId
  return (await latestPublications(db, project.id, kind, [id])).get(id)
}

/** What the publication on screen put there and replaced; none = there is nothing to take back. */
async function onScreen(db: DbOrTx, publicationId: string | null, kind: 'info' | 'contact') {
  if (!publicationId) return undefined
  const [item] = await db.select({ snapshot: portalPublicationItems.snapshot }).from(portalPublicationItems)
    .where(and(eq(portalPublicationItems.publicationId, publicationId), eq(portalPublicationItems.kind, kind)))
  return item?.snapshot
}

/** «Com va» and the contact are a chain: the publication on screen, the ones it was built on and the ones taken back. */
async function chainStates(db: DbOrTx, projectId: string, kind: 'info' | 'contact', current: string | null, entries: Entry[]): Promise<ItemState[]> {
  const rows = await db.select({ publicationId: portalPublicationItems.publicationId, snapshot: portalPublicationItems.snapshot }).from(portalPublicationItems)
    .innerJoin(portalPublications, eq(portalPublications.id, portalPublicationItems.publicationId))
    .where(and(eq(portalPublications.projectId, projectId), eq(portalPublicationItems.kind, kind)))
  const previous = new Map(rows.map(r => [r.publicationId, r.snapshot.previousPublicationId]))
  const beneath = new Set<string>()
  for (let id = current && previous.get(current); id; id = previous.get(id)) beneath.add(id)
  return entries.map(e => e.publicationId === current ? 'published' : beneath.has(e.publicationId) ? 'replaced' : 'withdrawn')
}

/** A draft is discarded as it was looked at, never with what someone else has written since. */
function requireReviewed(revision: number, reviewed: number) {
  if (revision !== reviewed) fail(409, 'stale')
}

/** A news item, an ask or a link: the row goes. */
const discardRow = (table: typeof projectUpdates | typeof clientAsks | typeof projectLinks): ItemKind['discard'] => async ({ tx, project }, id, reviewed) => {
  const draft = and(eq(table.id, id), eq(table.projectId, project.id), eq(table.status, 'draft'))
  const [row] = await tx.select({ version: table.version }).from(table).where(draft).for('update')
  if (!row) return false
  requireReviewed(row.version, reviewed)
  await tx.delete(table).where(draft)
  return { storageKeys: [] }
}

const infoDraft = (p: Context['project']) => p.clientObjective !== p.publishedObjective || p.clientStatus !== p.publishedStatus
const contactDraft = (p: Context['project']) => p.clientContactId !== p.publishedContactId
const nextInfoRevision = { clientInfoRevision: sql`${projects.clientInfoRevision} + 1`, updatedAt: new Date() }

const info: ItemKind = {
  async drafts(db, actor, p) {
    if (!infoDraft(p)) return []
    return [draftOf({ kind: 'info', id: p.id, revision: p.clientInfoRevision, title: '', text: p.clientObjective, previous: p.publishedObjective, authorName: await nameOf(db, p.clientInfoBy), mine: p.clientInfoBy === actor.userId, updatedAt: p.updatedAt })]
  },
  async publish({ tx, actor, project: p, publicationId }, id, revision) {
    if (id !== p.id || (revision !== undefined && revision !== p.clientInfoRevision)) return null
    const changed = infoDraft(p)
    await tx.update(projects).set({
      publishedObjective: p.clientObjective, publishedStatus: p.clientStatus, ...sentence(actor), ...(changed ? { publishedInfoPublicationId: publicationId } : {}),
    }).where(eq(projects.id, p.id))
    await audit(tx, actor, 'portal.publish_info', 'project', p.id)
    const snapshot = changed
      ? { title: null, text: p.clientObjective, previous: p.publishedObjective, status: p.clientStatus, previousStatus: p.publishedStatus, previousPublicationId: p.publishedInfoPublicationId }
      : null
    return { snapshot }
  },
  async discard({ tx, project: p }, id, revision) {
    if (id !== p.id || !infoDraft(p)) return false
    requireReviewed(p.clientInfoRevision, revision)
    await tx.update(projects).set({ clientObjective: p.publishedObjective, clientStatus: p.publishedStatus, clientInfoBy: null, ...nextInfoRevision }).where(eq(projects.id, p.id))
    return { storageKeys: [] }
  },
  async withdraw({ tx, actor, project: p }, id) {
    const entry = id === p.id ? await onScreen(tx, p.publishedInfoPublicationId, 'info') : undefined
    if (!entry) return false
    const before = { objective: entry.previous, status: entry.previousStatus as Context['project']['publishedStatus'] ?? null }
    // A draft that only repeats what is being withdrawn goes back with it; a newer one stays.
    const sameDraft = !infoDraft(p)
    await tx.update(projects).set({
      publishedObjective: before.objective, publishedStatus: before.status, publishedInfoPublicationId: entry.previousPublicationId ?? null, ...sentence(actor),
      ...(sameDraft ? { clientObjective: before.objective, clientStatus: before.status, ...nextInfoRevision } : {}),
    }).where(eq(projects.id, p.id))
    await audit(tx, actor, 'portal.withdraw_info', 'project', p.id)
    return true
  },
  states: (db, p, entries) => chainStates(db, p.id, 'info', p.publishedInfoPublicationId, entries),
}

const contact: ItemKind = {
  async drafts(db, actor, p) {
    if (!contactDraft(p)) return []
    return [draftOf({ kind: 'contact', id: p.id, revision: p.clientInfoRevision, title: await nameOf(db, p.clientContactId) ?? '', previous: await nameOf(db, p.publishedContactId), authorName: await nameOf(db, p.clientContactBy), mine: p.clientContactBy === actor.userId, updatedAt: p.updatedAt })]
  },
  async publish({ tx, actor, project: p, publicationId }, id, revision) {
    if (id !== p.id || (revision !== undefined && revision !== p.clientInfoRevision)) return null
    if (!contactDraft(p)) return { snapshot: null }
    if (p.clientContactId) await requireContact(tx, p.id, p.clientContactId)
    await tx.update(projects).set({ publishedContactId: p.clientContactId, publishedContactPublicationId: publicationId, ...touched() }).where(eq(projects.id, p.id))
    await audit(tx, actor, 'portal.publish_contact', 'project', p.id)
    const [name, previous] = [await nameOf(tx, p.clientContactId), await nameOf(tx, p.publishedContactId)]
    return { snapshot: { title: name, text: null, previous, contactId: p.clientContactId, previousContactId: p.publishedContactId, previousPublicationId: p.publishedContactPublicationId } }
  },
  async discard({ tx, project: p }, id, revision) {
    if (id !== p.id || !contactDraft(p)) return false
    requireReviewed(p.clientInfoRevision, revision)
    await tx.update(projects).set({ clientContactId: p.publishedContactId, clientContactBy: null, ...nextInfoRevision }).where(eq(projects.id, p.id))
    return { storageKeys: [] }
  },
  async withdraw({ tx, actor, project: p }, id) {
    const entry = id === p.id ? await onScreen(tx, p.publishedContactPublicationId, 'contact') : undefined
    if (!entry) return false
    const before = entry.previousContactId ?? null
    await tx.update(projects).set({
      publishedContactId: before, publishedContactPublicationId: entry.previousPublicationId ?? null, ...touched(),
      ...(contactDraft(p) ? {} : { clientContactId: before, ...nextInfoRevision }),
    }).where(eq(projects.id, p.id))
    await audit(tx, actor, 'portal.withdraw_contact', 'project', p.id)
    return true
  },
  states: (db, p, entries) => chainStates(db, p.id, 'contact', p.publishedContactPublicationId, entries),
}

const update: ItemKind = {
  async drafts(db, actor, p) {
    const rows = await db.select({ u: projectUpdates, authorName: user.name }).from(projectUpdates).innerJoin(user, eq(user.id, projectUpdates.authorId))
      .where(and(eq(projectUpdates.projectId, p.id), eq(projectUpdates.status, 'draft'))).orderBy(projectUpdates.createdAt)
    return rows.map(({ u, authorName }) => draftOf({ kind: 'update', id: u.id, revision: u.version, title: u.title?.trim() ?? '', text: u.body, bodyHtml: renderMarkdown(u.body), authorName, mine: u.authorId === actor.userId, updatedAt: u.updatedAt }))
  },
  async publish({ tx, actor, project }, id, revision) {
    const now = new Date()
    const [u] = await tx.update(projectUpdates).set({ status: 'published', publishedAt: now, publishedBy: actor.userId, version: sql`${projectUpdates.version} + 1`, updatedAt: now })
      .where(and(eq(projectUpdates.id, id), eq(projectUpdates.projectId, project.id), eq(projectUpdates.status, 'draft'), revision === undefined ? undefined : eq(projectUpdates.version, revision))).returning()
    if (!u) return null
    await audit(tx, actor, 'update.publish', 'project_update', id, { projectId: project.id })
    return { snapshot: { title: u.title?.trim() || ca.mail.itemUpdate, text: cutText(u.body, 280), previous: null } }
  },
  discard: discardRow(projectUpdates),
  async withdraw({ tx, actor, project }, id, revision) {
    const now = new Date()
    const [u] = await tx.update(projectUpdates).set({ status: 'withdrawn', withdrawnAt: now, withdrawnBy: actor.userId, version: sql`${projectUpdates.version} + 1`, updatedAt: now })
      .where(and(eq(projectUpdates.id, id), eq(projectUpdates.projectId, project.id), eq(projectUpdates.status, 'published'), revision === undefined ? undefined : eq(projectUpdates.version, revision))).returning()
    if (!u) return false
    await audit(tx, actor, 'update.withdraw', 'project_update', id, { projectId: project.id })
    return true
  },
  async states(db, _project, entries) {
    const rows = await db.select({ id: projectUpdates.id, status: projectUpdates.status }).from(projectUpdates).where(inArray(projectUpdates.id, entries.map(e => e.resourceId)))
    return entries.map(e => rows.find(r => r.id === e.resourceId)?.status === 'published' ? 'published' : 'withdrawn')
  },
}

/** A version of a file of this project, in the wanted state. Its row is held: editing takes it, not the project. */
async function versionOf({ tx, project }: Context, id: string, status: 'draft' | 'published') {
  const [v] = await tx.select({ deliverableId: deliverables.id, title: deliverables.title, number: deliverableVersions.number, note: deliverableVersions.note, revision: deliverableVersions.revision })
    .from(deliverableVersions).innerJoin(deliverables, eq(deliverables.id, deliverableVersions.deliverableId))
    .where(and(eq(deliverableVersions.id, id), eq(deliverables.projectId, project.id), eq(deliverableVersions.status, status)))
    .for('update', { of: deliverableVersions })
  return v
}

const version: ItemKind = {
  async drafts(db, actor, p) {
    const rows = await db.select({ v: deliverableVersions, title: deliverables.title, authorName: user.name }).from(deliverableVersions)
      .innerJoin(deliverables, eq(deliverables.id, deliverableVersions.deliverableId)).innerJoin(user, eq(user.id, deliverableVersions.authorId))
      .where(and(eq(deliverables.projectId, p.id), isNull(deliverables.archivedAt), eq(deliverableVersions.status, 'draft'))).orderBy(deliverableVersions.createdAt)
    if (!rows.length) return []
    const attached = await versionFiles(db, rows.map(r => r.v.id))
    const ids = [...new Set(rows.map(r => r.v.deliverableId))]
    const seen = await publishedVersions(db, ids)
    const last = await db.select({ id: deliverableVersions.deliverableId, number: sql<number>`max(${deliverableVersions.number})` }).from(deliverableVersions)
      .where(inArray(deliverableVersions.deliverableId, ids)).groupBy(deliverableVersions.deliverableId)
    return rows.map(({ v, title, authorName }) => {
      const latest = seen.get(v.deliverableId)![0]?.number ?? null
      const behind = latest !== null && latest > v.number
      return draftOf({
        kind: 'version', id: v.id, revision: v.revision, title, text: v.note, number: v.number, replaces: behind ? null : latest,
        newerPublished: behind ? latest : null, nextNumber: behind ? last.find(l => l.id === v.deliverableId)!.number + 1 : null,
        file: attached.get(v.id) ?? null, url: v.url, dueDate: v.dueDate, needsReply: v.approvalRequested, authorName, mine: v.authorId === actor.userId, updatedAt: v.updatedAt,
      })
    })
  },
  async publish(ctx, id, revision) {
    const v = await versionOf(ctx, id, 'draft')
    if (!v || (revision !== undefined && revision !== v.revision)) return null
    // The client never goes back to an older version (J1).
    const latest = (await publishedVersions(ctx.tx, [v.deliverableId])).get(v.deliverableId)![0]
    if (latest && latest.number > v.number) fail(409, 'newer_version_published', { items: [{ kind: 'version', id }] })
    const now = new Date()
    // The revision moves too: what was checked against the draft does not hold for what the client now sees.
    const [u] = await ctx.tx.update(deliverableVersions).set({ status: 'published', publishedAt: now, publishedBy: ctx.actor.userId, revision: v.revision + 1, updatedAt: now })
      .where(and(eq(deliverableVersions.id, id), eq(deliverableVersions.status, 'draft'), eq(deliverableVersions.revision, v.revision))).returning({ id: deliverableVersions.id })
    if (!u) return null
    await audit(ctx.tx, ctx.actor, 'deliverable_version.publish', 'deliverable_version', id, { deliverableId: v.deliverableId })
    return { snapshot: { title: v.title, text: v.note, previous: null, number: v.number } }
  },
  async discard(ctx, id, revision) {
    const v = await versionOf(ctx, id, 'draft')
    if (!v) return false
    requireReviewed(v.revision, revision)
    return { storageKeys: await deleteDraftVersion(ctx.tx, id) }
  },
  async withdraw(ctx, id) {
    const v = await versionOf(ctx, id, 'published')
    if (!v) return false
    const now = new Date()
    const [u] = await ctx.tx.update(deliverableVersions).set({ status: 'withdrawn', withdrawnAt: now, withdrawnBy: ctx.actor.userId, updatedAt: now })
      .where(and(eq(deliverableVersions.id, id), eq(deliverableVersions.status, 'published'))).returning({ id: deliverableVersions.id })
    if (!u) return false
    await audit(ctx.tx, ctx.actor, 'deliverable_version.withdraw', 'deliverable_version', id, { deliverableId: v.deliverableId })
    return true
  },
  async states(db, _project, entries) {
    const rows = await db.select({ id: deliverableVersions.id, deliverableId: deliverableVersions.deliverableId, number: deliverableVersions.number, status: deliverableVersions.status, archivedAt: deliverables.archivedAt })
      .from(deliverableVersions).innerJoin(deliverables, eq(deliverables.id, deliverableVersions.deliverableId)).where(inArray(deliverableVersions.id, entries.map(e => e.resourceId)))
    const seen = await publishedVersions(db, rows.map(r => r.deliverableId))
    return entries.map((e) => {
      const v = rows.find(r => r.id === e.resourceId)
      return v?.status !== 'published' || v.archivedAt ? 'withdrawn' : v.number < seen.get(v.deliverableId)![0]!.number ? 'replaced' : 'published'
    })
  },
}

const milestoneRow = async ({ tx, project }: Context, id: string) =>
  (await tx.select().from(milestones).where(and(eq(milestones.id, id), eq(milestones.projectId, project.id))).for('update'))[0]

const milestone: ItemKind = {
  async drafts(db, actor, p) {
    const rows = await db.select({ m: milestones, authorName: user.name }).from(milestones).leftJoin(user, eq(user.id, milestones.shareDraftBy))
      .where(and(eq(milestones.projectId, p.id), sql`${milestones.shareDraft} is not null`)).orderBy(milestones.position)
    // A milestone has no counter: its last change is its revision.
    return rows.map(({ m, authorName }) => draftOf({ kind: 'milestone', id: m.id, revision: m.updatedAt.getTime(), title: m.title, shared: m.shareDraft, authorName, mine: m.shareDraftBy === actor.userId, updatedAt: m.updatedAt }))
  },
  async publish(ctx, id, revision) {
    const m = await milestoneRow(ctx, id)
    if (!m || m.shareDraft === null || (revision !== undefined && revision !== m.updatedAt.getTime())) return null
    const shared = m.shareDraft
    await ctx.tx.update(milestones).set({ sharedWithClient: shared, shareDraft: null, shareDraftBy: null, updatedAt: new Date() }).where(eq(milestones.id, id))
    await audit(ctx.tx, ctx.actor, shared ? 'portal.milestone_share' : 'portal.milestone_unshare', 'project', ctx.project.id, { milestoneId: id })
    const snapshot = shared === m.sharedWithClient ? null : { title: m.title, text: null, previous: null, shared }
    return { snapshot }
  },
  async discard(ctx, id, revision) {
    const m = await milestoneRow(ctx, id)
    if (!m || m.shareDraft === null) return false
    requireReviewed(m.updatedAt.getTime(), revision)
    await ctx.tx.update(milestones).set({ shareDraft: null, shareDraftBy: null, updatedAt: new Date() }).where(eq(milestones.id, id))
    return { storageKeys: [] }
  },
  async withdraw(ctx, id) {
    const m = await milestoneRow(ctx, id)
    if (!m?.sharedWithClient) return false
    await ctx.tx.update(milestones).set({ sharedWithClient: false, shareDraft: null, shareDraftBy: null, updatedAt: new Date() }).where(eq(milestones.id, id))
    await audit(ctx.tx, ctx.actor, 'portal.milestone_unshare', 'project', ctx.project.id, { milestoneId: id })
    return true
  },
  async states(db, project, entries) {
    const latest = await latestPublications(db, project.id, 'milestone', entries.map(e => e.resourceId))
    const rows = await db.select({ id: milestones.id, shared: milestones.sharedWithClient }).from(milestones).where(eq(milestones.projectId, project.id))
    return entries.map((e) => {
      if (latest.get(e.resourceId) !== e.publicationId) return 'replaced'
      return e.snapshot.shared && rows.find(r => r.id === e.resourceId)?.shared ? 'published' : 'withdrawn'
    })
  },
}

const ask: ItemKind = {
  async drafts(db, actor, p) {
    const rows = await db.select({ a: clientAsks, authorName: user.name }).from(clientAsks).innerJoin(user, eq(user.id, clientAsks.authorId))
      .where(and(eq(clientAsks.projectId, p.id), eq(clientAsks.status, 'draft'))).orderBy(clientAsks.createdAt)
    return rows.map(({ a, authorName }) => draftOf({
      kind: 'ask', id: a.id, revision: a.version, title: a.title, text: a.detail, askKind: a.kind, dueDate: a.dueDate, needsReply: true, authorName, mine: a.authorId === actor.userId, updatedAt: a.updatedAt,
    }))
  },
  async publish({ tx, actor, project }, id, revision) {
    const now = new Date()
    const [a] = await tx.update(clientAsks).set({ status: 'published', publishedAt: now, publishedBy: actor.userId, version: sql`${clientAsks.version} + 1`, updatedAt: now })
      .where(and(eq(clientAsks.id, id), eq(clientAsks.projectId, project.id), eq(clientAsks.status, 'draft'), revision === undefined ? undefined : eq(clientAsks.version, revision))).returning()
    if (!a) return null
    await audit(tx, actor, 'client_ask.publish', 'client_ask', id, { projectId: project.id })
    return { snapshot: { title: a.title, text: a.detail, previous: null } }
  },
  discard: discardRow(clientAsks),
  async withdraw({ tx, actor, project }, id) {
    const now = new Date()
    const [a] = await tx.update(clientAsks).set({ status: 'withdrawn', withdrawnAt: now, withdrawnBy: actor.userId, version: sql`${clientAsks.version} + 1`, updatedAt: now })
      .where(and(eq(clientAsks.id, id), eq(clientAsks.projectId, project.id), eq(clientAsks.status, 'published'))).returning({ id: clientAsks.id })
    if (!a) return false
    await audit(tx, actor, 'client_ask.withdraw', 'client_ask', id, { projectId: project.id })
    return true
  },
  async states(db, _project, entries) {
    const rows = await db.select({ id: clientAsks.id, status: clientAsks.status }).from(clientAsks).where(inArray(clientAsks.id, entries.map(e => e.resourceId)))
    return entries.map(e => rows.find(r => r.id === e.resourceId)?.status === 'published' ? 'published' : 'withdrawn')
  },
}

const link: ItemKind = {
  async drafts(db, actor, p) {
    const replaced = alias(projectLinks, 'replaced_link')
    const rows = await db.select({ l: projectLinks, authorName: user.name, previous: replaced.title }).from(projectLinks)
      .innerJoin(user, eq(user.id, projectLinks.authorId)).leftJoin(replaced, eq(replaced.id, projectLinks.replacesId))
      .where(and(eq(projectLinks.projectId, p.id), eq(projectLinks.status, 'draft'))).orderBy(projectLinks.position, projectLinks.createdAt)
    return rows.map(({ l, authorName, previous }) => draftOf({
      kind: 'link', id: l.id, revision: l.version, title: l.title, url: l.url, previous, replacesId: l.replacesId, authorName, mine: l.authorId === actor.userId, updatedAt: l.updatedAt,
    }))
  },
  async publish({ tx, actor, project }, id, revision) {
    const now = new Date()
    const [l] = await tx.update(projectLinks).set({ status: 'published', publishedAt: now, publishedBy: actor.userId, version: sql`${projectLinks.version} + 1`, updatedAt: now })
      .where(and(eq(projectLinks.id, id), eq(projectLinks.projectId, project.id), eq(projectLinks.status, 'draft'), revision === undefined ? undefined : eq(projectLinks.version, revision))).returning()
    if (!l) return null
    // The one it replaces leaves in the same transaction.
    const [old] = l.replacesId
      ? await tx.update(projectLinks).set({ status: 'withdrawn', withdrawnAt: now, withdrawnBy: actor.userId, version: sql`${projectLinks.version} + 1`, updatedAt: now })
        .where(and(eq(projectLinks.id, l.replacesId), eq(projectLinks.status, 'published'))).returning({ title: projectLinks.title })
      : []
    await audit(tx, actor, 'project_link.publish', 'project_link', id, { projectId: project.id })
    return { snapshot: { title: l.title, text: l.url, previous: old?.title ?? null } }
  },
  discard: discardRow(projectLinks),
  async withdraw({ tx, actor, project }, id) {
    const now = new Date()
    const [l] = await tx.update(projectLinks).set({ status: 'withdrawn', withdrawnAt: now, withdrawnBy: actor.userId, version: sql`${projectLinks.version} + 1`, updatedAt: now })
      .where(and(eq(projectLinks.id, id), eq(projectLinks.projectId, project.id), eq(projectLinks.status, 'published'))).returning({ id: projectLinks.id })
    if (!l) return false
    // A replacement still being prepared now replaces nothing: it is simply a new link.
    await tx.update(projectLinks).set({ replacesId: null, version: sql`${projectLinks.version} + 1`, updatedAt: now })
      .where(and(eq(projectLinks.replacesId, id), eq(projectLinks.status, 'draft')))
    await audit(tx, actor, 'project_link.withdraw', 'project_link', id, { projectId: project.id })
    return true
  },
  async states(db, _project, entries) {
    const rows = await db.select({ id: projectLinks.id, status: projectLinks.status, replacesId: projectLinks.replacesId }).from(projectLinks)
      .where(or(inArray(projectLinks.id, entries.map(e => e.resourceId)), inArray(projectLinks.replacesId, entries.map(e => e.resourceId))))
    return entries.map((e) => {
      if (rows.find(r => r.id === e.resourceId)?.status === 'published') return 'published'
      return rows.some(r => r.replacesId === e.resourceId && r.status !== 'draft') ? 'replaced' : 'withdrawn'
    })
  },
}

export const KINDS: Record<PortalKind, ItemKind> = { info, update, version, milestone, contact, ask, link }

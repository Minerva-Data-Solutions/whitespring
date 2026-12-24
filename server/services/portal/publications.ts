// Publishing on the client portal (v0.48.0, client-portal R10): several drafts at once, all or nothing, one record and
// one notice per reader. The only place that publishes, discards or withdraws; items.ts says how each kind does it.
import { randomUUID } from 'node:crypto'
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm'
import { getDb, type DbOrTx, type Tx } from '../../database'
import { PORTAL_KINDS, portalPublicationItems, portalPublications, projectLinks, projects, user, type PortalKind } from '../../database/schema'
import { requireInternal, requirePublisher, type Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { discardDetached } from '../files'
import { onceByKey } from '../idempotency'
import { requireVisibleProject } from '../projects'
import { deliverHeld } from './deliveries'
import { type Context, currentPublication, type Draft, type ItemState, KINDS } from './items'
import { auditSwitch, requirePortalAllowed, switchedPortal } from './opening'
import { portalRecipients } from './readers'
import { versionDetails } from './versions'

export interface ItemRef { kind: PortalKind, id: string }
/** `revision`: the draft that was reviewed; left out by the routes that publish one thing and check it themselves. */
export interface DraftRef extends ItemRef { revision?: number }

/** Everything that changes what the client sees of a project takes turns on its row, taken before any other. */
export async function lockProject(tx: Tx, actor: Actor, projectId: string): Promise<Context> {
  await requireVisibleProject(actor, projectId, tx)
  const [project] = await tx.select().from(projects).where(eq(projects.id, projectId)).for('update')
  return { tx, actor, project: project! }
}

/** Every draft of a project. One query after another: inside a transaction there is a single connection. */
export async function listDrafts(db: DbOrTx, actor: Actor, project: Context['project']) {
  const drafts: Draft[] = []
  for (const kind of PORTAL_KINDS) drafts.push(...await KINDS[kind].drafts(db, actor, project))
  return drafts
}

async function publishIn(ctx: Context, refs: DraftRef[], opts: { notice: boolean, stale: (ref: ItemRef) => never }) {
  const publicationId = randomUUID()
  const done = []
  for (const { kind, id, revision } of refs) {
    const out = await KINDS[kind].publish({ ...ctx, publicationId }, id, revision) ?? opts.stale({ kind, id })
    if (out.snapshot) done.push({ kind, resourceId: id, snapshot: out.snapshot })
  }
  if (!done.length) return { id: null, published: 0, readers: 0 }
  const readers = await portalRecipients(ctx.tx, ctx.project.id)
  const now = new Date()
  await ctx.tx.insert(portalPublications).values({
    id: publicationId, projectId: ctx.project.id, publishedBy: ctx.actor.userId, publishedAt: now, readerIds: readers.map(r => r.id),
    // Without a date it still has to be told: now, or when somebody can enter.
    notifiedAt: !opts.notice && readers.length ? now : null,
  })
  await ctx.tx.insert(portalPublicationItems).values(done.map(({ snapshot, ...item }, position) => ({ publicationId, ...item, snapshot: { ...snapshot, position } })))
  if (opts.notice) await deliverHeld(ctx.tx, ctx.project.id)
  return { id: publicationId, published: done.length, readers: readers.length }
}

const stale = (refs: ItemRef[]) => fail(409, 'publication_stale', { items: refs.map(({ kind, id }) => ({ kind, id })) })

async function openPortal({ tx, actor, project }: Context) {
  await requirePortalAllowed(tx, project)
  await tx.update(projects).set({ ...switchedPortal(actor, project, true), version: sql`${projects.version} + 1`, updatedAt: new Date() }).where(eq(projects.id, project.id))
  await auditSwitch(tx, actor, project, true)
}

/**
 * Publishes the reviewed drafts together. If any of them is no longer as reviewed, none is published (B10). `open`
 * also opens the portal in the same transaction (B22).
 */
export async function publishPortal(actor: Actor, projectId: string, items: Required<DraftRef>[], key?: string, open = false) {
  requirePublisher(actor)
  return onceByKey(actor.userId, key, `portal.publish:${projectId}`, async (tx) => {
    const ctx = await lockProject(tx, actor, projectId)
    const drafts = await listDrafts(tx, actor, ctx.project)
    const changed = items.filter(i => !drafts.some(d => d.kind === i.kind && d.id === i.id && d.revision === i.revision))
    if (changed.length) stale(changed)
    if (open) await openPortal(ctx)
    // In the order they were prepared, so two versions of one file go out oldest first.
    const chosen = drafts.filter(d => items.some(i => i.kind === d.kind && i.id === d.id))
    const done = await publishIn(ctx, chosen, { notice: true, stale: ref => stale([ref]) })
    // Opening also tells what was published before and reached nobody.
    if (open) await deliverHeld(tx, projectId)
    return done
  })
}

/** For the routes that publish one thing: a publication of one, told to the client or not, with the route's own error. */
export async function publishOne(actor: Actor, projectId: string, ref: DraftRef, opts: { notice: boolean, staleCode: string, prepare?: (ctx: Context) => Promise<void> }) {
  requirePublisher(actor)
  await getDb().transaction(async (tx) => {
    const ctx = await lockProject(tx, actor, projectId)
    await opts.prepare?.(ctx)
    await publishIn(ctx, [ref], { notice: opts.notice, stale: () => fail(409, opts.staleCode) })
  })
}

/**
 * Takes one published thing back: the client sees what was there before, or nothing. Never sends mail. From a history,
 * `publicationId` says which of its entries: if it is no longer what the client sees, nothing is taken back.
 */
export async function withdrawPortalItem(actor: Actor, projectId: string, ref: DraftRef & { publicationId?: string }, staleCode = 'not_published') {
  requirePublisher(actor)
  return getDb().transaction(async (tx) => {
    const ctx = await lockProject(tx, actor, projectId)
    if (ref.publicationId && ref.publicationId !== await currentPublication(tx, ctx.project, ref)) fail(409, 'stale')
    if (!await KINDS[ref.kind].withdraw(ctx, ref.id, ref.revision)) fail(409, staleCode)
    return { ok: true as const }
  })
}

/** Throws away a draft that was never published, as it was looked at. */
export async function discardPortalDraft(actor: Actor, projectId: string, ref: Required<DraftRef>) {
  requireInternal(actor)
  const { storageKeys } = await getDb().transaction(async (tx) => {
    const ctx = await lockProject(tx, actor, projectId)
    const gone = await KINDS[ref.kind].discard(ctx, ref.id, ref.revision) || notFound()
    await audit(tx, actor, 'portal.draft_discard', 'project', projectId, { kind: ref.kind, itemId: ref.id })
    return gone
  })
  await discardDetached(storageKeys)
  return { ok: true as const }
}

const HISTORY_PAGE = 30

/**
 * What was published, newest first, and what the client sees of each thing now: whole publications, `limit` at a time.
 * `cursor` is the last publication of the page before.
 */
export async function listPortalPublications(actor: Actor, projectId: string, page: { cursor?: string, limit?: number } = {}) {
  requireInternal(actor)
  const db = getDb()
  const project = await requireVisibleProject(actor, projectId)
  const ofProject = eq(portalPublications.projectId, projectId)
  const { cursor, limit = HISTORY_PAGE } = page
  if (cursor) {
    const [known] = await db.select({ id: portalPublications.id }).from(portalPublications).where(and(ofProject, eq(portalPublications.id, cursor)))
    if (!known) fail(400, 'invalid_cursor')
  }
  // Compared inside the database, which keeps more of the instant than a date of ours would.
  const older = cursor ? sql`(${portalPublications.publishedAt}, ${portalPublications.id}) < (select published_at, id from ${portalPublications} where id = ${cursor})` : undefined
  const found = await db.select({ id: portalPublications.id }).from(portalPublications).where(and(ofProject, older))
    .orderBy(desc(portalPublications.publishedAt), desc(portalPublications.id)).limit(limit + 1)
  const shown = found.slice(0, limit).map(p => p.id)
  const rows = await db.select({
    publicationId: portalPublications.id, publishedAt: portalPublications.publishedAt, publishedByName: user.name, notifiedAt: portalPublications.notifiedAt,
    kind: portalPublicationItems.kind, resourceId: portalPublicationItems.resourceId, snapshot: portalPublicationItems.snapshot,
  }).from(portalPublications)
    .innerJoin(portalPublicationItems, eq(portalPublicationItems.publicationId, portalPublications.id))
    .innerJoin(user, eq(user.id, portalPublications.publishedBy))
    .where(inArray(portalPublications.id, shown))
    .orderBy(desc(portalPublications.publishedAt), desc(portalPublications.id), asc(portalPublicationItems.kind), asc(portalPublicationItems.resourceId))
  const states = new Map<typeof rows[number], ItemState>()
  for (const kind of new Set(rows.map(r => r.kind))) {
    const entries = rows.filter(r => r.kind === kind)
    const found = await KINDS[kind].states(db, project, entries)
    entries.forEach((e, i) => states.set(e, found[i]!))
  }
  const versions = await versionDetails(db, rows.filter(r => r.kind === 'version').map(r => r.resourceId))
  const linkIds = rows.filter(r => r.kind === 'link').map(r => r.resourceId)
  const links = linkIds.length ? await db.select({ id: projectLinks.id, url: projectLinks.url, version: projectLinks.version }).from(projectLinks).where(inArray(projectLinks.id, linkIds)) : []
  const items = rows.map((r) => {
    const { publicationId, publishedAt, publishedByName, notifiedAt, kind, resourceId: id, snapshot: s } = r
    return {
      publicationId, publishedAt, publishedByName, delivered: !!notifiedAt, kind, id, title: s.title, text: s.text, previous: s.previous, number: s.number ?? null, shared: s.shared ?? null,
      state: states.get(r)!, version: versions.get(id) ?? null, link: links.find(l => l.id === id) ?? null,
    }
  })
  return { items, nextCursor: found.length > limit ? shown.at(-1)! : null }
}

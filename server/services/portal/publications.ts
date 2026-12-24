// Publishing on the client portal (v0.48.0, client-portal R10): several drafts at once, all or nothing, one record and
// one notice per reader. The only place that publishes, discards or withdraws; items.ts says how each kind does it.
import { desc, eq, inArray } from 'drizzle-orm'
import { getDb, type DbOrTx, type Tx } from '../../database'
import { PORTAL_KINDS, portalPublicationItems, portalPublications, projectLinks, projects, user, type PortalKind } from '../../database/schema'
import { requireInternal, requirePublisher, type Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { discard } from '../files'
import { onceByKey } from '../idempotency'
import { notifyPortalPublication } from '../notifications'
import { requireVisibleProject } from '../projects'
import { type Context, type Draft, type ItemState, KINDS } from './items'
import { portalRecipients } from './readers'
import { versionDetails } from './versions'

export interface ItemRef { kind: PortalKind, id: string }
/** `revision`: the draft that was reviewed; left out by the routes that publish one thing and check it themselves. */
export interface DraftRef extends ItemRef { revision?: number }

/** Everything that publishes or withdraws on a project takes turns on its row. */
async function lockProject(tx: Tx, actor: Actor, projectId: string): Promise<Context> {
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
  const done = []
  for (const { kind, id, revision } of refs) {
    const out = await KINDS[kind].publish(ctx, id, revision) ?? opts.stale({ kind, id })
    if (out.snapshot) done.push({ kind, resourceId: id, snapshot: out.snapshot, mailTitle: out.mailTitle })
  }
  if (!done.length) return { id: null, published: 0, readers: 0 }
  const readers = await portalRecipients(ctx.tx, ctx.project.id)
  const now = new Date()
  const [publication] = await ctx.tx.insert(portalPublications).values({
    projectId: ctx.project.id, publishedBy: ctx.actor.userId, publishedAt: now, readerIds: readers.map(r => r.id), notifiedAt: readers.length ? now : null,
  }).returning({ id: portalPublications.id })
  await ctx.tx.insert(portalPublicationItems).values(done.map(({ mailTitle: _, ...item }) => ({ publicationId: publication!.id, ...item })))
  const titles = done.flatMap(i => i.mailTitle ?? [])
  if (opts.notice && titles.length) await notifyPortalPublication(ctx.tx, ctx.project, publication!.id, readers, titles)
  return { id: publication!.id, published: done.length, readers: readers.length }
}

const stale = (refs: ItemRef[]) => fail(409, 'publication_stale', { items: refs.map(({ kind, id }) => ({ kind, id })) })

/** Publishes the reviewed drafts together. If any of them is no longer as reviewed, none is published (B10). */
export async function publishPortal(actor: Actor, projectId: string, items: Required<DraftRef>[], key?: string) {
  requirePublisher(actor)
  return onceByKey(actor.userId, key, `portal.publish:${projectId}`, async (tx) => {
    const ctx = await lockProject(tx, actor, projectId)
    const drafts = await listDrafts(tx, actor, ctx.project)
    const changed = items.filter(i => !drafts.some(d => d.kind === i.kind && d.id === i.id && d.revision === i.revision))
    if (changed.length) stale(changed)
    // In the order they were prepared, so two versions of one file go out oldest first.
    const chosen = drafts.filter(d => items.some(i => i.kind === d.kind && i.id === d.id))
    return publishIn(ctx, chosen, { notice: true, stale: ref => stale([ref]) })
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

/** Takes one published thing back: the client sees what was there before, or nothing. Never sends mail. */
export async function withdrawPortalItem(actor: Actor, projectId: string, ref: DraftRef, staleCode = 'not_published') {
  requirePublisher(actor)
  return getDb().transaction(async (tx) => {
    const ctx = await lockProject(tx, actor, projectId)
    if (!await KINDS[ref.kind].withdraw(ctx, ref.id, ref.revision)) fail(409, staleCode)
    return { ok: true as const }
  })
}

/** Throws away a draft that was never published. */
export async function discardPortalDraft(actor: Actor, projectId: string, ref: ItemRef) {
  requireInternal(actor)
  const { storageKeys } = await getDb().transaction(async (tx) => {
    const ctx = await lockProject(tx, actor, projectId)
    const gone = await KINDS[ref.kind].discard(ctx, ref.id) || notFound()
    await audit(tx, actor, 'portal.draft_discard', 'project', projectId, { kind: ref.kind, itemId: ref.id })
    return gone
  })
  for (const key of storageKeys) await discard(key)
  return { ok: true as const }
}

/** What was published, newest first, and what the client sees of each thing now. */
export async function listPortalPublications(actor: Actor, projectId: string) {
  requireInternal(actor)
  const db = getDb()
  const project = await requireVisibleProject(actor, projectId)
  const rows = await db.select({
    publicationId: portalPublications.id, publishedAt: portalPublications.publishedAt, publishedByName: user.name,
    kind: portalPublicationItems.kind, resourceId: portalPublicationItems.resourceId, snapshot: portalPublicationItems.snapshot,
  }).from(portalPublications)
    .innerJoin(portalPublicationItems, eq(portalPublicationItems.publicationId, portalPublications.id))
    .innerJoin(user, eq(user.id, portalPublications.publishedBy))
    .where(eq(portalPublications.projectId, projectId)).orderBy(desc(portalPublications.publishedAt), desc(portalPublications.id)).limit(200)
  const states = new Map<typeof rows[number], ItemState>()
  for (const kind of new Set(rows.map(r => r.kind))) {
    const entries = rows.filter(r => r.kind === kind)
    const found = await KINDS[kind].states(db, project, entries)
    entries.forEach((e, i) => states.set(e, found[i]!))
  }
  const versions = await versionDetails(db, rows.filter(r => r.kind === 'version').map(r => r.resourceId))
  const linkIds = rows.filter(r => r.kind === 'link').map(r => r.resourceId)
  const links = linkIds.length ? await db.select({ id: projectLinks.id, url: projectLinks.url, version: projectLinks.version }).from(projectLinks).where(inArray(projectLinks.id, linkIds)) : []
  return rows.map((r) => {
    const { publicationId, publishedAt, publishedByName, kind, resourceId: id, snapshot: s } = r
    return {
      publicationId, publishedAt, publishedByName, kind, id, title: s.title, text: s.text, previous: s.previous, number: s.number ?? null, shared: s.shared ?? null,
      state: states.get(r)!, version: versions.get(id) ?? null, link: links.find(l => l.id === id) ?? null,
    }
  })
}

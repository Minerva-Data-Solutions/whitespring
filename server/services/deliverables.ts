// Deliverables, numbered versions and their files (v0.3.0, OR-7). Internal people who see the project create them;
// publishing and withdrawing a version needs the publish permission, is audited and never touches other versions.
import { and, desc, eq, inArray, sql } from 'drizzle-orm'
import { getDb } from '../database'
import { clientDocuments, comments, deliverableVersions, deliverables, files, plannedProjects, projects, user, versionDecisions } from '../database/schema'
import { proposesOutward, requirePublisher, type Actor } from './access/actor'
import { projectVisible } from './access/scope'
import { audit } from './audit'
import { fail, notFound } from './errors'
import { copyStored, discard, discardDetached, filePath, storeFile, type StoredFile } from './files'
import { deliverHeld } from './portal/deliveries'
import { sentDocument } from './portal/sent'
import { requireVisibleProject } from './projects'
import { lockProject, publishOne, withdrawPortalItem } from './portal/publications'
import { afterWithdrawal, decisionsOf, deleteDraftVersion, detachFiles, lockNumbering, publishedVersions, versionFiles } from './portal/versions'
import { webUrl } from '../../shared/utils/web-url'

function requireInternal(actor: Actor) {
  if (actor.role === 'client') fail(403, 'forbidden')
}

/** Changing what the client already sees is publishing: it takes the permission, and agents propose it. */
function requireOutward(actor: Actor) {
  if (proposesOutward(actor)) fail(403, 'approval_required')
  requirePublisher(actor)
}

async function visibleDeliverable(actor: Actor, id: string) {
  const [d] = await getDb().select().from(deliverables).where(eq(deliverables.id, id))
  if (!d) notFound()
  await requireVisibleProject(actor, d!.projectId)
  return d!
}

export async function createDeliverable(actor: Actor, projectId: string, input: { title: string, description?: string | null }) {
  requireInternal(actor)
  await requireVisibleProject(actor, projectId)
  const db = getDb()
  return db.transaction(async (tx) => {
    const [d] = await tx.insert(deliverables).values({ projectId, title: input.title, description: input.description ?? null, createdBy: actor.userId }).returning()
    await audit(tx, actor, 'deliverable.create', 'deliverable', d!.id, { projectId })
    return d!
  })
}

export async function updateDeliverable(actor: Actor, id: string, patch: { title?: string, description?: string | null, archived?: boolean }) {
  requireInternal(actor)
  const { projectId } = await visibleDeliverable(actor, id)
  const { archived, ...fields } = patch
  return getDb().transaction(async (tx) => {
    // The client reads the title of a published file, and whether it is there: changing either takes turns with publishing.
    await lockProject(tx, actor, projectId)
    const [before] = await tx.select().from(deliverables).where(eq(deliverables.id, id))
    const renamed = fields.title !== undefined && fields.title !== before!.title
    const shownOrHidden = archived !== undefined && archived !== !!before!.archivedAt
    const onPortal = (renamed || shownOrHidden) && !!(await publishedVersions(tx, [id])).get(id)!.length
    if (onPortal) requireOutward(actor)
    const [d] = await tx.update(deliverables).set({ ...fields, ...(archived === undefined ? {} : { archivedAt: archived ? new Date() : null }), updatedAt: new Date() })
      .where(eq(deliverables.id, id)).returning()
    // A draft looked at under the old title is no longer what would go out. The file's row first, as when a version is copied.
    if (renamed) {
      await tx.update(deliverableVersions).set({ revision: sql`${deliverableVersions.revision} + 1`, updatedAt: new Date() })
        .where(and(eq(deliverableVersions.deliverableId, id), eq(deliverableVersions.status, 'draft')))
    }
    // Back on the client's screen: what was written to them while it was away goes out now.
    if (onPortal && archived === false) await deliverHeld(tx, projectId)
    return d!
  })
}

export interface VersionInput {
  note?: string | null
  /** A website instead of a file. */
  url?: string | null
  approvalRequested?: boolean
  dueDate?: string | null
  file?: { data: Buffer, name: string }
  /** A file already streamed to disk by the upload handler; it is removed again if anything fails here. */
  stored?: StoredFile
}

/** Checks before reading an upload: who may add a version, and to which deliverable (so no bytes are stored for nothing). */
export async function assertCanAddVersion(actor: Actor, deliverableId: string) {
  requireInternal(actor)
  const d = await visibleDeliverable(actor, deliverableId)
  if (d.archivedAt) fail(409, 'deliverable_archived')
}

const addressOf = (url: string | null | undefined) => url?.trim() ? webUrl(url) ?? fail(400, 'invalid_url') : null

/** A new draft version (next number). The file is written first and removed again if the database write fails. */
export async function addVersion(actor: Actor, deliverableId: string, input: VersionInput) {
  let stored = input.stored
  try {
    await assertCanAddVersion(actor, deliverableId)
    const url = addressOf(input.url)
    const hasFile = !!(input.file || stored)
    if (url && hasFile) fail(400, 'validation_error')
    const note = input.note?.trim() || null
    if (!url && !hasFile && !note) fail(400, 'version_empty')
    if (input.file) stored = await storeFile(input.file.data, input.file.name, { actor })
    return await getDb().transaction(async (tx) => {
      const last = await lockNumbering(tx, deliverableId)
      const approvalRequested = input.approvalRequested ?? last.approvalRequested ?? true
      if (input.dueDate && !approvalRequested) fail(409, 'approval_not_requested')
      const [v] = await tx.insert(deliverableVersions)
        .values({ deliverableId, number: last.number, note, url, approvalRequested, dueDate: input.dueDate ?? null, authorId: actor.userId }).returning()
      if (stored) await tx.insert(files).values({ ...stored, ownerType: 'deliverable_version', ownerId: v!.id, createdBy: actor.userId })
      await audit(tx, actor, 'deliverable_version.create', 'deliverable_version', v!.id, { deliverableId, number: v!.number, file: stored ? { type: stored.mimeType, size: stored.sizeBytes, scan: stored.scanStatus } : null })
      return v!
    })
  }
  catch (err) {
    if (stored) await discard(stored.storageKey)
    throw err
  }
}

/** A version of a project the actor works on (404 otherwise), with its deliverable. */
async function internalVersion(actor: Actor, versionId: string) {
  requireInternal(actor)
  const [version] = await getDb().select().from(deliverableVersions).where(eq(deliverableVersions.id, versionId))
  if (!version) notFound()
  return { version: version!, deliverable: await visibleDeliverable(actor, version!.deliverableId) }
}

/** Before reading the upload of an edit: who may touch this version. */
export async function assertCanEditVersion(actor: Actor, versionId: string) {
  await internalVersion(actor, versionId)
}

export type VersionPatch = Omit<VersionInput, 'file'> & { revision: number }

/**
 * A draft can change in everything but its number; a published version only in the day its answer is wanted by, which
 * takes the publish permission. Every change moves the revision, so a review made before it no longer publishes.
 */
export async function updateVersion(actor: Actor, versionId: string, { revision, stored, ...patch }: VersionPatch) {
  try {
    await internalVersion(actor, versionId)
    if (patch.url?.trim() && stored) fail(400, 'validation_error')
    const { row, replaced } = await getDb().transaction(async (tx) => {
      const [v] = await tx.select().from(deliverableVersions).where(eq(deliverableVersions.id, versionId)).for('update')
      if (!v) notFound()
      const published = v!.status === 'published'
      const onlyDate = !stored && patch.note === undefined && patch.url === undefined && patch.approvalRequested === undefined
      if (v!.status === 'withdrawn' || (published && !onlyDate)) fail(409, 'not_draft')
      if (published) requireOutward(actor)
      if (v!.revision !== revision) fail(409, 'stale')

      const approvalRequested = patch.approvalRequested ?? v!.approvalRequested
      if (patch.dueDate && !approvalRequested) fail(409, 'approval_not_requested')
      const dueDate = !approvalRequested ? null : patch.dueDate !== undefined ? patch.dueDate : v!.dueDate
      const note = patch.note !== undefined ? patch.note?.trim() || null : v!.note
      const url = stored ? null : patch.url !== undefined ? addressOf(patch.url) : v!.url
      const replaced = stored || url ? await detachFiles(tx, versionId) : []
      if (stored) await tx.insert(files).values({ ...stored, ownerType: 'deliverable_version', ownerId: versionId, createdBy: actor.userId })
      if (!url && !note && !(await versionFiles(tx, [versionId])).size) fail(400, 'version_empty')

      const [row] = await tx.update(deliverableVersions).set({ note, url, approvalRequested, dueDate, revision: revision + 1, updatedAt: new Date() })
        .where(eq(deliverableVersions.id, versionId)).returning()
      await audit(tx, actor, published ? 'deliverable_version.due_date' : 'deliverable_version.edit', 'deliverable_version', versionId,
        { deliverableId: v!.deliverableId, ...(published ? { dueDate } : {}) })
      return { row: row!, replaced }
    })
    await discardDetached(replaced)
    return row
  }
  catch (err) {
    if (stored) await discard(stored.storageKey)
    throw err
  }
}

/**
 * A new draft, with the next number, holding what an earlier or withdrawn version had; no decision comes with it. A
 * draft left behind a newer published version can never go out, so it moves: it keeps its date and the old one goes.
 */
export async function copyVersion(actor: Actor, versionId: string) {
  const { version, deliverable } = await internalVersion(actor, versionId)
  if (deliverable.archivedAt) fail(409, 'deliverable_archived')
  const [file] = await getDb().select().from(files).where(and(eq(files.ownerType, 'deliverable_version'), eq(files.ownerId, versionId)))
  const stored = file
    ? await copyStored({ storageKey: file.storageKey, originalName: file.originalName, mimeType: file.mimeType, sizeBytes: file.sizeBytes, sha256: file.sha256, scanStatus: file.scanStatus })
    : undefined
  try {
    const { row, replaced } = await getDb().transaction(async (tx) => {
      const { number } = await lockNumbering(tx, deliverable.id)
      const [source] = await tx.select().from(deliverableVersions).where(eq(deliverableVersions.id, versionId)).for('update')
      if (!source || source.revision !== version.revision) fail(409, 'stale')
      const latest = (await publishedVersions(tx, [deliverable.id])).get(deliverable.id)![0]
      const behind = source!.status === 'draft' && !!latest && latest.number > source!.number
      const [row] = await tx.insert(deliverableVersions).values({
        deliverableId: deliverable.id, number, note: source!.note, url: source!.url, approvalRequested: source!.approvalRequested,
        dueDate: behind ? source!.dueDate : null, authorId: actor.userId,
      }).returning()
      if (stored) await tx.insert(files).values({ ...stored, ownerType: 'deliverable_version', ownerId: row!.id, createdBy: actor.userId })
      const replaced = behind ? await deleteDraftVersion(tx, versionId) : []
      await audit(tx, actor, 'deliverable_version.create', 'deliverable_version', row!.id, { deliverableId: deliverable.id, number, from: source!.number })
      return { row: row!, replaced }
    })
    await discardDetached(replaced)
    return row
  }
  catch (err) {
    if (stored) await discard(stored.storageKey)
    throw err
  }
}

/** The version and its project, for publishing or withdrawing it (404 unless the project is visible). */
async function versionToPublish(actor: Actor, versionId: string) {
  requirePublisher(actor)
  const [v] = await getDb().select().from(deliverableVersions).where(eq(deliverableVersions.id, versionId))
  if (!v) notFound()
  const d = await visibleDeliverable(actor, v!.deliverableId)
  return { projectId: d.projectId, status: v!.status }
}

async function reloadVersion(versionId: string) {
  const [v] = await getDb().select().from(deliverableVersions).where(eq(deliverableVersions.id, versionId))
  return v!
}

/** Publishes one version on its own: a publication of one, told to the client. `revision`: the draft as it was looked at. */
export async function publishVersion(actor: Actor, versionId: string, revision?: number) {
  const v = await versionToPublish(actor, versionId)
  if (v.status !== 'draft') fail(409, 'not_draft')
  // A proposal with no revision was made before they recorded one: it only publishes a draft nobody has touched.
  const reviewed = revision ?? (actor.via ? 1 : undefined)
  await publishOne(actor, v.projectId, { kind: 'version', id: versionId, revision: reviewed }, { notice: true, staleCode: reviewed === undefined ? 'not_draft' : 'stale' })
  return reloadVersion(versionId)
}

export async function withdrawVersion(actor: Actor, versionId: string) {
  const v = await versionToPublish(actor, versionId)
  await withdrawPortalItem(actor, v.projectId, { kind: 'version', id: versionId })
  return reloadVersion(versionId)
}

/** Internal view: every deliverable of the project with its versions (newest first) and file metadata. */
export async function listDeliverables(actor: Actor, projectId: string) {
  requireInternal(actor)
  await requireVisibleProject(actor, projectId)
  const db = getDb()
  const ds = await db.select().from(deliverables).where(eq(deliverables.projectId, projectId)).orderBy(desc(deliverables.createdAt))
  if (!ds.length) return []
  const vs = await db.select({
    id: deliverableVersions.id, deliverableId: deliverableVersions.deliverableId, number: deliverableVersions.number, note: deliverableVersions.note,
    url: deliverableVersions.url, approvalRequested: deliverableVersions.approvalRequested, dueDate: deliverableVersions.dueDate, revision: deliverableVersions.revision,
    status: deliverableVersions.status, authorName: user.name, createdAt: deliverableVersions.createdAt, publishedAt: deliverableVersions.publishedAt, withdrawnAt: deliverableVersions.withdrawnAt, lastRemindedAt: deliverableVersions.lastRemindedAt,
  }).from(deliverableVersions).innerJoin(user, eq(user.id, deliverableVersions.authorId))
    .where(inArray(deliverableVersions.deliverableId, ds.map(d => d.id))).orderBy(desc(deliverableVersions.number))
  const attached = await versionFiles(db, vs.map(v => v.id))
  const seen = await publishedVersions(db, ds.map(d => d.id))
  const decided = await decisionsOf(db, vs.filter(v => v.status !== 'draft').map(v => v.id))
  return ds.map(d => ({
    id: d.id, title: d.title, description: d.description, archivedAt: d.archivedAt, createdAt: d.createdAt,
    versions: vs.filter(v => v.deliverableId === d.id).map(({ deliverableId: _d, ...v }, _i, all) => {
      const published = seen.get(d.id)!
      const behind = v.status === 'draft' && !!published[0] && published[0].number > v.number
      const answer = decided.get(v.id)
      return {
        ...v,
        file: attached.get(v.id) ?? null,
        decision: v.status === 'draft' ? null
          : answer ? { state: answer.state, decidedAt: answer.decidedAt, decidedByName: answer.decidedByName }
            : v.approvalRequested ? { state: 'pending' as const, decidedAt: null, decidedByName: null } : null,
        newerPublished: behind ? published[0]!.number : null,
        nextNumber: behind ? all[0]!.number + 1 : null,
        withdrawal: v.status === 'published' ? afterWithdrawal(published, v.id, decided) : null,
      }
    }),
  }))
}

/** Every client decision on a deliverable's versions, newest first, with the comment written with it. */
export async function listDecisions(actor: Actor, deliverableId: string) {
  requireInternal(actor)
  await visibleDeliverable(actor, deliverableId)
  return getDb().select({
    id: versionDecisions.id, versionId: versionDecisions.versionId, number: deliverableVersions.number, decision: versionDecisions.decision,
    decidedAt: versionDecisions.decidedAt, decidedByName: user.name, comment: comments.body,
    withdrawn: sql<boolean>`${deliverableVersions.status} = 'withdrawn'`,
  }).from(versionDecisions).innerJoin(deliverableVersions, eq(deliverableVersions.id, versionDecisions.versionId))
    .innerJoin(user, eq(user.id, versionDecisions.decidedBy)).leftJoin(comments, eq(comments.id, versionDecisions.commentId))
    .where(eq(deliverableVersions.deliverableId, deliverableId)).orderBy(desc(versionDecisions.decidedAt), desc(versionDecisions.id))
}

/** Internal download: the file of a version or client document whose project the actor can see, or of a planned project (404 otherwise). */
export async function internalFile(actor: Actor, fileId: string) {
  requireInternal(actor)
  const db = getDb()
  const [f] = await db.select().from(files).where(eq(files.id, fileId))
  if (!f) notFound()
  if (f!.ownerType === 'client_document') {
    // A client's upload: whoever sees the project (archived ones included, they are kept).
    const [d] = await db.select({ projectId: clientDocuments.projectId }).from(clientDocuments).where(and(eq(clientDocuments.id, f!.ownerId), sentDocument()))
    if (!d) notFound()
    await requireVisibleProject(actor, d!.projectId).catch(() => notFound())
  }
  else if (f!.ownerType === 'planned_project') {
    // A proposal document (accounting-invoicing OR-10): whoever sees planned projects (the whole internal team).
    const [p] = await db.select({ id: plannedProjects.id }).from(plannedProjects).where(eq(plannedProjects.id, f!.ownerId))
    if (!p) notFound()
  }
  else {
    const [v] = await db.select({ deliverableId: deliverableVersions.deliverableId }).from(deliverableVersions).where(eq(deliverableVersions.id, f!.ownerId))
    if (!v) notFound()
    await visibleDeliverable(actor, v!.deliverableId).catch(() => notFound())
  }
  return { path: filePath(f!.storageKey), name: f!.originalName, type: f!.mimeType, size: f!.sizeBytes }
}

const UUID_RE = /^[0-9a-f-]{36}$/i

/** A version of this deliverable reached the portal (its title and state are then visible to the client). Hidden reads as missing. */
export async function hasPublishedVersion(actor: Actor, deliverableId: string) {
  if (!UUID_RE.test(deliverableId)) return false
  const [v] = await getDb().select({ id: deliverableVersions.id }).from(deliverableVersions)
    .innerJoin(deliverables, eq(deliverables.id, deliverableVersions.deliverableId))
    .innerJoin(projects, and(eq(projects.id, deliverables.projectId), projectVisible(actor)))
    .where(and(eq(deliverableVersions.deliverableId, deliverableId), eq(deliverableVersions.status, 'published'))).limit(1)
  return !!v
}

/** The client already sees this version, so editing it changes what the client sees. */
export async function isPublishedVersion(actor: Actor, versionId: string) {
  if (!UUID_RE.test(versionId)) return false
  const [v] = await getDb().select({ status: deliverableVersions.status }).from(deliverableVersions)
    .innerJoin(deliverables, eq(deliverables.id, deliverableVersions.deliverableId))
    .innerJoin(projects, and(eq(projects.id, deliverables.projectId), projectVisible(actor)))
    .where(eq(deliverableVersions.id, versionId))
  return v?.status === 'published'
}

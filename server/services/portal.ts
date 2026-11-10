// The ONLY read path of the client portal (v0.3.0). Every response is an explicit projection built here: never a
// database row, never an internal field (tasks, hours, amounts, costs, notes, internal ids, drafts). Anything the
// client may not see answers the same 404 as something that does not exist.
import { and, asc, desc, eq, inArray, isNull, sql, type SQL } from 'drizzle-orm'
import { getDb } from '../database'
import { clientAccess, clientProjectAccess, comments, deliverableVersions, deliverables, files, milestones, projectUpdates, projects, user, workAreas } from '../database/schema'
import type { Actor } from './access/actor'
import { fail, notFound } from './errors'
import { filePath } from './files'
import { onceByKey } from './idempotency'
import { notifyClientComment } from './notifications'
import { renderMarkdown } from './markdown'

/** The client user's active grant, or 401 (revoked between requests). */
async function grantOf(actor: Actor) {
  if (actor.role !== 'client') fail(403, 'forbidden')
  const [a] = await getDb().select().from(clientAccess).where(and(eq(clientAccess.userId, actor.userId), isNull(clientAccess.revokedAt)))
  if (!a) fail(401, 'unauthenticated')
  return a!
}

/** Projects this grant may see: same client, portal enabled, business area, and granted when restricted. */
function portalVisible(a: typeof clientAccess.$inferSelect): SQL {
  return and(
    eq(projects.clientId, a.clientAccountId),
    eq(projects.portalEnabled, true),
    sql`${projects.areaId} in (select ${workAreas.id} from ${workAreas} where ${workAreas.kind} = 'business')`,
    a.allProjects ? undefined : sql`${projects.id} in (select ${clientProjectAccess.projectId} from ${clientProjectAccess} where ${clientProjectAccess.clientAccessId} = ${a.id})`,
  )!
}

const projectProjection = {
  id: projects.id, name: projects.name, objective: projects.publishedObjective, status: projects.publishedStatus, publishedAt: projects.publishedAt,
}

export async function portalProjects(actor: Actor) {
  const a = await grantOf(actor)
  return getDb().select(projectProjection).from(projects).where(portalVisible(a)).orderBy(asc(projects.name))
}

export async function portalProject(actor: Actor, projectId: string) {
  const a = await grantOf(actor)
  const db = getDb()
  const [p] = await db.select(projectProjection).from(projects).where(and(eq(projects.id, projectId), portalVisible(a)))
  if (!p) notFound()
  const ms = await db.select({ id: milestones.id, title: milestones.title, dueDate: milestones.dueDate, done: sql<boolean>`${milestones.status} = 'done'` })
    .from(milestones).where(and(eq(milestones.projectId, projectId), eq(milestones.sharedWithClient, true)))
    .orderBy(asc(milestones.position), asc(milestones.dueDate))
  return { ...p!, milestones: ms }
}


/** Published updates of a project shared with me, newest first. Drafts and withdrawn ones do not exist here. */
export async function portalUpdates(actor: Actor, projectId: string) {
  const a = await grantOf(actor)
  const db = getDb()
  const [p] = await db.select({ id: projects.id }).from(projects).where(and(eq(projects.id, projectId), portalVisible(a)))
  if (!p) notFound()
  const rows = await db.select({ id: projectUpdates.id, title: projectUpdates.title, body: projectUpdates.body, publishedAt: projectUpdates.publishedAt })
    .from(projectUpdates).where(and(eq(projectUpdates.projectId, projectId), eq(projectUpdates.status, 'published')))
    .orderBy(desc(projectUpdates.publishedAt))
  return rows.map(r => ({ id: r.id, title: r.title, bodyHtml: renderMarkdown(r.body), publishedAt: r.publishedAt! }))
}

async function visibleProjectOr404(a: typeof clientAccess.$inferSelect, projectId: string) {
  const [p] = await getDb().select({ id: projects.id }).from(projects).where(and(eq(projects.id, projectId), portalVisible(a)))
  if (!p) notFound()
}

/** Deliverables with at least one published version; only published versions, newest first. No drafts, no authors. */
export async function portalDeliverables(actor: Actor, projectId: string) {
  const a = await grantOf(actor)
  await visibleProjectOr404(a, projectId)
  const db = getDb()
  const rows = await db.select({
    deliverableId: deliverables.id, title: deliverables.title, id: deliverableVersions.id, number: deliverableVersions.number,
    note: deliverableVersions.note, publishedAt: deliverableVersions.publishedAt,
  }).from(deliverableVersions).innerJoin(deliverables, eq(deliverables.id, deliverableVersions.deliverableId))
    .where(and(eq(deliverables.projectId, projectId), isNull(deliverables.archivedAt), eq(deliverableVersions.status, 'published')))
    .orderBy(asc(deliverables.title), desc(deliverableVersions.number))
  const fs = rows.length
    ? await db.select({ ownerId: files.ownerId, name: files.originalName, size: files.sizeBytes, type: files.mimeType }).from(files)
      .where(and(eq(files.ownerType, 'deliverable_version'), inArray(files.ownerId, rows.map(r => r.id))))
    : []
  const out: { id: string, title: string, versions: { id: string, number: number, noteHtml: string | null, publishedAt: Date, file: { name: string, size: number, type: string } | null }[] }[] = []
  for (const r of rows) {
    let d = out.find(x => x.id === r.deliverableId)
    if (!d) out.push(d = { id: r.deliverableId, title: r.title, versions: [] })
    const f = fs.find(x => x.ownerId === r.id)
    d.versions.push({ id: r.id, number: r.number, noteHtml: r.note ? renderMarkdown(r.note) : null, publishedAt: r.publishedAt!, file: f ? { name: f.name, size: f.size, type: f.type } : null })
  }
  return out
}

/** The file of a published version of a project shared with me; anything else is the same 404. */
export async function portalVersionFile(actor: Actor, versionId: string) {
  const a = await grantOf(actor)
  const db = getDb()
  const [v] = await db.select({ projectId: deliverables.projectId }).from(deliverableVersions)
    .innerJoin(deliverables, eq(deliverables.id, deliverableVersions.deliverableId))
    .where(and(eq(deliverableVersions.id, versionId), eq(deliverableVersions.status, 'published'), isNull(deliverables.archivedAt)))
  if (!v) notFound()
  await visibleProjectOr404(a, v!.projectId)
  const [f] = await db.select().from(files).where(and(eq(files.ownerType, 'deliverable_version'), eq(files.ownerId, versionId)))
  if (!f) notFound()
  return { path: filePath(f!.storageKey), name: f!.originalName, type: f!.mimeType, size: f!.sizeBytes }
}

/** A deliverable the client may discuss: not archived, at least one published version, project shared with them. */
async function discussable(a: typeof clientAccess.$inferSelect, deliverableId: string) {
  const [d] = await getDb().select({ projectId: deliverables.projectId }).from(deliverables)
    .where(and(eq(deliverables.id, deliverableId), isNull(deliverables.archivedAt),
      sql`exists (select 1 from ${deliverableVersions} where ${deliverableVersions.deliverableId} = ${deliverables.id} and ${deliverableVersions.status} = 'published')`))
  if (!d) notFound()
  await visibleProjectOr404(a, d!.projectId)
}

/** The client thread of a deliverable. Internal comments do not exist here. Authors by name, never by id. */
export async function portalComments(actor: Actor, deliverableId: string) {
  const a = await grantOf(actor)
  await discussable(a, deliverableId)
  const rows = await getDb().select({ id: comments.id, body: comments.body, createdAt: comments.createdAt, authorName: user.name, authorRole: user.role })
    .from(comments).innerJoin(user, eq(user.id, comments.authorId))
    .where(and(eq(comments.resourceType, 'deliverable'), eq(comments.resourceId, deliverableId), eq(comments.audience, 'client')))
    .orderBy(asc(comments.createdAt), asc(comments.id))
  return rows.map(r => ({ id: r.id, authorName: r.authorName, fromTeam: r.authorRole !== 'client', bodyHtml: renderMarkdown(r.body), createdAt: r.createdAt }))
}

/** A client comment always goes to the client audience. */
export async function portalComment(actor: Actor, deliverableId: string, input: { body: string }, key?: string) {
  const a = await grantOf(actor)
  await discussable(a, deliverableId)
  return onceByKey(actor.userId, key, `portal.comment:${deliverableId}`, async (tx) => {
    const [c] = await tx.insert(comments).values({ resourceType: 'deliverable', resourceId: deliverableId, audience: 'client', authorId: actor.userId, body: input.body })
      .returning({ id: comments.id, createdAt: comments.createdAt })
    return c!
  }).then(async (c) => { await notifyClientComment(deliverableId); return c })
}

// The fixed links of a project's home (client-portal OR-4), as the team prepares them. A published link never changes:
// editing it prepares the one that will replace it. Publishing and discarding go through publications.ts.
import { and, eq, sql } from 'drizzle-orm'
import { webUrl } from '../../../shared/utils/web-url'
import { getDb, type DbOrTx } from '../../database'
import { projectLinks } from '../../database/schema'
import { requireInternal, type Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { onceByKey } from '../idempotency'
import { requireVisibleProject } from '../projects'
import { lockProject, withdrawPortalItem } from './publications'

export interface LinkInput { title: string, url: string }

const view = (l: typeof projectLinks.$inferSelect) => ({ id: l.id, title: l.title, url: l.url, status: l.status, version: l.version, replacesId: l.replacesId })
const address = (value: string) => webUrl(value) ?? fail(400, 'invalid_url')

async function insertLink(db: DbOrTx, actor: Actor, projectId: string, values: LinkInput & { replacesId?: string, position?: number }) {
  const position = values.position
    ?? (await db.select({ next: sql<number>`coalesce(max(${projectLinks.position}), 0) + 1` }).from(projectLinks).where(eq(projectLinks.projectId, projectId)))[0]!.next
  const [l] = await db.insert(projectLinks).values({ ...values, projectId, position, authorId: actor.userId }).returning()
  await audit(db, actor, 'project_link.create', 'project_link', l!.id, { projectId })
  return l!
}

export async function createProjectLink(actor: Actor, projectId: string, input: LinkInput, key?: string) {
  requireInternal(actor)
  await requireVisibleProject(actor, projectId)
  const url = address(input.url)
  return onceByKey(actor.userId, key, `links.create:${projectId}`, async tx => view(await insertLink(tx, actor, projectId, { title: input.title, url })))
}

/** A link of a project the actor works on; a hidden one is the same 404 as one that does not exist. */
async function visibleLink(db: DbOrTx, actor: Actor, id: string) {
  requireInternal(actor)
  const [l] = await db.select().from(projectLinks).where(eq(projectLinks.id, id))
  if (!l) notFound()
  await requireVisibleProject(actor, l!.projectId, db).catch(() => notFound())
  return l!
}

/** Changes a draft. On a published link, changes (or prepares) the one that will replace it. */
export async function updateProjectLink(actor: Actor, id: string, { version, ...patch }: Partial<LinkInput> & { version: number }) {
  return getDb().transaction(async (tx) => {
    // Publishing and discarding take turns on the project: so does changing what they act on.
    await lockProject(tx, actor, (await visibleLink(tx, actor, id)).projectId)
    const l = await visibleLink(tx, actor, id)
    if (l.status === 'withdrawn') fail(409, 'not_published')
    if (l.version !== version) fail(409, 'stale')
    const changes = { ...patch, ...(patch.url === undefined ? {} : { url: address(patch.url) }) }
    const next = { version: sql`${projectLinks.version} + 1`, updatedAt: new Date() }
    let target = l
    // A link and its replacement are one thing to whoever edits them: both move the published one's version.
    const publishedId = l.status === 'published' ? id : l.replacesId
    if (publishedId) await tx.update(projectLinks).set(next).where(eq(projectLinks.id, publishedId))
    if (l.status === 'published') {
      const [draft] = await tx.select().from(projectLinks).where(and(eq(projectLinks.replacesId, id), eq(projectLinks.status, 'draft')))
      if (!draft) return view(await insertLink(tx, actor, l.projectId, { title: l.title, url: l.url, ...changes, replacesId: id, position: l.position }))
      target = draft
    }
    const [saved] = await tx.update(projectLinks).set({ ...changes, ...next }).where(eq(projectLinks.id, target.id)).returning()
    await audit(tx, actor, 'project_link.update', 'project_link', target.id, { projectId: l.projectId })
    return view(saved!)
  })
}

export async function withdrawProjectLink(actor: Actor, id: string) {
  const { projectId } = await visibleLink(getDb(), actor, id)
  return withdrawPortalItem(actor, projectId, { kind: 'link', id })
}

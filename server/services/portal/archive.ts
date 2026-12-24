// «Baixa-ho tot» (client-portal OR-5): the latest published version of each shared file of a project, nothing else.
import { access } from 'node:fs/promises'
import { and, desc, eq, inArray, isNull } from 'drizzle-orm'
import { getDb } from '../../database'
import { deliverableVersions, deliverables, files, projects } from '../../database/schema'
import type { Actor } from '../access/actor'
import { fail } from '../errors'
import { filePath } from '../files'
import { safeNames, type ZipEntry } from '../zip'
import { grantOf, visibleProjectOr404 } from './access'

/** Well under the 4 GiB from which a ZIP needs ZIP64. */
export const MAX_ZIP_BYTES = 2 * 1024 ** 3

/** What the download of everything holds. Everything that can refuse it does so here, before the first byte. */
export async function portalFilesArchive(actor: Actor, projectId: string): Promise<{ name: string, entries: ZipEntry[] }> {
  const a = await grantOf(actor)
  await visibleProjectOr404(a, projectId)
  const db = getDb()
  const [project] = await db.select({ name: projects.name }).from(projects).where(eq(projects.id, projectId))
  const latest = await db.selectDistinctOn([deliverables.title, deliverables.id], { id: deliverableVersions.id, publishedAt: deliverableVersions.publishedAt })
    .from(deliverableVersions).innerJoin(deliverables, eq(deliverables.id, deliverableVersions.deliverableId))
    .where(and(eq(deliverables.projectId, projectId), isNull(deliverables.archivedAt), eq(deliverableVersions.status, 'published')))
    .orderBy(deliverables.title, deliverables.id, desc(deliverableVersions.number))
  const attached = latest.length
    ? await db.select().from(files).where(and(eq(files.ownerType, 'deliverable_version'), inArray(files.ownerId, latest.map(v => v.id))))
    : []
  // A version that is a website has no file, and an older one is never given in its place.
  const given = latest.flatMap((v) => {
    const file = attached.find(f => f.ownerId === v.id)
    return file ? [{ file, modified: v.publishedAt! }] : []
  })
  if (!given.length) fail(409, 'no_files')
  if (given.reduce((total, g) => total + g.file.sizeBytes, 0) > MAX_ZIP_BYTES) fail(413, 'zip_too_large')
  const names = safeNames(given.map(g => g.file.originalName))
  const entries = given.map((g, i) => ({ name: names[i]!, path: filePath(g.file.storageKey), modified: g.modified }))
  await Promise.all(entries.map(e => access(e.path)))
  return { name: `${safeNames([project!.name])[0]}.zip`, entries }
}

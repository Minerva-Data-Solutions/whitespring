// What the client sees of one project, for the team to look at (client-portal B24–B26). Every part comes from the same
// function the client's page reads, for a project the actor has already been let into. A reading: nothing is written,
// nothing is marked as read, and nothing says what anybody has opened.
import { eq, inArray } from 'drizzle-orm'
import { getDb } from '../../database'
import { files, projects, workAreas } from '../../database/schema'
import { requireInternal, type Actor } from '../access/actor'
import { fail, notFound } from '../errors'
import { requireVisibleProject } from '../projects'
import { asksOf } from './asks'
import { commentsOf, conversationsOf } from './conversations'
import { homeOf, projectHome } from './home'
import { deliverablesOf, documentsOf, newsOf, requestOf, updatesOf } from './index'
import { portalReaders } from './readers'
import type { View } from './view'

export async function previewProjectPortal(actor: Actor, projectId: string, q: { view: View, open?: string }) {
  requireInternal(actor)
  const db = getDb()
  const p = await requireVisibleProject(actor, projectId)
  const [area] = await db.select({ kind: workAreas.kind }).from(workAreas).where(eq(workAreas.id, p.areaId))
  if (!p.clientId || area!.kind !== 'business') fail(400, 'portal_not_allowed')

  // Somebody who can come in, or nobody: the preview is read through their eyes and names only them (J2).
  const [viewer] = await portalReaders(db, projectId)
  const reader = { userId: viewer?.id ?? '', clientAccountId: p.clientId }
  const scope = eq(projects.id, projectId)
  const home = await homeOf(db, reader, scope, q.view)
  const asks = await asksOf(db, projectId, reader, q.view)
  const deliverables = await deliverablesOf(db, projectId, reader.userId, q.view)
  const conversations = await conversationsOf(db, projectId, reader, { view: q.view, unread: false })
  const documents = (await documentsOf(reader, { projectId })).map(({ requestId: _, ...d }) => d)
  // A response being written is the person's own until it is sent.
  const unsent = <T extends { draft: unknown }>(ask: T) => ({ ...ask, draft: null })

  const thread = async (ref: string) => {
    const [type, id] = ref.split(':')
    if (!conversations.some(c => c.type === type && c.id === id) && !(type === 'deliverable' && deliverables.some(d => d.id === id))) notFound()
    return type === 'deliverable'
      ? { type, comments: await commentsOf(db, id!, reader) }
      : { type: 'client_request' as const, request: await requestOf(db, id!, reader) }
  }

  return {
    view: q.view,
    viewer: viewer ? { name: viewer.name } : null,
    home: { ...home, waiting: home.waiting.map(w => w.type === 'ask' ? { ...w, ask: unsent(w.ask) } : w) },
    project: await projectHome(db, scope, reader.userId, q.view),
    news: newsOf(await updatesOf(db, projectId, q.view), deliverables),
    deliverables,
    asks: asks.map(unsent),
    documents,
    conversations,
    // The stored file behind each version and document shown, so it can be looked at through the team's own route.
    files: await storedFiles([...deliverables.flatMap(d => d.versions.map(v => v.id)), ...documents.map(d => d.id), ...asks.flatMap(a => a.answer?.files.map(f => f.id) ?? [])]),
    ...(q.open ? { thread: await thread(q.open) } : {}),
  }
}

/** The file of each version and document, by their id. */
async function storedFiles(ownerIds: string[]) {
  const rows = ownerIds.length ? await getDb().select({ owner: files.ownerId, id: files.id }).from(files).where(inArray(files.ownerId, ownerIds)) : []
  return Object.fromEntries(rows.map(r => [r.owner, r.id]))
}

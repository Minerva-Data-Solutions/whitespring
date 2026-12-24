// The client's record (client-portal B3): each of its projects with its portal's state, whose turn it is and who
// enters. The turns come from the same function as a project's tab, so the numbers can never differ.
import { and, asc, eq, inArray } from 'drizzle-orm'
import { getDb } from '../../database'
import { clientAccounts, milestones, projects, user, workAreas } from '../../database/schema'
import { requireInternal, type Actor } from '../access/actor'
import { projectVisible } from '../access/scope'
import { notFound } from '../errors'
import { isClosed } from './access'
import { listDrafts } from './publications'
import { pendingInvitationsOf, portalReadersOf, portalState } from './readers'
import { teamTurnsOf } from './turns'

export async function getClientPortal(actor: Actor, clientId: string) {
  requireInternal(actor)
  const db = getDb()
  const [client] = await db.select({ name: clientAccounts.name }).from(clientAccounts).where(eq(clientAccounts.id, clientId))
  if (!client) notFound()
  const rows = await db.select({ project: projects, ownerName: user.name, closed: isClosed }).from(projects)
    .innerJoin(workAreas, eq(workAreas.id, projects.areaId)).leftJoin(user, eq(user.id, projects.ownerId))
    .where(and(eq(projects.clientId, clientId), eq(workAreas.kind, 'business'), projectVisible(actor))).orderBy(asc(projects.name))
  const ids = rows.map(r => r.project.id)
  const { ours, waiting } = await teamTurnsOf(db, ids)
  const readers = await portalReadersOf(db, ids)
  const invited = await pendingInvitationsOf(db, ids)
  const path = ids.length
    ? await db.select({ projectId: milestones.projectId, title: milestones.title, status: milestones.status }).from(milestones)
      .where(inArray(milestones.projectId, ids)).orderBy(asc(milestones.position))
    : []

  const found = []
  for (const { project: p, ownerName, closed } of rows) {
    const mine = ours.filter(t => t.projectId === p.id)
    const theirs = waiting.filter(w => w.projectId === p.id)
    const stops = path.filter(m => m.projectId === p.id)
    const [first, next] = [mine[0], theirs[0]]
    found.push({
      id: p.id, name: p.name, status: p.status, closed, state: portalState(p), ownerName,
      readers: readers.filter(r => r.projectId === p.id).map(r => r.name),
      pending: invited.filter(i => i.projectId === p.id).length,
      drafts: (await listDrafts(db, actor, p)).length,
      ours: mine.length, firstOurs: first ? { kind: first.kind, title: first.title, by: first.by } : null,
      waiting: theirs.length, firstWaiting: next ? { kind: next.type === 'ask' ? 'ask' as const : 'approval' as const, title: next.title, dueDate: next.dueDate } : null,
      milestones: stops.map(m => m.status === 'done'), currentMilestone: stops.find(m => m.status !== 'done')?.title ?? null,
    })
  }
  // Open ones with something to do first, then the ones never opened, finished ones last.
  found.sort((a, b) => Number(a.closed) - Number(b.closed) || Number(a.state === 'not_open') - Number(b.state === 'not_open') || b.ours - a.ours || b.waiting - a.waiting)
  return { name: client!.name, projects: found }
}

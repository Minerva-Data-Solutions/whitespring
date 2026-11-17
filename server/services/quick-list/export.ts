// My own export of the quick list (v0.11.0, quick-list-goals 06): every item (open, done, missed), my repeating items
// and my personal goals, as JSON, and the items as CSV. Only ever the caller's own data; the admin's data export never
// includes any of it.
import { and, asc, eq } from 'drizzle-orm'
import { getDb } from '../../database'
import { goals, quickItems, quickSeries } from '../../database/schema'
import { requirePerson, type Actor } from '../access/actor'
import { fail } from '../errors'
import { toCsv } from '../exports'

function requireOwner(actor: Actor) {
  if (actor.role === 'client') fail(403, 'forbidden')
  requirePerson(actor)
}

export async function quickListExport(actor: Actor) {
  requireOwner(actor)
  const db = getDb()
  const items = await db.select({
    id: quickItems.id, title: quickItems.title, note: quickItems.note, day: quickItems.day, plannedOn: quickItems.plannedOn, status: quickItems.status,
    doneOn: quickItems.doneOn, clientId: quickItems.clientId, projectId: quickItems.projectId, goalId: quickItems.goalId, taskId: quickItems.taskId,
    seriesId: quickItems.seriesId, occurrenceOn: quickItems.occurrenceOn, createdAt: quickItems.createdAt,
  }).from(quickItems).where(eq(quickItems.ownerId, actor.userId)).orderBy(asc(quickItems.createdAt))
  const series = await db.select({ id: quickSeries.id, title: quickSeries.title, note: quickSeries.note, rule: quickSeries.rule, startsOn: quickSeries.startsOn, lastOn: quickSeries.lastOn, stoppedAt: quickSeries.stoppedAt })
    .from(quickSeries).where(eq(quickSeries.ownerId, actor.userId)).orderBy(asc(quickSeries.createdAt))
  const mine = await db.select({
    id: goals.id, title: goals.title, description: goals.description, period: goals.period, startsOn: goals.startsOn, measure: goals.measure, target: goals.target,
    count: goals.count, doneAt: goals.doneAt, status: goals.status, outcome: goals.outcome, closeNote: goals.closeNote, closedAt: goals.closedAt, archivedAt: goals.archivedAt,
  }).from(goals).where(and(eq(goals.scope, 'personal'), eq(goals.ownerId, actor.userId))).orderBy(asc(goals.startsOn))
  return { format: 'whitespring-quick-list', version: 1, exportedAt: new Date().toISOString(), items, series, goals: mine }
}

export async function quickListCsv(actor: Actor) {
  const { items } = await quickListExport(actor)
  return toCsv(['id', 'title', 'day', 'planned_on', 'status', 'done_on', 'client_id', 'project_id', 'goal_id', 'task_id', 'series_id', 'note'],
    items.map(i => [i.id, i.title, i.day, i.plannedOn, i.status, i.doneOn, i.clientId, i.projectId, i.goalId, i.taskId, i.seriesId, i.note]))
}

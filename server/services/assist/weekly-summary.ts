// Weekly summary (agents-actius 04): what was done, what is in progress or blocked, hours of the week, upcoming due
// dates, open client requests and health changes (v0.30.0), for a person, a project or the whole visible team. Read-only.
import { and, asc, eq, gte, inArray, isNotNull, lt, lte, sql, type SQL } from 'drizzle-orm'
import { getDb } from '../../database'
import { clientRequests, projectHealthChanges, projects, tasks, timeEntries, user } from '../../database/schema'
import type { Actor } from '../access/actor'
import { visibleProjectIds } from '../access/scope'
import { fail } from '../errors'
import { requireVisibleProject } from '../projects'
import { projectHoursSummary } from '../reports'
import { targetPerson, weekRange } from './common'

export type SummaryScope = 'person' | 'project' | 'team'

export async function weeklySummary(actor: Actor, q: { scope: SummaryScope, id?: string, week?: string }) {
  if (actor.role === 'client') fail(403, 'forbidden')
  const db = getDb()
  const w = await weekRange(q.week)
  const visible = sql`${tasks.projectId} in (${visibleProjectIds(actor)})`
  let label: string
  let scopeId: string | null = null
  let taskScope: SQL
  let entryScope: SQL
  let requestScope: SQL
  let projectScope: SQL
  if (q.scope === 'project') {
    if (!q.id) fail(400, 'validation_error', { issues: [{ path: 'id', code: 'required' }] })
    const p = await requireVisibleProject(actor, q.id!)
    label = p.name
    scopeId = p.id
    taskScope = eq(tasks.projectId, p.id)
    entryScope = eq(tasks.projectId, p.id)
    requestScope = eq(clientRequests.projectId, p.id)
    projectScope = eq(projects.id, p.id)
  }
  else if (q.scope === 'person') {
    const userId = await targetPerson(actor, q.id)
    const [u] = await db.select({ name: user.name }).from(user).where(eq(user.id, userId))
    label = u!.name
    scopeId = userId
    taskScope = eq(tasks.assigneeId, userId)
    entryScope = eq(timeEntries.userId, userId)
    requestScope = sql`${clientRequests.projectId} in (select ${projects.id} from ${projects} where ${projects.ownerId} = ${userId})`
    projectScope = eq(projects.ownerId, userId)
  }
  else {
    label = ''
    taskScope = sql`true`
    entryScope = sql`true`
    requestScope = sql`true`
    projectScope = sql`true`
  }

  const taskCols = { id: tasks.id, title: tasks.title, status: tasks.status, priority: tasks.priority, dueDate: tasks.dueDate, projectId: tasks.projectId, projectName: projects.name, assigneeName: user.name }
  const taskQuery = (where: SQL | undefined) => db.select(taskCols).from(tasks).innerJoin(projects, eq(projects.id, tasks.projectId)).leftJoin(user, eq(user.id, tasks.assigneeId))
    .where(and(visible, taskScope, where)).orderBy(sql`${tasks.dueDate} asc nulls last`, asc(tasks.title), asc(tasks.id)).limit(200)
  const [done, inProgress, blocked, dueSoon] = await Promise.all([
    // There is no completion date: a task counts as done this week if it is done and last changed this week (INICIAL).
    taskQuery(and(eq(tasks.status, 'done'), gte(tasks.updatedAt, w.from), lt(tasks.updatedAt, w.to))),
    taskQuery(inArray(tasks.status, ['in_progress', 'in_review'])),
    taskQuery(eq(tasks.status, 'blocked')),
    taskQuery(and(inArray(tasks.status, ['pending', 'ready', 'in_progress', 'blocked', 'in_review']), isNotNull(tasks.dueDate), lte(tasks.dueDate, w.sunday))),
  ])

  // Closed time inside the week, clipped to it, per project (only visible tasks).
  const secs = sql<number>`coalesce(sum(extract(epoch from (least(${timeEntries.endedAt}, ${w.to}) - greatest(${timeEntries.startedAt}, ${w.from})))), 0)::int`
  const hours = await db.select({ projectId: projects.id, projectName: projects.name, seconds: secs }).from(timeEntries)
    .innerJoin(tasks, eq(tasks.id, timeEntries.taskId)).innerJoin(projects, eq(projects.id, tasks.projectId))
    .where(and(visible, entryScope, isNotNull(timeEntries.endedAt), lt(timeEntries.startedAt, w.to), sql`${timeEntries.endedAt} > ${w.from}`))
    .groupBy(projects.id, projects.name).orderBy(asc(projects.name))

  const requests = await db.select({ id: clientRequests.id, title: clientRequests.title, kind: clientRequests.kind, status: clientRequests.status, projectId: projects.id, projectName: projects.name })
    .from(clientRequests).innerJoin(projects, eq(projects.id, clientRequests.projectId))
    .where(and(sql`${clientRequests.projectId} in (${visibleProjectIds(actor)})`, requestScope, inArray(clientRequests.status, ['new', 'in_progress'])))
    .orderBy(asc(clientRequests.createdAt)).limit(100)

  // Health changes of the week (project-health OR-5): the team reading's level changes (never economics) of the visible
  // projects in scope — for a person, the projects they own. A project's first reading is its starting point, not a change.
  const healthRows = await db.select({ projectId: projects.id, projectName: projects.name, from: projectHealthChanges.from, to: projectHealthChanges.to, at: projectHealthChanges.at, signals: projectHealthChanges.signals })
    .from(projectHealthChanges).innerJoin(projects, eq(projects.id, projectHealthChanges.projectId))
    .where(and(sql`${projects.id} in (${visibleProjectIds(actor)})`, projectScope, isNotNull(projectHealthChanges.from), gte(projectHealthChanges.at, w.from), lt(projectHealthChanges.at, w.to)))
    .orderBy(asc(projectHealthChanges.at), asc(projectHealthChanges.id)).limit(100)
  const healthChanges = healthRows.map(r => ({ ...r, signals: r.signals.map(x => ({ code: x.code, level: x.level })) }))

  // Hours against budget for the projects that had time this week (or the one project). Unknown stays null.
  const budgetIds = q.scope === 'project' ? [scopeId!] : hours.map(h => h.projectId)
  const budgets = await Promise.all(budgetIds.slice(0, 50).map(async (id) => {
    const s = await projectHoursSummary(actor, id)
    const name = hours.find(h => h.projectId === id)?.projectName ?? label
    return { projectId: id, projectName: name, closedSeconds: s.closedSeconds, budgetMinutes: s.budgetMinutes, consumption: s.consumption, deviationSeconds: s.deviationSeconds }
  }))

  return {
    scope: q.scope, id: scopeId, label: label || null, week: w.week, from: w.from, to: w.to, timezone: w.timezone,
    done, inProgress, blocked,
    dueSoon: dueSoon.map(t => ({ ...t, overdue: t.dueDate! < w.today })),
    hours: { totalSeconds: hours.reduce((a, h) => a + h.seconds, 0), byProject: hours },
    budgets, requests, healthChanges,
  }
}

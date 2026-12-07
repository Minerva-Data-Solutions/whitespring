// Global search for the command palette and agents (v0.5.0, us-diari 04). Same visibility as the lists: clients are
// company-wide for internal people; projects and tasks go through access/scope. Wildcards in the query are literal.
// Accents and case are ignored (keyboard-first, v0.33.0): `immutable_unaccent` comes from migration 0051.
import { and, asc, eq, inArray, sql, type SQL, type SQLWrapper } from 'drizzle-orm'
import { getDb } from '../database'
import { auditEvents, clientAccounts, plannedBlocks, projects, tasks, timeEntries, user } from '../database/schema'
import type { Actor } from './access/actor'
import { projectVisible, visibleProjectIds } from './access/scope'
import { fail } from './errors'
import { OPEN_STATUSES } from './tasks'

const LIMIT = 8
const RECENT_DAYS = 14
const pattern = (q: string) => `%${q.replace(/[\\%_]/g, c => `\\${c}`)}%`
/** `column` contains `like` (an escaped pattern), ignoring accents and case. */
const matches = (column: SQLWrapper, like: string) => sql`immutable_unaccent(${column}) ilike immutable_unaccent(${like})`

/** A task as search and suggestions show it: state, person, due date and priority. */
const taskFields = {
  id: tasks.id, title: tasks.title, projectId: tasks.projectId, projectName: projects.name, status: tasks.status,
  assigneeName: user.name, dueDate: tasks.dueDate, priority: tasks.priority,
}
function visibleTasks(actor: Actor, where: SQL | undefined) {
  return getDb().select(taskFields).from(tasks)
    .innerJoin(projects, eq(projects.id, tasks.projectId))
    .leftJoin(user, eq(user.id, tasks.assigneeId))
    .where(and(where, sql`${tasks.projectId} in (${visibleProjectIds(actor)})`))
}

export async function search(actor: Actor, raw: string) {
  if (actor.role === 'client') fail(403, 'forbidden')
  const q = raw.trim()
  if (q.length < 2 || q.length > 100) fail(400, 'validation_error', { issues: [{ path: 'q', code: q.length < 2 ? 'too_small' : 'too_big' }] })
  const like = pattern(q)
  const db = getDb()
  const [clients, projectRows, taskRows] = await Promise.all([
    db.select({ id: clientAccounts.id, name: clientAccounts.name }).from(clientAccounts)
      .where(matches(clientAccounts.name, like)).orderBy(asc(clientAccounts.name)).limit(LIMIT),
    db.select({ id: projects.id, name: projects.name, clientName: clientAccounts.name }).from(projects)
      .leftJoin(clientAccounts, eq(clientAccounts.id, projects.clientId))
      .where(and(matches(projects.name, like), projectVisible(actor))).orderBy(asc(projects.name)).limit(LIMIT),
    visibleTasks(actor, matches(tasks.title, like))
      .orderBy(sql`${tasks.status} in ('done', 'cancelled')`, asc(tasks.title)).limit(LIMIT),
  ])
  return { clients, projects: projectRows, tasks: taskRows }
}

/** Most urgent first: the order of `TASK_PRIORITIES` reversed. */
const priorityRank = sql`case ${tasks.priority} when 'urgent' then 0 when 'high' then 1 when 'normal' then 2 else 3 end`

/**
 * What the palette offers before anything is typed (keyboard-first 05). `mine`: my open tasks, by due date (none last)
 * then priority. `recent`: tasks where I logged time, had a planned block or made a change (audit trail) in the last
 * 14 days, by my latest touch. Both only ever hold tasks I can see now, so a personal area of someone else or a private
 * area I left never shows. An agent gets the tasks assigned to it and the ones it changed (it has no time or blocks).
 */
export async function searchSuggestions(actor: Actor, now = new Date()) {
  if (actor.role === 'client') fail(403, 'forbidden')
  const since = new Date(now.getTime() - RECENT_DAYS * 86_400_000)
  const touches = sql`(
    select ${timeEntries.taskId}::text as task_id, coalesce(${timeEntries.endedAt}, ${now}) as at from ${timeEntries}
      where ${timeEntries.userId} = ${actor.userId} and coalesce(${timeEntries.endedAt}, ${now}) >= ${since} and ${timeEntries.startedAt} <= ${now}
    union all
    select ${plannedBlocks.taskId}::text, least(${plannedBlocks.endsAt}, ${now}) from ${plannedBlocks}
      where ${plannedBlocks.userId} = ${actor.userId} and ${plannedBlocks.endsAt} >= ${since} and ${plannedBlocks.startsAt} <= ${now}
    union all
    select ${auditEvents.resourceId}, ${auditEvents.at} from ${auditEvents}
      where ${auditEvents.actorId} = ${actor.userId} and ${auditEvents.resourceType} = 'task' and ${auditEvents.at} >= ${since}
  )`
  const latest = getDb().$with('latest').as(
    getDb().select({ taskId: sql<string>`t.task_id`.as('task_id'), at: sql<Date>`max(t.at)`.as('at') }).from(sql`${touches} as t`).groupBy(sql`t.task_id`),
  )
  const [mine, recent] = await Promise.all([
    visibleTasks(actor, and(eq(tasks.assigneeId, actor.userId), inArray(tasks.status, OPEN_STATUSES)))
      .orderBy(sql`${tasks.dueDate} asc nulls last`, priorityRank, asc(tasks.title), asc(tasks.id)).limit(LIMIT),
    getDb().with(latest).select(taskFields).from(tasks)
      .innerJoin(latest, sql`${latest.taskId} = ${tasks.id}::text`)
      .innerJoin(projects, eq(projects.id, tasks.projectId))
      .leftJoin(user, eq(user.id, tasks.assigneeId))
      .where(sql`${tasks.projectId} in (${visibleProjectIds(actor)})`)
      .orderBy(sql`${latest.at} desc`, asc(tasks.id)).limit(LIMIT),
  ])
  return { mine, recent }
}

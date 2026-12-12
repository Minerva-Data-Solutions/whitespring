// Projects › «Línia de temps» (visual-redesign 01, OR-6): the visible projects that are not finished — active, on hold
// and drafts — each with its start and due date, the tasks done over the tasks not cancelled (never hours), the days it
// is past due with open work, the blocked tasks and the team's stored health level. The window shown is the UI's.
import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import { getDb } from '../database'
import { clientAccounts, projectHealth, projects, tasks } from '../database/schema'
import type { Actor } from './access/actor'
import { projectVisible } from './access/scope'
import { civilDate } from './projects'
import { getSettings } from './settings'

const GROUPS = ['active', 'on_hold', 'draft'] as const
const OPEN = sql`${tasks.status} not in ('done', 'cancelled')`

const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000)

export async function getProjectsTimeline(actor: Actor) {
  const db = getDb()
  const today = civilDate((await getSettings(db)).timezone)
  const counts = db.select({
    projectId: tasks.projectId,
    done: sql<number>`count(*) filter (where ${tasks.status} = 'done')::int`.as('done'),
    total: sql<number>`count(*) filter (where ${tasks.status} <> 'cancelled')::int`.as('total'),
    open: sql<number>`count(*) filter (where ${OPEN})::int`.as('open'),
    blocked: sql<number>`count(*) filter (where ${tasks.status} = 'blocked')::int`.as('blocked'),
  }).from(tasks).groupBy(tasks.projectId).as('counts')
  const rows = await db.select({
    id: projects.id, name: projects.name, status: projects.status, startDate: projects.startDate, dueDate: projects.dueDate,
    clientId: clientAccounts.id, clientName: clientAccounts.name, healthLevel: projectHealth.level,
    done: counts.done, total: counts.total, open: counts.open, blocked: counts.blocked,
  }).from(projects)
    .leftJoin(clientAccounts, eq(clientAccounts.id, projects.clientId))
    .leftJoin(projectHealth, eq(projectHealth.projectId, projects.id))
    .leftJoin(counts, eq(counts.projectId, projects.id))
    .where(and(inArray(projects.status, [...GROUPS]), projectVisible(actor)))
    .orderBy(sql`${projects.dueDate} asc nulls last`, asc(projects.name))
  const items = rows.map(r => ({
    id: r.id, name: r.name, status: r.status as typeof GROUPS[number], startDate: r.startDate, dueDate: r.dueDate,
    client: r.clientId ? { id: r.clientId, name: r.clientName! } : null,
    tasks: { done: r.done ?? 0, total: r.total ?? 0 },
    overdueDays: r.dueDate && r.dueDate < today && (r.open ?? 0) > 0 ? dayDiff(today, r.dueDate) : null,
    blockedTasks: r.blocked ?? 0,
    healthLevel: r.status === 'draft' ? null : r.healthLevel ?? null,
  }))
  return { today, items: GROUPS.flatMap(g => items.filter(i => i.status === g)) }
}

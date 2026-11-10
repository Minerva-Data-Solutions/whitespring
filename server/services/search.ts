// Global search for the command palette and agents (v0.5.0, us-diari 04). Same visibility as the lists: clients are
// company-wide for internal people; projects and tasks go through access/scope. Wildcards in the query are literal.
import { and, asc, eq, ilike, sql } from 'drizzle-orm'
import { getDb } from '../database'
import { clientAccounts, projects, tasks } from '../database/schema'
import type { Actor } from './access/actor'
import { projectVisible, visibleProjectIds } from './access/scope'
import { fail } from './errors'

const LIMIT = 8
const pattern = (q: string) => `%${q.replace(/[\\%_]/g, c => `\\${c}`)}%`

export async function search(actor: Actor, raw: string) {
  if (actor.role === 'client') fail(403, 'forbidden')
  const q = raw.trim()
  if (q.length < 2 || q.length > 100) fail(400, 'validation_error', { issues: [{ path: 'q', code: q.length < 2 ? 'too_small' : 'too_big' }] })
  const like = pattern(q)
  const db = getDb()
  const [clients, projectRows, taskRows] = await Promise.all([
    db.select({ id: clientAccounts.id, name: clientAccounts.name }).from(clientAccounts)
      .where(ilike(clientAccounts.name, like)).orderBy(asc(clientAccounts.name)).limit(LIMIT),
    db.select({ id: projects.id, name: projects.name, clientName: clientAccounts.name }).from(projects)
      .leftJoin(clientAccounts, eq(clientAccounts.id, projects.clientId))
      .where(and(ilike(projects.name, like), projectVisible(actor))).orderBy(asc(projects.name)).limit(LIMIT),
    db.select({ id: tasks.id, title: tasks.title, projectId: tasks.projectId, projectName: projects.name, status: tasks.status }).from(tasks)
      .innerJoin(projects, eq(projects.id, tasks.projectId))
      .where(and(ilike(tasks.title, like), sql`${tasks.projectId} in (${visibleProjectIds(actor)})`))
      .orderBy(sql`${tasks.status} in ('done', 'cancelled')`, asc(tasks.title)).limit(LIMIT),
  ])
  return { clients, projects: projectRows, tasks: taskRows }
}

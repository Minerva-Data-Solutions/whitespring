// Global search for the command palette and agents (v0.5.0, us-diari 04). Same visibility as the lists: clients are
// company-wide for internal people; projects and tasks go through access/scope. Wildcards in the query are literal.
// Accents and case are ignored (keyboard-first, v0.33.0): `immutable_unaccent` comes from migration 0051.
import { and, asc, desc, eq, inArray, not, or, sql, type SQL, type SQLWrapper } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../database'
import { auditEvents, clientAccounts, plannedBlocks, projects, tasks, timeEntries, user } from '../database/schema'
import type { Actor } from './access/actor'
import { projectVisible, visibleProjectIds } from './access/scope'
import { fail } from './errors'
import { OPEN_STATUSES } from './tasks'
import { matches, pattern } from './text-match'

const LIMIT = 8
/** Tasks come first in the palette, so they get a few more rows (fast-search, v0.36.6). */
const TASK_LIMIT = 10
const RECENT_DAYS = 14
/**
 * Typo tolerance (fast-search, v0.36.6, research in product/v0.36.6): a name matches literally when every word of the
 * query is in it (any order, accents and case ignored). Only when that finds fewer rows than the limit, a second pass
 * lets each word of `FUZZY_MIN` characters or more match a close stretch of the name instead (pg_trgm
 * `word_similarity` ≥ `FUZZY_THRESHOLD`, served by the trigram indexes of migration 0055); those rows come after the
 * literal ones. Per word, not per phrase: «fomulari valdacio» still finds «Formulari … validació».
 */
const FUZZY_MIN = 5
const FUZZY_THRESHOLD = '0.45'
/** A task as search and suggestions show it: state, person, due date and priority. */
const taskFields = {
  id: tasks.id, title: tasks.title, projectId: tasks.projectId, projectName: projects.name, status: tasks.status,
  assigneeName: user.name, dueDate: tasks.dueDate, priority: tasks.priority,
}
function visibleTasks(actor: Actor, where: SQL | undefined, db: DbOrTx = getDb()) {
  return db.select(taskFields).from(tasks)
    .innerJoin(projects, eq(projects.id, tasks.projectId))
    .leftJoin(user, eq(user.id, tasks.assigneeId))
    .where(and(where, sql`${tasks.projectId} in (${visibleProjectIds(actor)})`))
}

/** How a name matches the query: the literal and typo-tolerant filters and the ranking pieces, accent- and case-free. */
function matcher(column: SQLWrapper, q: string) {
  const words = q.split(' ')
  const name = sql`immutable_unaccent(${column})`
  const literal = and(...words.map(w => matches(column, pattern(w))))!
  const escaped = q.replace(/[\\%_]/g, c => `\\${c}`)
  const long = words.filter(w => w.length >= FUZZY_MIN)
  return {
    literal,
    /** Every word in the name or, for the longer ones, close to some stretch of it; never a literal match again. */
    fuzzy: long.length
      ? and(not(literal), ...words.map(w => (w.length >= FUZZY_MIN ? or(matches(column, pattern(w)), sql`immutable_unaccent(${w}) <% ${name}`) : matches(column, pattern(w)))))
      : undefined,
    /** Same name, then starts with it, then a word starts with it, then contains it, then has every word. */
    tier: sql`case
      when lower(${name}) = lower(immutable_unaccent(${q})) then 0
      when ${name} ilike immutable_unaccent(${`${escaped}%`}) then 1
      when ${name} ilike immutable_unaccent(${`% ${escaped}%`}) then 2
      when ${name} ilike immutable_unaccent(${`%${escaped}%`}) then 3
      else 4 end`,
    /** Closest first among the typo-tolerant ones (only computed for them: it is the costly part). */
    closeness: sql`(${sql.join(long.map(w => sql`word_similarity(immutable_unaccent(${w}), ${name})`), sql` + `)}) desc`,
  }
}

/** The literal pass, then — if it left room — the typo-tolerant pass, its rows after the literal ones. */
async function twoPass<T>(limit: number, literal: (n: number) => Promise<T[]>, fuzzy: ((n: number) => Promise<T[]>) | undefined) {
  const rows = await literal(limit)
  return rows.length < limit && fuzzy ? [...rows, ...await fuzzy(limit - rows.length)] : rows
}

/** In progress first, then pending and ready, then blocked; in review, done and cancelled further down. */
const taskStatusRank = sql`case ${tasks.status} when 'in_progress' then 0 when 'pending' then 1 when 'ready' then 1 when 'blocked' then 2 when 'in_review' then 3 when 'done' then 4 else 5 end`
/** Active projects first, then drafts and on hold; completed and archived last. */
const projectStatusRank = sql`case ${projects.status} when 'active' then 0 when 'draft' then 1 when 'on_hold' then 2 when 'completed' then 3 else 4 end`
/** Active clients first, then the open pipeline (proposal sent, talking, prospect), on hold, lost; inactive ones last. */
const clientRank = sql`case when ${clientAccounts.status} = 'inactive' then 9 else case ${clientAccounts.stage} when 'active' then 0 when 'proposal_sent' then 1 when 'talking' then 2 when 'prospect' then 3 when 'on_hold' then 4 else 5 end end`

/**
 * The command palette's search (fast-search, v0.36.6). Literal matches before typo-tolerant ones; within them tasks go
 * by status (in progress → pending/ready → blocked → in review → done → cancelled), then how well the title matches,
 * then the most recently changed; projects by status and clients by relationship (active first) the same way.
 */
export async function search(actor: Actor, raw: string) {
  if (actor.role === 'client') fail(403, 'forbidden')
  const q = raw.trim().replace(/\s+/gu, ' ')
  if (q.length < 2 || q.length > 100) fail(400, 'validation_error', { issues: [{ path: 'q', code: q.length < 2 ? 'too_small' : 'too_big' }] })
  const t = matcher(tasks.title, q)
  const p = matcher(projects.name, q)
  const c = matcher(clientAccounts.name, q)
  // `<%` reads its threshold from the session: set it for this transaction only, then run every pass on its connection.
  return getDb().transaction(async (db) => {
    if (t.fuzzy) await db.execute(sql`select set_config('pg_trgm.word_similarity_threshold', ${FUZZY_THRESHOLD}, true)`)
    const taskQuery = (where: SQL, order: SQL[], n: number) => visibleTasks(actor, where, db)
      .orderBy(taskStatusRank, ...order, desc(tasks.updatedAt), asc(tasks.id)).limit(n)
    const projectQuery = (where: SQL, order: SQL[], n: number) => db.select({ id: projects.id, name: projects.name, clientName: clientAccounts.name, status: projects.status }).from(projects)
      .leftJoin(clientAccounts, eq(clientAccounts.id, projects.clientId))
      .where(and(where, projectVisible(actor)))
      .orderBy(projectStatusRank, ...order, desc(projects.updatedAt), asc(projects.id)).limit(n)
    const clientQuery = (where: SQL, order: SQL[], n: number) => db.select({ id: clientAccounts.id, name: clientAccounts.name, status: clientAccounts.status, stage: clientAccounts.stage }).from(clientAccounts)
      .where(where)
      .orderBy(clientRank, ...order, asc(clientAccounts.name), asc(clientAccounts.id)).limit(n)
    const taskRows = await twoPass(TASK_LIMIT, n => taskQuery(t.literal, [t.tier], n), t.fuzzy && (n => taskQuery(t.fuzzy!, [t.closeness], n)))
    const projectRows = await twoPass(LIMIT, n => projectQuery(p.literal, [p.tier], n), p.fuzzy && (n => projectQuery(p.fuzzy!, [p.closeness], n)))
    const clients = await twoPass(LIMIT, n => clientQuery(c.literal, [c.tier], n), c.fuzzy && (n => clientQuery(c.fuzzy!, [c.closeness], n)))
    return { clients, projects: projectRows, tasks: taskRows }
  })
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

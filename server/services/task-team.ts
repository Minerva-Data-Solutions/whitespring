// Tasques › «Equip» (visual-redesign 01, OR-7): what each person has to act on. One row per internal person (or agent)
// with open work — me first, then by name — and «Sense responsable» last; two columns, «Per fer» (pending, ready) and
// «En marxa» (in progress, blocked, in review). A task in review with a reviewer is on the reviewer's row (to review),
// otherwise on its assignee's. Order in a cell: overdue → by due date → no date, with on-hold and draft projects after.
// `issues`: only overdue or blocked tasks. «N fetes aquesta setmana» per person (done since Monday, local time), and the
// work tree of whoever shares it (v0.44.0), only for people.
import { and, eq, inArray, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import { getDb } from '../database'
import { projects, tasks, user } from '../database/schema'
import { fromZoned, mondayOf } from '../../shared/utils/tz'
import type { Actor } from './access/actor'
import { visibleProjectIds } from './access/scope'
import { civilDate } from './projects'
import type { SharedTree } from '../../shared/utils/work-tree'
import { getSettings } from './settings'
import { listSharedTrees } from './work-tree'

const TODO = ['pending', 'ready'] as const
const DOING = ['in_progress', 'blocked', 'in_review'] as const
const LIVE_PROJECTS = ['active', 'on_hold', 'draft'] as const

export async function getTaskTeam(actor: Actor, opts: { issues?: boolean } = {}) {
  const db = getDb()
  const { timezone } = await getSettings(db)
  const today = civilDate(timezone)
  const weekStart = mondayOf(today)
  const assignee = alias(user, 'assignee')
  const reviewer = alias(user, 'reviewer')
  const visible = sql`${tasks.projectId} in (${visibleProjectIds(actor)})`
  const [rows, done, trees] = await Promise.all([
    db.select({
      id: tasks.id, title: tasks.title, status: tasks.status, dueDate: tasks.dueDate,
      projectId: projects.id, projectName: projects.name, projectStatus: projects.status,
      assigneeId: tasks.assigneeId, assigneeName: assignee.name, assigneeKind: assignee.kind,
      reviewerId: tasks.reviewerId, reviewerName: reviewer.name, reviewerKind: reviewer.kind,
    }).from(tasks).innerJoin(projects, eq(projects.id, tasks.projectId))
      .leftJoin(assignee, eq(assignee.id, tasks.assigneeId)).leftJoin(reviewer, eq(reviewer.id, tasks.reviewerId))
      .where(and(visible, inArray(tasks.status, [...TODO, ...DOING]), inArray(projects.status, [...LIVE_PROJECTS]))),
    db.select({ userId: tasks.assigneeId, n: sql<number>`count(*)::int` }).from(tasks)
      .where(and(visible, eq(tasks.status, 'done'), sql`${tasks.statusChangedAt} >= ${fromZoned(weekStart, 0, timezone)}`, sql`${tasks.assigneeId} is not null`))
      .groupBy(tasks.assigneeId),
    actor.kind === 'person' ? listSharedTrees() : [],
  ])

  type Row = typeof rows[number]
  const overdue = (r: Row) => !!r.dueDate && r.dueDate < today
  const issue = (r: Row) => overdue(r) || r.status === 'blocked'
  const people = new Map<string, { id: string, name: string, kind: string }>()
  const cells = new Map<string | null, { todo: ReturnType<typeof view>[], doing: ReturnType<typeof view>[] }>()
  function view(r: Row, toReview: boolean) {
    return {
      id: r.id, title: r.title, status: r.status, dueDate: r.dueDate, overdue: overdue(r),
      project: { id: r.projectId, name: r.projectName, status: r.projectStatus },
      assignee: r.assigneeId ? { id: r.assigneeId, name: r.assigneeName! } : null,
      reviewer: r.reviewerId ? { id: r.reviewerId, name: r.reviewerName! } : null,
      toReview,
    }
  }
  const cell = (key: string | null) => cells.get(key) ?? (cells.set(key, { todo: [], doing: [] }), cells.get(key)!)
  for (const r of rows) {
    if (opts.issues && !issue(r)) continue
    const toReview = r.status === 'in_review' && !!r.reviewerId
    const owner = toReview ? r.reviewerId : r.assigneeId
    if (toReview) people.set(r.reviewerId!, { id: r.reviewerId!, name: r.reviewerName!, kind: r.reviewerKind! })
    else if (r.assigneeId) people.set(r.assigneeId, { id: r.assigneeId, name: r.assigneeName!, kind: r.assigneeKind! })
    const c = cell(owner)
    ;((TODO as readonly string[]).includes(r.status) ? c.todo : c.doing).push(view(r, toReview))
  }
  const later = (p: { status: string }) => (p.status === 'active' ? 0 : 1)
  const order = (a: ReturnType<typeof view>, b: ReturnType<typeof view>) =>
    later(a.project) - later(b.project) || Number(b.overdue) - Number(a.overdue)
    || (a.dueDate ?? '9999-12-31').localeCompare(b.dueDate ?? '9999-12-31') || a.title.localeCompare(b.title)
  for (const c of cells.values()) { c.todo.sort(order); c.doing.sort(order) }
  const doneBy = new Map(done.map(d => [d.userId!, d.n]))
  const treeOf = new Map(trees.map(({ person, tree }) => [person.id, tree]))
  const persons = [...people.values()].sort((a, b) => Number(b.id === actor.userId) - Number(a.id === actor.userId) || a.name.localeCompare(b.name))
  const out: { person: { id: string, name: string, kind: string } | null, tree: SharedTree | null, me: boolean, doneThisWeek: number, todo: ReturnType<typeof view>[], doing: ReturnType<typeof view>[] }[] =
    persons.map(p => ({ person: p, tree: treeOf.get(p.id) ?? null, me: p.id === actor.userId, doneThisWeek: doneBy.get(p.id) ?? 0, ...cells.get(p.id)! }))
  if (cells.has(null)) out.push({ person: null, tree: null, me: false, doneThisWeek: 0, ...cells.get(null)! })
  return { today, weekStart, issues: rows.filter(issue).length, rows: out }
}

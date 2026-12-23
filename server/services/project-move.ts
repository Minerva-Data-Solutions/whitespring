// Moving a project to another area (project-area, v0.16.0): who loses and who gains access, what blocks the move and
// what is cleaned up, computed the same way for the preview (`preview`) and the move itself, inside one transaction.
// Hours are history and never change; past blocks stay; nothing is said about an area the actor cannot see.
import { and, eq, gte, inArray, isNull, ne, sql } from 'drizzle-orm'
import type { DbOrTx } from '../database'
import { automationRules, expenses, goals, plannedBlocks, projectMembers, projects, recurringExpenses, tasks, timeEntries, user, workAreaMembers, workAreas } from '../database/schema'
import type { Actor } from './access/actor'
import { audit } from './audit'
import { pauseRule } from './automations/rules'
import { queueUnpublish } from './calendar-sync/publish'
import { fail } from './errors'
import { onceByKey } from './idempotency'
import { notify } from './notifications'
import { OPEN_STATUSES } from './tasks'
import { assertGroupChange, groupOf } from './month-lock'

type Project = typeof projects.$inferSelect
type Area = typeof workAreas.$inferSelect

export interface MoveBlocker { code: 'timer_running' | 'portal_open' | 'others_time' | 'has_expenses', userId?: string, name?: string, taskTitle?: string | null }
export interface MovePreview {
  from: { id: string, name: string, kind: 'business' | 'personal' }
  to: { id: string, name: string, kind: 'business' | 'personal', visibility: 'members' | 'all_internal' }
  losing: { userId: string, name: string, openTasks: number, futureBlocks: number, rules: number, timerRunning: boolean }[]
  gaining: { everyone: boolean, people: { userId: string, name: string }[] }
  removedMembers: number
  removedGoalLinks: number
  blockers: MoveBlocker[]
}

const internalActive = sql`${user.role} in ('admin', 'member') and coalesce(${user.banned}, false) = false`

/** People (and agents) who see a project when it is in `area`; participants count only in a business area. */
async function viewersOf(db: DbOrTx, area: Area, projectId: string): Promise<Map<string, string>> {
  let rows: { id: string, name: string }[]
  if (area.kind === 'personal') {
    rows = await db.select({ id: user.id, name: user.name }).from(user).where(and(eq(user.id, area.ownerUserId!), internalActive))
  }
  else if (area.visibility === 'all_internal') {
    rows = await db.select({ id: user.id, name: user.name }).from(user).where(internalActive)
  }
  else {
    rows = await db.select({ id: user.id, name: user.name }).from(user).where(and(internalActive, sql`(
      exists (select 1 from ${workAreaMembers} where ${workAreaMembers.areaId} = ${area.id} and ${workAreaMembers.userId} = ${user.id})
      or exists (select 1 from ${projectMembers} where ${projectMembers.projectId} = ${projectId} and ${projectMembers.userId} = ${user.id}))`))
  }
  return new Map(rows.map(r => [r.id, r.name]))
}

/**
 * The destination the actor may move to: a business area they belong to (or open to all internal staff), or their own
 * personal area; never archived, never the current one. An area they cannot see is `invalid_area`, as before; one whose
 * name an admin sees without being a member is `area_not_member`.
 */
async function targetArea(db: DbOrTx, actor: Actor, current: Project, areaId: string) {
  if (areaId === current.areaId) fail(400, 'same_area')
  const [a] = await db.select().from(workAreas).where(eq(workAreas.id, areaId))
  if (!a || actor.role === 'client' || (a.kind === 'personal' && a.ownerUserId !== actor.userId)) fail(400, 'invalid_area')
  if (a!.kind === 'business' && a!.visibility === 'members') {
    const [m] = await db.select({ u: workAreaMembers.userId }).from(workAreaMembers).where(and(eq(workAreaMembers.areaId, a!.id), eq(workAreaMembers.userId, actor.userId)))
    if (!m) fail(actor.role === 'admin' ? 403 : 400, actor.role === 'admin' ? 'area_not_member' : 'invalid_area')
  }
  if (a!.archivedAt) fail(400, 'area_archived')
  return a!
}

const count = (n: unknown) => Number(n ?? 0)

/** What moving `current` to `areaId` would do. Pure reading; `applyMove` writes it. */
export async function previewMove(db: DbOrTx, actor: Actor, current: Project, areaId: string, now = new Date()): Promise<MovePreview> {
  const to = await targetArea(db, actor, current, areaId)
  const [from] = await db.select().from(workAreas).where(eq(workAreas.id, current.areaId))
  // Participants do not survive a move into a personal area (review-findings #1).
  const before = await viewersOf(db, from!, current.id)
  const after = await viewersOf(db, to, current.id)
  const lost = [...before.keys()].filter(id => !after.has(id))
  const projectTasks = sql`select ${tasks.id} from ${tasks} where ${tasks.projectId} = ${current.id}`

  const losing: MovePreview['losing'] = []
  const blockers: MoveBlocker[] = []
  for (const userId of lost) {
    const [t] = await db.select({ n: sql<number>`count(*)` }).from(tasks)
      .where(and(eq(tasks.projectId, current.id), eq(tasks.assigneeId, userId), inArray(tasks.status, OPEN_STATUSES)))
    const [b] = await db.select({ n: sql<number>`count(*)` }).from(plannedBlocks)
      .where(and(eq(plannedBlocks.userId, userId), gte(plannedBlocks.startsAt, now), sql`${plannedBlocks.taskId} in (${projectTasks})`))
    const [r] = await db.select({ n: sql<number>`count(*)` }).from(automationRules)
      .where(and(eq(automationRules.projectId, current.id), eq(automationRules.createdBy, userId), eq(automationRules.status, 'enabled')))
    const [running] = await db.select({ title: tasks.title }).from(timeEntries).innerJoin(tasks, eq(tasks.id, timeEntries.taskId))
      .where(and(eq(timeEntries.userId, userId), isNull(timeEntries.endedAt), eq(tasks.projectId, current.id)))
    const name = before.get(userId)!
    losing.push({ userId, name, openTasks: count(t?.n), futureBlocks: count(b?.n), rules: count(r?.n), timerRunning: !!running })
    if (running) blockers.push({ code: 'timer_running', userId, name, taskTitle: running.title })
  }
  losing.sort((a, b) => a.name.localeCompare(b.name))

  if (to.kind === 'personal') {
    if (current.portalEnabled) blockers.push({ code: 'portal_open' })
    const [others] = await db.select({ id: timeEntries.id }).from(timeEntries)
      .where(and(ne(timeEntries.userId, actor.userId), sql`${timeEntries.taskId} in (${projectTasks})`)).limit(1)
    if (others) blockers.push({ code: 'others_time' })
    // An expense charged to it is company accounting (its direct cost is managed from the expense): it never goes into a
    // personal area, where the accounting people could no longer see it (accounting-expenses, nasty judge round 1).
    const [expense] = await db.select({ id: expenses.id }).from(expenses).where(and(eq(expenses.projectId, current.id), isNull(expenses.archivedAt))).limit(1)
    const [template] = expense ? [] : await db.select({ id: recurringExpenses.id }).from(recurringExpenses).where(and(eq(recurringExpenses.projectId, current.id), eq(recurringExpenses.active, true))).limit(1)
    if (expense || template) blockers.push({ code: 'has_expenses' })
  }

  const everyone = to.kind === 'business' && to.visibility === 'all_internal' && !(from!.kind === 'business' && from!.visibility === 'all_internal')
  const people = everyone ? [] : [...after.entries()].filter(([id]) => !before.has(id)).map(([userId, name]) => ({ userId, name })).sort((a, b) => a.name.localeCompare(b.name))
  const [members] = to.kind === 'personal'
    ? await db.select({ n: sql<number>`count(*)` }).from(projectMembers).where(eq(projectMembers.projectId, current.id))
    : [{ n: 0 }]
  // A company goal never counts tasks of an area not visible to everyone (quick-list-goals 04).
  const [links] = to.kind === 'business' && to.visibility === 'all_internal'
    ? [{ n: 0 }]
    : await db.select({ n: sql<number>`count(*)` }).from(tasks).innerJoin(goals, eq(goals.id, tasks.goalId)).where(and(eq(tasks.projectId, current.id), eq(goals.scope, 'company')))

  return {
    from: { id: from!.id, name: from!.name, kind: from!.kind },
    to: { id: to.id, name: to.name, kind: to.kind, visibility: to.visibility },
    losing, gaining: { everyone, people }, removedMembers: count(members?.n), removedGoalLinks: count(links?.n), blockers,
  }
}

/**
 * Everything a move does except changing the project row itself (the caller does that with its version check, so a
 * stale version rolls all of this back): pause the rules of those who lose access (while they still see them, so the
 * usual notice reaches them), unassign their open tasks, delete their future blocks, drop participants into a personal
 * area, tell those who lost tasks, and audit it.
 */
export async function applyMove(tx: DbOrTx, actor: Actor, current: Project, areaId: string, now = new Date()) {
  const preview = await previewMove(tx, actor, current, areaId, now)
  if (preview.blockers.length) fail(409, 'move_blocked', { blockers: preview.blockers })
  // A personal area is outside every month close: moving between a personal and a company area takes the project out
  // of its month-close group or into one, and neither may touch a closed month (month-close 03).
  await assertGroupChange(tx, current.id, groupOf({ ...current, kind: preview.to.kind }))
  const lost = preview.losing.map(l => l.userId)
  const projectTasks = sql`select ${tasks.id} from ${tasks} where ${tasks.projectId} = ${current.id}`
  let unassigned = 0
  let deleted = 0
  let paused = 0
  if (lost.length) {
    const rules = await tx.select({ id: automationRules.id }).from(automationRules)
      .where(and(eq(automationRules.projectId, current.id), inArray(automationRules.createdBy, lost), eq(automationRules.status, 'enabled')))
    for (const r of rules) if (await pauseRule(tx, r.id, 'project_not_visible')) paused++
    unassigned = (await tx.update(tasks).set({ assigneeId: null, version: sql`${tasks.version} + 1`, updatedAt: now })
      .where(and(eq(tasks.projectId, current.id), inArray(tasks.assigneeId, lost), inArray(tasks.status, OPEN_STATUSES))).returning({ id: tasks.id })).length
    const blocks = await tx.select({ id: plannedBlocks.id }).from(plannedBlocks)
      .where(and(inArray(plannedBlocks.userId, lost), gte(plannedBlocks.startsAt, now), sql`${plannedBlocks.taskId} in (${projectTasks})`))
    for (const b of blocks) await queueUnpublish(tx, b.id)
    if (blocks.length) await tx.delete(plannedBlocks).where(inArray(plannedBlocks.id, blocks.map(b => b.id)))
    deleted = blocks.length
  }
  if (preview.to.kind === 'personal') await tx.delete(projectMembers).where(eq(projectMembers.projectId, current.id))
  // Never says where the project went: only its name, which they knew.
  for (const l of preview.losing.filter(x => x.openTasks > 0)) {
    await notify(tx, { userId: l.userId, kind: 'project_moved', title: current.name, resourceType: 'project', resourceId: current.id, path: '/today', dedupeKey: `moved:${current.id}:${l.userId}:${now.toISOString()}`, actorId: actor.userId })
  }
  await audit(tx, actor, 'project.move', 'project', current.id, {
    from: preview.from.id, to: preview.to.id, unassignedTasks: unassigned, deletedBlocks: deleted, pausedRules: paused,
    removedMembers: preview.removedMembers, removedGoalLinks: preview.removedGoalLinks, lostAccess: lost.length,
  })
  return preview
}

/** `POST /projects/{id}/move`: the preview with `preview`, else the move (all or nothing, `version`, idempotent). */
export async function moveProject(actor: Actor, id: string, input: { areaId: string, version: number, preview?: boolean }, key?: string) {
  const { requireVisibleProject } = await import('./projects')
  const { unlinkHiddenTasks } = await import('./goals/goals')
  if (input.preview) {
    const { getDb } = await import('../database')
    const db = getDb()
    return previewMove(db, actor, await requireVisibleProject(actor, id, db), input.areaId)
  }
  return onceByKey(actor.userId, key, `POST /projects/${id}/move`, async (tx) => {
    // One move at a time per project: the second waits, then finds a new version.
    await tx.select({ id: projects.id }).from(projects).where(eq(projects.id, id)).for('update')
    const current = await requireVisibleProject(actor, id, tx)
    if (current.version !== input.version) fail(409, 'stale', { current })
    const done = await applyMove(tx, actor, current, input.areaId)
    const [project] = await tx.update(projects).set({ areaId: input.areaId, version: sql`${projects.version} + 1`, updatedAt: new Date() }).where(eq(projects.id, id)).returning()
    await unlinkHiddenTasks(tx, actor, { projectId: id })
    return { ...done, project: project! }
  })
}

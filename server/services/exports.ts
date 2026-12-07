// CSV exports reuse the same scoped list functions as the views, so they can never show more than the screen.
import type { Actor } from './access/actor'
import { listProjects } from './projects'
import { boardSince } from './task-board'
import { listTasks, type TaskFilter } from './tasks'
import { listEntries } from './time'

type Cell = string | number | boolean | Date | null | undefined

function cell(v: Cell) {
  if (v == null) return ''
  let s = v instanceof Date ? v.toISOString() : String(v)
  // Neutralise spreadsheet formulas (CSV injection). A plain negative number (a credit note's amount) is no formula and
  // stays a number.
  if (/^[=+\-@\t\r]/.test(s) && !/^-\d+(\.\d+)?$/.test(s)) s = `'${s}`
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(header: string[], rows: Cell[][]) {
  return `\uFEFF${[header, ...rows].map(r => r.map(c => cell(c)).join(',')).join('\r\n')}\r\n`
}

/** CSV of `rows` by a column map: `[header, key]` pairs, in column order. */
export const csvOf = <K extends string>(columns: readonly (readonly [string, K])[], rows: Record<K, Cell>[]) =>
  toCsv(columns.map(([h]) => h), rows.map(r => columns.map(([, k]) => r[k])))

export async function projectsCsv(actor: Actor) {
  const rows = await listProjects(actor)
  const finance = actor.canViewFinance
  const header = ['id', 'name', 'status', 'area', 'client', 'due_date', 'currency', 'budget_minutes', ...(finance ? ['agreed_amount_net'] : [])]
  return toCsv(header, rows.map(p => [p.id, p.name, p.status, p.areaName, p.clientName, p.dueDate, p.currency, p.budget?.budgetMinutes,
    ...(finance ? [(p.budget as { agreedAmount?: string | null } | null)?.agreedAmount] : [])]))
}

/**
 * The same filters as the task list (`listTasks`), so the file holds what the screen shows: all of it, unpaged.
 * `set: 'board'`: what the board shows instead — open tasks and those done or cancelled in its window (`boardSince`),
 * whatever the status filter says (the board has no status filter: its statuses are the columns).
 */
export async function tasksCsv(actor: Actor, f: Omit<TaskFilter, 'ids' | 'limit' | 'closedSince'> & { set?: 'list' | 'board' } = {}, now = new Date()) {
  const { set, ...filter } = f
  // The board's set as the board reads it: «involved» wins over a person (GET /task-board).
  const rows = await listTasks(actor, set === 'board' ? { ...filter, assigneeId: filter.involved ? undefined : filter.assigneeId, status: undefined, closedSince: boardSince(now), limit: 'all' } : { ...filter, limit: 'all' })
  return toCsv(['id', 'project', 'title', 'status', 'priority', 'assignee', 'due_date', 'estimate_minutes'],
    rows.map(t => [t.id, t.projectName, t.title, t.status, t.priority, t.assigneeName, t.dueDate, t.estimateMinutes]))
}

export async function timeEntriesCsv(actor: Actor, f: { userId?: string, from?: Date, to?: Date, projectId?: string }) {
  const rows = await listEntries(actor, { ...f, limit: 'all' })
  return toCsv(['id', 'project', 'task', 'started_at', 'ended_at', 'duration_seconds', 'source', 'billable', 'note'],
    rows.map(e => [e.id, e.projectName, e.taskTitle, e.startedAt, e.endedAt, e.durationSeconds, e.source, e.billable, e.note]))
}

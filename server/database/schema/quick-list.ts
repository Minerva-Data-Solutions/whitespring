// Quick list (v0.11.0, quick-list-goals 02–03): small things for a day that do not belong to a project. Private to
// their owner, like the personal area: nobody else (admin and company agents included) ever reads them.
import { sql } from 'drizzle-orm'
import { check, date, index, integer, jsonb, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { user } from './auth'
import { stamps, ts } from './columns'
import { goals } from './goals'
import { clientAccounts, projects, tasks } from './work'

export const QUICK_ITEM_STATUSES = ['open', 'done', 'missed'] as const
export const REPEAT_FREQS = ['daily', 'weekdays', 'weekly', 'monthly', 'quarterly', 'yearly'] as const

/** How a series repeats (quick-list-goals 07): six fixed patterns, each «every N». */
export interface RepeatRule {
  freq: typeof REPEAT_FREQS[number]
  /** Every N days, weeks, months, quarters or years (1–12). */
  interval: number
  /** ISO weekdays 1 (Monday)–7 for `weekly`. */
  weekdays?: number[]
  /** Day of the month (1–31, clipped to the month's last day) or `last`, for monthly, quarterly and yearly. */
  monthDay?: number | 'last'
}

/**
 * A repeating item (quick-list-goals 07). Its occurrences are items created when the list is read: one open at a time,
 * and when the next arrives the open one becomes «missed» (kept in the history, never carried to «needs a decision»).
 * Editing applies from the next occurrence; stopping leaves the open one as a plain item.
 */
export const quickSeries = pgTable('quick_series', {
  id: uuid('id').primaryKey().defaultRandom(),
  ownerId: text('owner_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  note: text('note'),
  rule: jsonb('rule').$type<RepeatRule>().notNull(),
  /** Anchor of «every N» and the first possible occurrence. */
  startsOn: date('starts_on', { mode: 'string' }).notNull(),
  /** The last occurrence created. */
  lastOn: date('last_on', { mode: 'string' }),
  clientId: uuid('client_id').references(() => clientAccounts.id, { onDelete: 'set null' }),
  projectId: uuid('project_id').references(() => projects.id, { onDelete: 'set null' }),
  stoppedAt: ts('stopped_at'),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  index('quick_series_owner').on(t.ownerId),
  check('quick_series_title', sql`length(${t.title}) between 1 and 300`),
])

/**
 * One item. `day` is the civil day it belongs to (null = «no day»); an open item of a past day shows on today as
 * carried over, computed when read. `plannedOn` keeps the first day it was planned for. Deleted for real.
 */
export const quickItems = pgTable('quick_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  ownerId: text('owner_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  /** Markdown (rendered without raw HTML or images). */
  note: text('note'),
  day: date('day', { mode: 'string' }),
  plannedOn: date('planned_on', { mode: 'string' }),
  /** Manual order across the owner's list; lists sort open first, then by position. */
  position: integer('position').notNull().default(0),
  status: text('status', { enum: QUICK_ITEM_STATUSES }).notNull().default('open'),
  /** The civil day it was done (installation time zone). */
  doneOn: date('done_on', { mode: 'string' }),
  doneAt: ts('done_at'),
  /** Links only: the item never shows on the client's record or the project. */
  clientId: uuid('client_id').references(() => clientAccounts.id, { onDelete: 'set null' }),
  projectId: uuid('project_id').references(() => projects.id, { onDelete: 'set null' }),
  /** The task it became (quick-list-goals, convert): the item is done and the work goes on in the project. */
  taskId: uuid('task_id').references(() => tasks.id, { onDelete: 'set null' }),
  /** The goal it helps with (quick-list-goals 04); linking it to a company goal shares its title and state there. */
  goalId: uuid('goal_id').references(() => goals.id, { onDelete: 'set null' }),
  /** The series it is an occurrence of, and the day of that occurrence. */
  seriesId: uuid('series_id').references(() => quickSeries.id, { onDelete: 'set null' }),
  occurrenceOn: date('occurrence_on', { mode: 'string' }),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  index('quick_items_owner').on(t.ownerId, t.status, t.day),
  uniqueIndex('quick_items_series_open').on(t.seriesId).where(sql`${t.status} = 'open'`),
  uniqueIndex('quick_items_series_occurrence').on(t.seriesId, t.occurrenceOn),
  check('quick_items_status', sql`${t.status} in ('open', 'done', 'missed')`),
  check('quick_items_done', sql`(${t.status} = 'done') = (${t.doneOn} is not null) and (${t.doneOn} is null) = (${t.doneAt} is null)`),
  check('quick_items_title', sql`length(${t.title}) between 1 and 300`),
])

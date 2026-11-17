// Quick list (v0.11.0, quick-list-goals 02–03): small things for a day that do not belong to a project. Private to
// their owner, like the personal area: nobody else (admin and company agents included) ever reads them.
import { sql } from 'drizzle-orm'
import { check, date, index, integer, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { user } from './auth'
import { stamps, ts } from './columns'
import { clientAccounts, projects } from './work'

export const QUICK_ITEM_STATUSES = ['open', 'done'] as const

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
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  index('quick_items_owner').on(t.ownerId, t.status, t.day),
  check('quick_items_status', sql`${t.status} in ('open', 'done')`),
  check('quick_items_done', sql`(${t.status} = 'done') = (${t.doneOn} is not null) and (${t.doneOn} is null) = (${t.doneAt} is null)`),
  check('quick_items_title', sql`length(${t.title}) between 1 and 300`),
])

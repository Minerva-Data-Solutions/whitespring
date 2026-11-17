// Goals (v0.11.0, quick-list-goals 04–07): weekly or monthly, of the company (the whole internal team sees them) or
// personal (private to their owner, like the personal area). Measured by a counter with a target, by the items and
// tasks linked to them, or as done / not done. Closed by hand; «to close» is derived (open and its period is over).
import { sql } from 'drizzle-orm'
import { type AnyPgColumn, boolean, check, date, index, integer, pgTable, primaryKey, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { user } from './auth'
import { stamps, ts } from './columns'

export const GOAL_SCOPES = ['company', 'personal'] as const
export const GOAL_PERIODS = ['week', 'month'] as const
export const GOAL_MEASURES = ['counter', 'items', 'binary'] as const
export const GOAL_OUTCOMES = ['achieved', 'partial', 'missed', 'dropped'] as const

export const goals = pgTable('goals', {
  id: uuid('id').primaryKey().defaultRandom(),
  scope: text('scope', { enum: GOAL_SCOPES }).notNull(),
  /** The person responsible (company) or the owner (personal); always a person. */
  ownerId: text('owner_id').notNull().references(() => user.id),
  title: text('title').notNull(),
  /** Markdown. */
  description: text('description'),
  period: text('period', { enum: GOAL_PERIODS }).notNull(),
  /** A Monday (week) or the 1st (month). */
  startsOn: date('starts_on', { mode: 'string' }).notNull(),
  measure: text('measure', { enum: GOAL_MEASURES }).notNull(),
  /** The target of a counter, e.g. 3 clients. */
  target: integer('target'),
  count: integer('count').notNull().default(0),
  /** When a done / not done goal was marked done. */
  doneAt: ts('done_at'),
  /** The first time it reached its target (or all its breakdown done, or done): fires once. */
  reachedAt: ts('reached_at'),
  status: text('status', { enum: ['open', 'closed'] }).notNull().default('open'),
  outcome: text('outcome', { enum: GOAL_OUTCOMES }),
  closeNote: text('close_note'),
  closedAt: ts('closed_at'),
  closedBy: text('closed_by').references(() => user.id),
  /** «Carry it to the next period» made this one from that one. */
  carriedFromId: uuid('carried_from_id').references((): AnyPgColumn => goals.id, { onDelete: 'set null' }),
  /** A repeating goal: every period gets a new one with the same root, created when goals are read. */
  repeats: boolean('repeats').notNull().default(false),
  repeatRootId: uuid('repeat_root_id'),
  archivedAt: ts('archived_at'),
  createdBy: text('created_by').notNull().references(() => user.id),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  index('goals_period').on(t.period, t.startsOn),
  index('goals_owner').on(t.ownerId),
  uniqueIndex('goals_repeat_period').on(t.repeatRootId, t.startsOn).where(sql`${t.repeatRootId} is not null`),
  check('goals_scope', sql`${t.scope} in ('company', 'personal')`),
  check('goals_period_check', sql`${t.period} in ('week', 'month')`),
  check('goals_measure', sql`${t.measure} in ('counter', 'items', 'binary')`),
  check('goals_target', sql`(${t.measure} = 'counter') = (${t.target} is not null) and (${t.target} is null or ${t.target} > 0)`),
  check('goals_count', sql`${t.count} >= 0`),
  check('goals_closed', sql`(${t.status} = 'closed') = (${t.outcome} is not null) and (${t.outcome} is null) = (${t.closedAt} is null)`),
  check('goals_outcome', sql`${t.outcome} is null or ${t.outcome} in ('achieved', 'partial', 'missed', 'dropped')`),
  check('goals_title', sql`length(${t.title}) between 1 and 300`),
])

/** A period summary card closed on Today, per person and period (quick-list-goals 08). */
export const summaryDismissals = pgTable('summary_dismissals', {
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  period: text('period', { enum: GOAL_PERIODS }).notNull(),
  startsOn: date('starts_on', { mode: 'string' }).notNull(),
  createdAt: ts('created_at').notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.userId, t.period, t.startsOn] })])

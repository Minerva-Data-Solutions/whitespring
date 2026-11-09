// Planning blocks, time entries, idempotency and calendar feeds.
import { sql } from 'drizzle-orm'
import { boolean, check, index, integer, jsonb, pgTable, primaryKey, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { user } from './auth'
import { stamps, ts } from './columns'
import { tasks } from './work'


export const plannedBlocks = pgTable('planned_blocks', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull().references(() => user.id),
  taskId: uuid('task_id').notNull().references(() => tasks.id, { onDelete: 'cascade' }),
  startsAt: ts('starts_at').notNull(),
  endsAt: ts('ends_at').notNull(),
  displayTz: text('display_tz').notNull(),
  note: text('note'),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, (t) => [
  check('planned_blocks_positive', sql`${t.endsAt} > ${t.startsAt}`),
  index('planned_blocks_user_time_idx').on(t.userId, t.startsAt),
])

// No-overlap per user (EXCLUDE USING gist) lives in the custom migration 0001.
export const timeEntries = pgTable('time_entries', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull().references(() => user.id),
  taskId: uuid('task_id').notNull().references(() => tasks.id),
  startedAt: ts('started_at').notNull(),
  endedAt: ts('ended_at'),
  source: text('source', { enum: ['timer', 'manual'] }).notNull(),
  billable: boolean('billable').notNull().default(true),
  note: text('note'),
  needsReview: boolean('needs_review').notNull().default(false),
  durationSeconds: integer('duration_seconds').generatedAlwaysAs(sql`floor(extract(epoch from (ended_at - started_at)))::integer`),
  ...stamps(),
}, (t) => [
  check('time_entries_positive', sql`${t.endedAt} IS NULL OR ${t.endedAt} > ${t.startedAt}`),
  uniqueIndex('time_entries_one_open_per_user').on(t.userId).where(sql`ended_at IS NULL`),
  index('time_entries_task_idx').on(t.taskId),
])

export const idempotencyKeys = pgTable('idempotency_keys', {
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  key: text('key').notNull(),
  endpoint: text('endpoint').notNull(),
  response: jsonb('response'),
  createdAt: ts('created_at').notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.userId, t.key] })])

export const calendarFeeds = pgTable('calendar_feeds', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(),
  revokedAt: ts('revoked_at'),
  ...stamps(),
}, (t) => [uniqueIndex('calendar_feeds_one_active').on(t.userId).where(sql`revoked_at IS NULL`)])

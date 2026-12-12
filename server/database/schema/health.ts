// Project health (v0.30.0, project-health): the team reading of each project's health, its state changes and the
// acknowledgements of signals. Only state changes are kept (no trend); the team reading never holds economics signals.
import { sql } from 'drizzle-orm'
import { check, date, index, integer, jsonb, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { user } from './auth'
import { ts } from './columns'
import { projects } from './work'

export const HEALTH_LEVELS = ['on_track', 'at_risk', 'off_track', 'not_evaluable'] as const
export type HealthLevel = typeof HEALTH_LEVELS[number]
export const HEALTH_SIGNALS = ['budget_ahead', 'milestone_overdue', 'project_due', 'inactive', 'requests_unanswered', 'tasks_blocked', 'hour_bank_exhausted', 'cost_incomplete', 'hours_budget'] as const
export type HealthSignal = typeof HEALTH_SIGNALS[number]
/** How bad an active signal is: `off_track` only for the serious ones (project-health 03). */
export type SignalLevel = 'at_risk' | 'off_track'

/** What the team reading keeps of each counting signal: its level and its elements (`type:id`), to tell when it worsens. */
export interface StoredSignal { code: HealthSignal, level: SignalLevel, items: string[] }

/** The last team reading of a project. Written with `version` so several replicas record a change once. */
export const projectHealth = pgTable('project_health', {
  projectId: uuid('project_id').primaryKey().references(() => projects.id, { onDelete: 'cascade' }),
  level: text('level', { enum: HEALTH_LEVELS }).notNull(),
  signals: jsonb('signals').$type<StoredSignal[]>().notNull(),
  /** When the level last changed. */
  since: ts('since').notNull(),
  evaluatedAt: ts('evaluated_at').notNull(),
  version: integer('version').notNull().default(1),
}, t => [
  check('project_health_level', sql`${t.level} in ('on_track', 'at_risk', 'off_track', 'not_evaluable')`),
])

/** A change of the team reading's level. `from` null = the first reading of the project. */
export const projectHealthChanges = pgTable('project_health_changes', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  from: text('from', { enum: HEALTH_LEVELS }),
  to: text('to', { enum: HEALTH_LEVELS }).notNull(),
  signals: jsonb('signals').$type<StoredSignal[]>().notNull(),
  at: ts('at').notNull().defaultNow(),
}, t => [
  index('project_health_changes_project').on(t.projectId, t.at),
])

export const ACK_END_REASONS = ['expired', 'worsened', 'withdrawn'] as const

/**
 * A person's acknowledgement of an active signal (project-health 03): it stops counting until `until`, or until it
 * worsens against `level_at` / `items_at`. At most one active per project and signal.
 */
export const projectHealthAcks = pgTable('project_health_acks', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  signal: text('signal', { enum: HEALTH_SIGNALS }).notNull(),
  /** The optional note (visual-redesign 03): only a reader with the finance permission sees it. */
  reason: text('reason'),
  until: date('until', { mode: 'string' }).notNull(),
  levelAt: text('level_at', { enum: ['at_risk', 'off_track'] }).notNull(),
  itemsAt: jsonb('items_at').$type<string[]>().notNull(),
  createdBy: text('created_by').notNull().references(() => user.id),
  createdAt: ts('created_at').notNull().defaultNow(),
  endedAt: ts('ended_at'),
  endedBy: text('ended_by').references(() => user.id),
  endReason: text('end_reason', { enum: ACK_END_REASONS }),
}, t => [
  uniqueIndex('project_health_acks_active').on(t.projectId, t.signal).where(sql`ended_at is null`),
  check('project_health_acks_ended', sql`(${t.endedAt} is null) = (${t.endReason} is null)`),
])

// Operating economics (v0.3.0): internal cost rates by validity period and direct project costs.
import { sql } from 'drizzle-orm'
import { char, check, date, index, integer, numeric, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { user } from './auth'
import { stamps, ts } from './columns'
import { projects } from './work'

// A rate is never overwritten by a new price: a change opens a new period (decision primer-llancament 06).
// `user_id` NULL = the general rate. Periods of the same person (or of the general rate) never overlap: an EXCLUDE
// constraint on daterange lives in migration 0004 (Drizzle cannot express it). `valid_to` is inclusive.
export const costRates = pgTable('cost_rates', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').references(() => user.id),
  hourlyAmount: numeric('hourly_amount', { precision: 12, scale: 2 }).notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  validFrom: date('valid_from', { mode: 'string' }).notNull(),
  validTo: date('valid_to', { mode: 'string' }),
  version: integer('version').notNull().default(1),
  createdBy: text('created_by').notNull().references(() => user.id),
  ...stamps(),
}, t => [
  check('cost_rates_period', sql`${t.validTo} IS NULL OR ${t.validTo} >= ${t.validFrom}`),
  check('cost_rates_positive', sql`${t.hourlyAmount} >= 0`),
  index('cost_rates_user').on(t.userId),
])

/** Costs paid for a project (licences, stock, subcontracting), always in the project currency. */
export const directCosts = pgTable('direct_costs', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id),
  description: text('description').notNull(),
  amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  incurredOn: date('incurred_on', { mode: 'string' }).notNull(),
  createdBy: text('created_by').notNull().references(() => user.id),
  /** Withdrawn by mistake-correction: kept for the audit trail, excluded from every sum. */
  deletedAt: ts('deleted_at'),
  deletedBy: text('deleted_by').references(() => user.id),
  ...stamps(),
}, t => [index('direct_costs_project').on(t.projectId)])

/**
 * Hourly price of an `hourly` project (net, in the project currency), by validity period like cost rates: a change
 * opens a new period and never silently revalues worked sessions. Periods of one project never overlap (EXCLUDE in
 * migration 0013). `valid_to` is inclusive.
 */
export const projectHourlyRates = pgTable('project_hourly_rates', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id),
  hourlyAmount: numeric('hourly_amount', { precision: 12, scale: 2 }).notNull(),
  validFrom: date('valid_from', { mode: 'string' }).notNull(),
  validTo: date('valid_to', { mode: 'string' }),
  version: integer('version').notNull().default(1),
  createdBy: text('created_by').notNull().references(() => user.id),
  ...stamps(),
}, t => [
  check('project_hourly_rates_period', sql`${t.validTo} IS NULL OR ${t.validTo} >= ${t.validFrom}`),
  check('project_hourly_rates_positive', sql`${t.hourlyAmount} >= 0`),
  index('project_hourly_rates_project').on(t.projectId),
])

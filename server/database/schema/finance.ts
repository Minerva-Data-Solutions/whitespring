// Operating economics (v0.3.0): internal cost rates by validity period and direct project costs.
import { sql } from 'drizzle-orm'
import { bigint, boolean, char, check, date, index, integer, jsonb, numeric, pgTable, text, unique, uniqueIndex, uuid, type AnyPgColumn } from 'drizzle-orm/pg-core'
import { expenses, invoices } from './accounting'
import { user } from './auth'
import { stamps, ts } from './columns'
import { legalEntities } from './core'
import { clientAccounts, projects } from './work'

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
  /** Passed on to the client at cost (month-close 02): it enters the month close of its `incurred_on` month. */
  rebillable: boolean('rebillable').notNull().default(false),
  createdBy: text('created_by').notNull().references(() => user.id),
  /** Withdrawn by mistake-correction: kept for the audit trail, excluded from every sum. */
  deletedAt: ts('deleted_at'),
  deletedBy: text('deleted_by').references(() => user.id),
  /**
   * The expense this cost comes from (accounting-expenses OR-5): the expenses service creates, changes and retires it;
   * the project side cannot edit or withdraw it (409 managed_by_expense). At most one live row per expense.
   */
  expenseId: uuid('expense_id').references((): AnyPgColumn => expenses.id),
  ...stamps(),
}, t => [
  index('direct_costs_project').on(t.projectId),
  uniqueIndex('direct_costs_expense').on(t.expenseId).where(sql`expense_id is not null and deleted_at is null`),
])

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
  /** Where the first price came from when the project was created without one (visual-redesign OR-1); null = set by hand. */
  inheritedFrom: text('inherited_from', { enum: ['company', 'client'] }),
  version: integer('version').notNull().default(1),
  createdBy: text('created_by').notNull().references(() => user.id),
  ...stamps(),
}, t => [
  check('project_hourly_rates_period', sql`${t.validTo} IS NULL OR ${t.validTo} >= ${t.validFrom}`),
  check('project_hourly_rates_positive', sql`${t.hourlyAmount} >= 0`),
  index('project_hourly_rates_project').on(t.projectId),
])

/**
 * The hourly price new projects inherit (visual-redesign OR-1): the company's (`client_id` null) and, optionally, one per
 * client, each with its history. The price of a scope on a date is the row with the greatest `valid_from` ≤ that date;
 * a change opens a row from today (the same day, it replaces it). A client row with `hourly_amount` null = back to the
 * company's. Never applied to an existing project: a project keeps its own `project_hourly_rates`.
 */
export const hourlyPrices = pgTable('hourly_prices', {
  id: uuid('id').primaryKey().defaultRandom(),
  clientId: uuid('client_id').references(() => clientAccounts.id),
  hourlyAmount: numeric('hourly_amount', { precision: 12, scale: 2 }),
  currency: char('currency', { length: 3 }).notNull(),
  validFrom: date('valid_from', { mode: 'string' }).notNull(),
  /** Bumped when the same day's price is replaced; a scope's version is the sum over its rows (optimistic edits). */
  version: integer('version').notNull().default(1),
  createdBy: text('created_by').notNull().references(() => user.id),
  ...stamps(),
}, t => [
  unique('hourly_prices_scope_day').on(t.clientId, t.validFrom).nullsNotDistinct(),
  check('hourly_prices_positive', sql`${t.hourlyAmount} is null or ${t.hourlyAmount} >= 0`),
  check('hourly_prices_company_amount', sql`${t.clientId} is not null or ${t.hourlyAmount} is not null`),
])

// ---- month close (v0.17.0, month-close 02–04) ------------------------------------------------------------------------

export const MONTH_CLOSE_STATUSES = ['closed', 'sent'] as const
export const MONTH_CLOSE_LINE_KINDS = ['hours', 'fixed', 'cost', 'hour_bank'] as const

/**
 * A closed month for one client × issuing company × currency: what should be invoiced, frozen. Drafts are computed on
 * read and have no row; reopening deletes the row (the audit keeps the totals). Whitespring never numbers an invoice:
 * `external_ref` is free text copied from the accounting software.
 */
export const monthCloses = pgTable('month_closes', {
  id: uuid('id').primaryKey().defaultRandom(),
  month: char('month', { length: 7 }).notNull(),
  clientId: uuid('client_id').notNull().references(() => clientAccounts.id),
  legalEntityId: uuid('legal_entity_id').references(() => legalEntities.id),
  currency: char('currency', { length: 3 }).notNull(),
  /**
   * The instants the month covered when it was closed and the time zone it was read in: changing the installation's
   * time zone afterwards never moves a session into or out of a closed month.
   */
  startsAt: ts('starts_at').notNull(),
  endsAt: ts('ends_at').notNull(),
  timezone: text('timezone').notNull(),
  status: text('status', { enum: MONTH_CLOSE_STATUSES }).notNull().default('closed'),
  total: numeric('total', { precision: 14, scale: 2 }).notNull(),
  closedAt: ts('closed_at').notNull().defaultNow(),
  closedBy: text('closed_by').notNull().references(() => user.id),
  sentAt: ts('sent_at'),
  sentBy: text('sent_by').references(() => user.id),
  externalRef: text('external_ref'),
  externalDate: date('external_date', { mode: 'string' }),
  /**
   * The invoice made from it (v0.26.0, accounting-invoicing OR-9): the latest one, draft, issued or cancelled. Deleting
   * the draft clears it; issuing it marks the close «sent» with its number.
   */
  invoiceId: uuid('invoice_id').references((): AnyPgColumn => invoices.id, { onDelete: 'set null' }),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  unique('month_closes_group').on(t.month, t.clientId, t.legalEntityId, t.currency).nullsNotDistinct(),
  check('month_closes_month', sql`${t.month} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
])

/** The frozen lines of a close: one per concept and project (hours at one price, the month's fixed amount, a cost). */
export const monthCloseLines = pgTable('month_close_lines', {
  id: uuid('id').primaryKey().defaultRandom(),
  closeId: uuid('close_id').notNull().references(() => monthCloses.id, { onDelete: 'cascade' }),
  projectId: uuid('project_id').notNull().references(() => projects.id),
  kind: text('kind', { enum: MONTH_CLOSE_LINE_KINDS }).notNull(),
  description: text('description').notNull(),
  /** Hours lines: seconds after rounding, and the hourly price. */
  billedSeconds: bigint('billed_seconds', { mode: 'number' }),
  sessions: integer('sessions'),
  unitAmount: numeric('unit_amount', { precision: 12, scale: 2 }),
  amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
  /** The hourly price period (hours) or the direct cost (cost) the line comes from. */
  sourceId: uuid('source_id'),
  /** Hour-bank lines (v0.18.0): the month's balance in seconds — included, carried, used, expired, over. */
  bank: jsonb('bank').$type<{ includedSeconds: number, carriedSeconds: number, usedSeconds: number, expiredSeconds: number, overSeconds: number }>(),
  position: integer('position').notNull().default(0),
}, t => [index('month_close_lines_close').on(t.closeId), index('month_close_lines_project').on(t.projectId)])

/** What a fixed-price project invoices in a month, set by a person with a reason while the month is a draft. */
export const monthCloseFixedAmounts = pgTable('month_close_fixed_amounts', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id),
  month: char('month', { length: 7 }).notNull(),
  amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
  reason: text('reason').notNull(),
  updatedBy: text('updated_by').notNull().references(() => user.id),
  ...stamps(),
}, t => [
  unique('month_close_fixed_amounts_project_month').on(t.projectId, t.month),
  check('month_close_fixed_amounts_positive', sql`${t.amount} >= 0`),
])

// ---- hour bank (v0.18.0, hour-bank 02) --------------------------------------------------------------------------

/**
 * The terms of a project's hour bank from a month on: hours included each month and the monthly fee. The terms of a
 * month M are the row with the greatest `valid_from` ≤ M; a change opens a row from a month and never touches the
 * earlier ones. The bank starts at the earliest row and ends at `projects.hour_bank_end_month`.
 */
export const hourBankTerms = pgTable('hour_bank_terms', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id),
  validFrom: char('valid_from', { length: 7 }).notNull(),
  includedMinutes: integer('included_minutes').notNull(),
  monthlyFee: numeric('monthly_fee', { precision: 14, scale: 2 }).notNull(),
  reason: text('reason').notNull(),
  createdBy: text('created_by').notNull().references(() => user.id),
  ...stamps(),
}, t => [
  unique('hour_bank_terms_project_month').on(t.projectId, t.validFrom),
  check('hour_bank_terms_month', sql`${t.validFrom} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
  check('hour_bank_terms_values', sql`${t.includedMinutes} >= 0 and ${t.monthlyFee} >= 0`),
])

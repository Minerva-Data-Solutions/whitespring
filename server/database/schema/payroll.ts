// Payroll and partner distributions (v0.41.0, payroll-dividends): people the company pays as an employer or as a
// company, per issuing company. Neither is an expense: no tax line, supplier, register number or purchase ledger.
// Amounts are in the company's currency; the totals the server computes are checked here too.
import { sql } from 'drizzle-orm'
import { boolean, check, date, index, integer, numeric, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { stamps } from './columns'
import { user } from './auth'
import { legalEntities } from './core'
import { bankAccounts } from './accounting'

/**
 * Employees of a company (decision 2): who a payroll is for. Personal identifiers (NIA, identity document, CASS number,
 * IBAN) are only read with the accounting flag and never audited. `user_id` links an internal person, nothing more.
 * Archived with `active = false`, never deleted: payrolls keep their employee.
 */
export const employees = pgTable('employees', {
  id: uuid('id').primaryKey().defaultRandom(),
  legalEntityId: uuid('legal_entity_id').notNull().references(() => legalEntities.id),
  name: text('name').notNull(),
  nia: text('nia'),
  idDocument: text('id_document'),
  cassNumber: text('cass_number'),
  iban: text('iban'),
  email: text('email'),
  startedOn: date('started_on', { mode: 'string' }),
  endedOn: date('ended_on', { mode: 'string' }),
  userId: text('user_id').references(() => user.id),
  notes: text('notes'),
  active: boolean('active').notNull().default(true),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  index('employees_entity').on(t.legalEntityId, t.name),
  check('employees_dates', sql`${t.endedOn} is null or ${t.startedOn} is null or ${t.endedOn} >= ${t.startedOn}`),
])

/**
 * Partners of a company (decision 15): who a distribution is for. `share_percent` is optional; the service keeps the
 * active partners of a company at 100 % or less. Archived, never deleted.
 */
export const partners = pgTable('partners', {
  id: uuid('id').primaryKey().defaultRandom(),
  legalEntityId: uuid('legal_entity_id').notNull().references(() => legalEntities.id),
  name: text('name').notNull(),
  taxId: text('tax_id'),
  sharePercent: numeric('share_percent', { precision: 7, scale: 4 }),
  email: text('email'),
  userId: text('user_id').references(() => user.id),
  notes: text('notes'),
  active: boolean('active').notNull().default(true),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  index('partners_entity').on(t.legalEntityId, t.name),
  check('partners_share', sql`${t.sharePercent} is null or (${t.sharePercent} > 0 and ${t.sharePercent} <= 100)`),
])

export const PAYROLL_KINDS = ['ordinary', 'extra', 'settlement'] as const
export type PayrollKind = typeof PAYROLL_KINDS[number]

/**
 * Payrolls (decisions 5–10): one month of one employee. net = gross − worker CASS − IRPF − other deductions; the cost
 * for the company is gross + employer CASS. Paid ⇔ `paid_on` and `bank_account_id`: the net leaves that account on that
 * day. One ordinary payroll per employee and month.
 */
export const payrolls = pgTable('payrolls', {
  id: uuid('id').primaryKey().defaultRandom(),
  legalEntityId: uuid('legal_entity_id').notNull().references(() => legalEntities.id),
  employeeId: uuid('employee_id').notNull().references(() => employees.id),
  /** The month it accrues in: its first day. */
  period: date('period', { mode: 'string' }).notNull(),
  kind: text('kind', { enum: PAYROLL_KINDS }).notNull().default('ordinary'),
  gross: numeric('gross', { precision: 16, scale: 2 }).notNull(),
  cassBase: numeric('cass_base', { precision: 16, scale: 2 }).notNull(),
  workerCassPercent: numeric('worker_cass_percent', { precision: 6, scale: 3 }).notNull(),
  workerCass: numeric('worker_cass', { precision: 16, scale: 2 }).notNull(),
  employerCassPercent: numeric('employer_cass_percent', { precision: 6, scale: 3 }).notNull(),
  employerCass: numeric('employer_cass', { precision: 16, scale: 2 }).notNull(),
  irpfWithholding: numeric('irpf_withholding', { precision: 16, scale: 2 }).notNull().default('0'),
  otherDeductions: numeric('other_deductions', { precision: 16, scale: 2 }).notNull().default('0'),
  otherDeductionsConcept: text('other_deductions_concept'),
  net: numeric('net', { precision: 16, scale: 2 }).notNull(),
  paidOn: date('paid_on', { mode: 'string' }),
  bankAccountId: uuid('bank_account_id').references(() => bankAccounts.id),
  notes: text('notes'),
  createdBy: text('created_by').notNull().references(() => user.id),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  index('payrolls_entity').on(t.legalEntityId, t.period),
  index('payrolls_employee').on(t.employeeId, t.period),
  index('payrolls_account').on(t.bankAccountId, t.paidOn),
  uniqueIndex('payrolls_one_ordinary').on(t.employeeId, t.period).where(sql`kind = 'ordinary'`),
  check('payrolls_kind', sql`${t.kind} in ('ordinary', 'extra', 'settlement')`),
  check('payrolls_period', sql`extract(day from ${t.period}) = 1`),
  check('payrolls_amounts', sql`${t.gross} >= 0 and ${t.cassBase} >= 0 and ${t.workerCass} >= 0 and ${t.employerCass} >= 0 and ${t.irpfWithholding} >= 0 and ${t.otherDeductions} >= 0 and ${t.net} >= 0`),
  check('payrolls_percents', sql`${t.workerCassPercent} between 0 and 100 and ${t.employerCassPercent} between 0 and 100`),
  check('payrolls_net', sql`${t.net} = ${t.gross} - ${t.workerCass} - ${t.irpfWithholding} - ${t.otherDeductions}`),
  check('payrolls_paid', sql`(${t.paidOn} is null) = (${t.bankAccountId} is null)`),
])

export const DISTRIBUTION_KINDS = ['dividend', 'interim_dividend', 'other'] as const
export type DistributionKind = typeof DISTRIBUTION_KINDS[number]

/**
 * Distributions to partners (decisions 11–12): a dividend, an interim dividend or another distribution, always paid:
 * the net leaves `bank_account_id` (a bank, cash or a card) on `paid_on`. Never an expense nor part of the result.
 */
export const distributions = pgTable('distributions', {
  id: uuid('id').primaryKey().defaultRandom(),
  legalEntityId: uuid('legal_entity_id').notNull().references(() => legalEntities.id),
  partnerId: uuid('partner_id').notNull().references(() => partners.id),
  kind: text('kind', { enum: DISTRIBUTION_KINDS }).notNull().default('dividend'),
  /** The financial year whose profit it distributes; null = not said. */
  fiscalYear: integer('fiscal_year'),
  paidOn: date('paid_on', { mode: 'string' }).notNull(),
  gross: numeric('gross', { precision: 16, scale: 2 }).notNull(),
  withholding: numeric('withholding', { precision: 16, scale: 2 }).notNull().default('0'),
  net: numeric('net', { precision: 16, scale: 2 }).notNull(),
  bankAccountId: uuid('bank_account_id').notNull().references(() => bankAccounts.id),
  notes: text('notes'),
  createdBy: text('created_by').notNull().references(() => user.id),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  index('distributions_entity').on(t.legalEntityId, t.paidOn),
  index('distributions_partner').on(t.partnerId, t.paidOn),
  index('distributions_account').on(t.bankAccountId, t.paidOn),
  check('distributions_kind', sql`${t.kind} in ('dividend', 'interim_dividend', 'other')`),
  check('distributions_amounts', sql`${t.gross} > 0 and ${t.withholding} >= 0 and ${t.net} >= 0 and ${t.net} = ${t.gross} - ${t.withholding}`),
  check('distributions_fiscal_year', sql`${t.fiscalYear} is null or ${t.fiscalYear} between 1900 and 2999`),
])

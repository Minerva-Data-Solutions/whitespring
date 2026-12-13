// Sales schedules retain a permanent period identity even if a generated draft is deleted.
import { sql } from 'drizzle-orm'
import { boolean, char, check, date, index, integer, jsonb, numeric, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { invoices, taxExemptions, taxRates } from './accounting'
import { user } from './auth'
import { stamps } from './columns'
import { legalEntities } from './core'
import { clientAccounts } from './work'

export const recurringInvoices = pgTable('recurring_invoices', {
  id: uuid('id').primaryKey().defaultRandom(),
  clientId: uuid('client_id').notNull().references(() => clientAccounts.id),
  legalEntityId: uuid('legal_entity_id').notNull().references(() => legalEntities.id),
  description: text('description').notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  amount: numeric('amount', { precision: 16, scale: 2 }).notNull(),
  taxRateId: uuid('tax_rate_id').references(() => taxRates.id),
  taxExemptionId: uuid('tax_exemption_id').references(() => taxExemptions.id),
  startOn: date('start_on').notNull(),
  endOn: date('end_on'),
  count: integer('period_count'),
  unit: text('unit', { enum: ['week', 'month'] }).notNull(),
  every: integer('every').notNull(),
  alignment: text('alignment', { enum: ['anniversary', 'calendar'] }).notNull(),
  timing: text('timing', { enum: ['advance', 'arrears'] }).notNull(),
  periodIndex: integer('period_index').notNull().default(0),
  nextOn: date('next_on'),
  status: text('status', { enum: ['active', 'paused', 'completed', 'cancelled'] }).notNull().default('active'),
  mode: text('mode', { enum: ['draft', 'issue', 'send'] }).notNull().default('draft'),
  authorizedBy: text('authorized_by').references(() => user.id),
  authorizedEmail: text('authorized_email'),
  authorizedTaxPercent: numeric('authorized_tax_percent', { precision: 6, scale: 3 }),
  extra: jsonb('extra').$type<{ description: string, amount: string }>(),
  error: text('error'),
  createdBy: text('created_by').notNull().references(() => user.id),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  index('recurring_invoices_due').on(t.status, t.nextOn),
  index('recurring_invoices_client').on(t.clientId),
  index('recurring_invoices_company').on(t.legalEntityId),
  check('recurring_invoice_term', sql`${t.every} between 1 and 24 and ${t.periodIndex} >= 0 and (${t.count} is null or ${t.count} > 0) and (${t.endOn} is null or (${t.count} is null and ${t.endOn} >= ${t.startOn}))`),
  check('recurring_invoice_price', sql`${t.amount} > 0 and (${t.taxRateId} is null or ${t.taxExemptionId} is null)`),
  check('recurring_invoice_authority', sql`${t.mode} in ('draft','issue','send') and (${t.mode} = 'draft' or ${t.authorizedBy} is not null) and (${t.mode} = 'send') = (${t.authorizedEmail} is not null)`),
])

export const recurringInvoicePeriods = pgTable('recurring_invoice_periods', {
  id: uuid('id').primaryKey().defaultRandom(),
  recurringInvoiceId: uuid('recurring_invoice_id').notNull().references(() => recurringInvoices.id),
  periodIndex: integer('period_index').notNull(),
  startOn: date('start_on').notNull(),
  endOn: date('end_on').notNull(),
  issueOn: date('issue_on').notNull(),
  amount: numeric('amount', { precision: 16, scale: 2 }).notNull(),
  invoiceId: uuid('invoice_id').references(() => invoices.id, { onDelete: 'set null' }),
  skipped: boolean('skipped').notNull().default(false),
  ...stamps(),
}, t => [
  uniqueIndex('recurring_invoice_period_once').on(t.recurringInvoiceId, t.periodIndex),
  uniqueIndex('recurring_invoice_document_once').on(t.invoiceId),
  check('recurring_invoice_period_dates', sql`${t.endOn} >= ${t.startOn} and ${t.periodIndex} >= 0`),
])

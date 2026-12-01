// Accounting (v0.24.0, accounting-invoicing): a management record of quotes and invoices per issuing company.
import { sql } from 'drizzle-orm'
import { boolean, char, check, date, index, integer, numeric, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { stamps } from './columns'
import { legalEntities } from './core'

/**
 * Bank accounts of an issuing company (OR-1): the one printed on a document and, from phase 3, the treasury accounts.
 * Archived with `active = false`, never deleted. At most one active default per company.
 */
export const bankAccounts = pgTable('bank_accounts', {
  id: uuid('id').primaryKey().defaultRandom(),
  legalEntityId: uuid('legal_entity_id').notNull().references(() => legalEntities.id),
  name: text('name').notNull(),
  holder: text('holder'),
  bankName: text('bank_name'),
  /** Normalised: upper case, no spaces. */
  iban: text('iban').notNull(),
  bic: text('bic'),
  currency: char('currency', { length: 3 }).notNull(),
  isDefault: boolean('is_default').notNull().default(false),
  active: boolean('active').notNull().default(true),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  index('bank_accounts_entity').on(t.legalEntityId),
  uniqueIndex('bank_accounts_one_default').on(t.legalEntityId).where(sql`is_default and active`),
  check('bank_accounts_default_active', sql`not ${t.isDefault} or ${t.active}`),
])

/**
 * Tax rates of an issuing company (OR-2, accounting 07): nothing is seeded, every rate is the installation's own
 * configuration. `percent` is exact (numeric(6,3)); 0 is a real rate (taxed at 0 %), different from «no tax», which is a
 * line with an exemption reason. A validity period (open ends = unbounded) says when the rate may be used. Archived with
 * `active = false`, never deleted (issued lines keep a copy of the percent).
 */
export const taxRates = pgTable('tax_rates', {
  id: uuid('id').primaryKey().defaultRandom(),
  legalEntityId: uuid('legal_entity_id').notNull().references(() => legalEntities.id),
  name: text('name').notNull(),
  percent: numeric('percent', { precision: 6, scale: 3 }).notNull(),
  validFrom: date('valid_from', { mode: 'string' }),
  validTo: date('valid_to', { mode: 'string' }),
  active: boolean('active').notNull().default(true),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  index('tax_rates_entity').on(t.legalEntityId),
  check('tax_rates_percent', sql`${t.percent} >= 0 and ${t.percent} <= 100`),
  check('tax_rates_period', sql`${t.validTo} is null or ${t.validFrom} is null or ${t.validTo} >= ${t.validFrom}`),
])

/**
 * Reasons for «no tax» (OR-2, accounting 07): a code, a label for the team and the legal text printed on the document.
 * Per issuing company, nothing seeded. The code is unique within the company.
 */
export const taxExemptions = pgTable('tax_exemptions', {
  id: uuid('id').primaryKey().defaultRandom(),
  legalEntityId: uuid('legal_entity_id').notNull().references(() => legalEntities.id),
  code: text('code').notNull(),
  label: text('label').notNull(),
  legalText: text('legal_text').notNull(),
  active: boolean('active').notNull().default(true),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  uniqueIndex('tax_exemptions_code').on(t.legalEntityId, t.code),
])

export const SERIES_KINDS = ['invoice', 'credit_note', 'quote'] as const
export type SeriesKind = typeof SERIES_KINDS[number]

/**
 * Numbering series (OR-2, accounting 07): one per issuing company and document kind, created with the company. The
 * pattern takes `{YYYY}`, `{YY}` and `{N:k}`; issuing (OR-4) locks the row, formats `next_number` and moves it on.
 * `issued_count` says whether the series has issued anything: until then `next_number` moves freely; afterwards only
 * upwards, by an admin, with a reason. `last_year` is the year of the last number issued (for `reset_yearly`).
 */
export const numberSeries = pgTable('number_series', {
  id: uuid('id').primaryKey().defaultRandom(),
  legalEntityId: uuid('legal_entity_id').notNull().references(() => legalEntities.id),
  kind: text('kind', { enum: SERIES_KINDS }).notNull(),
  pattern: text('pattern').notNull(),
  nextNumber: integer('next_number').notNull().default(1),
  resetYearly: boolean('reset_yearly').notNull().default(false),
  lastYear: integer('last_year'),
  issuedCount: integer('issued_count').notNull().default(0),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  uniqueIndex('number_series_entity_kind').on(t.legalEntityId, t.kind),
  check('number_series_next_number', sql`${t.nextNumber} >= 1`),
  check('number_series_kind', sql`${t.kind} in ('invoice', 'credit_note', 'quote')`),
])

export const DOCUMENT_UNITS = ['hour', 'day', 'month', 'unit'] as const
export type DocumentUnit = typeof DOCUMENT_UNITS[number]

/**
 * Catalogue (OR-2): reusable items for quote and invoice lines. Shared by the whole installation (not per company).
 * `unit_price` null = no known price (never 0 by default). Archived with `active = false`.
 */
export const catalogItems = pgTable('catalog_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  description: text('description'),
  unit: text('unit', { enum: DOCUMENT_UNITS }).notNull(),
  unitPrice: numeric('unit_price', { precision: 12, scale: 2 }),
  currency: char('currency', { length: 3 }).notNull(),
  active: boolean('active').notNull().default(true),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  check('catalog_items_unit', sql`${t.unit} in ('hour', 'day', 'month', 'unit')`),
  check('catalog_items_price', sql`${t.unitPrice} is null or ${t.unitPrice} >= 0`),
])

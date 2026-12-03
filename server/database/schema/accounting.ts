// Accounting (v0.26.0, accounting-invoicing): a management record of quotes and invoices per issuing company.
import { sql } from 'drizzle-orm'
import { boolean, char, check, date, index, integer, jsonb, numeric, pgTable, text, uniqueIndex, uuid, type AnyPgColumn } from 'drizzle-orm/pg-core'
import { stamps, ts } from './columns'
import { user } from './auth'
import { legalEntities } from './core'
import { directCosts, monthCloses } from './finance'
import { files } from './portal'
import { plannedProjects } from './pipeline'
import { clientAccounts, projects } from './work'

/** Kinds of treasury account (v0.29.0, accounting-treasury preg. 9): a bank (with IBAN), cash or a card. */
export const TREASURY_ACCOUNT_KINDS = ['bank', 'cash', 'card'] as const
export type TreasuryAccountKind = typeof TREASURY_ACCOUNT_KINDS[number]

/**
 * Treasury accounts of an issuing company (OR-1; kinds and opening balance in v0.29.0): a bank account is the one
 * printed on a document (it needs an IBAN); cash and cards only hold money. Archived with `active = false`, never
 * deleted. At most one active default per company, and only a bank. The balance is `opening_balance` at
 * `opening_date` plus the movements from that day (accounting-treasury).
 */
export const bankAccounts = pgTable('bank_accounts', {
  id: uuid('id').primaryKey().defaultRandom(),
  legalEntityId: uuid('legal_entity_id').notNull().references(() => legalEntities.id),
  name: text('name').notNull(),
  holder: text('holder'),
  bankName: text('bank_name'),
  kind: text('kind', { enum: TREASURY_ACCOUNT_KINDS }).notNull().default('bank'),
  /** Normalised: upper case, no spaces. Required for a bank, optional for cash and cards. */
  iban: text('iban'),
  bic: text('bic'),
  currency: char('currency', { length: 3 }).notNull(),
  /** Signed: a card may start in debt. */
  openingBalance: numeric('opening_balance', { precision: 16, scale: 2 }).notNull().default('0'),
  /** Movements before this day do not count. The service always sets it (default today in the instance time zone). */
  openingDate: date('opening_date', { mode: 'string' }).notNull().default(sql`current_date`),
  isDefault: boolean('is_default').notNull().default(false),
  active: boolean('active').notNull().default(true),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  index('bank_accounts_entity').on(t.legalEntityId),
  uniqueIndex('bank_accounts_one_default').on(t.legalEntityId).where(sql`is_default and active`),
  check('bank_accounts_default_active', sql`not ${t.isDefault} or ${t.active}`),
  check('bank_accounts_kind', sql`${t.kind} in ('bank', 'cash', 'card')`),
  check('bank_accounts_iban', sql`${t.kind} <> 'bank' or ${t.iban} is not null`),
  check('bank_accounts_default_bank', sql`not ${t.isDefault} or ${t.kind} = 'bank'`),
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

/** `expense` (v0.27.0, accounting-expenses): the register number of recorded expenses (book of received invoices). */
export const SERIES_KINDS = ['invoice', 'credit_note', 'quote', 'expense', 'asset'] as const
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
  check('number_series_kind', sql`${t.kind} in ('invoice', 'credit_note', 'quote', 'expense', 'asset')`),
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

export const INVOICE_KINDS = ['invoice', 'credit_note'] as const
export const INVOICE_STATUSES = ['draft', 'issued', 'cancelled'] as const
export type InvoiceStatus = typeof INVOICE_STATUSES[number]
export const DISCOUNT_KINDS = ['percent', 'amount'] as const
export const SECOND_LOCALES = ['es', 'en'] as const
export const SENT_VIA = ['email', 'manual'] as const

/** Who an issued document was from or to, frozen when it was issued (OR-4): later edits of the company or client never change it. */
export interface PartySnapshot {
  name: string
  legalName: string | null
  taxId: string | null
  addressLine1: string | null
  addressLine2: string | null
  postalCode: string | null
  city: string | null
  region: string | null
  country: string | null
  /** Client only. */
  isBusiness?: boolean
  /** Issuer only: registry line printed on the document. */
  registryText?: string | null
}

/**
 * Invoices (OR-3, accounting 09). A draft has no number and can be edited and deleted; issuing (OR-4) numbers it from
 * its series and freezes it, with a copy of issuer and client. A credit note (`kind = 'credit_note'`) rectifies an
 * issued invoice, with a reason and signed amounts; once the credit notes add up to the invoice's total it is
 * `cancelled`. Totals are computed by the server
 * (`services/accounting/totals.ts`) on every save and stored here for lists; `tax_total` and `total` are null while a
 * line has neither a tax rate nor a «no tax» reason (unknown, never 0). The global discount is a percentage
 * (`discount_value` 0–100, 3 decimals) or an amount (2 decimals), applied before taxes.
 */
export const invoices = pgTable('invoices', {
  id: uuid('id').primaryKey().defaultRandom(),
  legalEntityId: uuid('legal_entity_id').notNull().references(() => legalEntities.id),
  clientId: uuid('client_id').notNull().references(() => clientAccounts.id),
  kind: text('kind', { enum: INVOICE_KINDS }).notNull().default('invoice'),
  status: text('status', { enum: INVOICE_STATUSES }).notNull().default('draft'),
  currency: char('currency', { length: 3 }).notNull(),
  issueDate: date('issue_date', { mode: 'string' }),
  operationDate: date('operation_date', { mode: 'string' }),
  dueDate: date('due_date', { mode: 'string' }),
  discountKind: text('discount_kind', { enum: DISCOUNT_KINDS }),
  discountValue: numeric('discount_value', { precision: 14, scale: 3 }),
  notes: text('notes'),
  secondLocale: text('second_locale', { enum: SECOND_LOCALES }),
  bankAccountId: uuid('bank_account_id').references(() => bankAccounts.id),
  subtotal: numeric('subtotal', { precision: 16, scale: 2 }).notNull().default('0'),
  discountAmount: numeric('discount_amount', { precision: 16, scale: 2 }).notNull().default('0'),
  netTotal: numeric('net_total', { precision: 16, scale: 2 }).notNull().default('0'),
  taxTotal: numeric('tax_total', { precision: 16, scale: 2 }).default('0'),
  total: numeric('total', { precision: 16, scale: 2 }).default('0'),
  // Issuing (OR-4): the number of its series, who and when, and the frozen parties.
  number: text('number'),
  issuedAt: ts('issued_at'),
  issuedBy: text('issued_by').references(() => user.id),
  issuerSnapshot: jsonb('issuer_snapshot').$type<PartySnapshot>(),
  clientSnapshot: jsonb('client_snapshot').$type<PartySnapshot>(),
  // Credit notes (OR-4): the invoice it rectifies and why.
  rectifiesInvoiceId: uuid('rectifies_invoice_id').references((): AnyPgColumn => invoices.id),
  rectifyReason: text('rectify_reason'),
  /** The PDF generated when it was issued (OR-5, `files.owner_type = 'invoice_pdf'`): the legal copy, downloaded as is. */
  pdfFileId: uuid('pdf_file_id').references((): AnyPgColumn => files.id),
  /** Last time it was sent (OR-7): by email through the outbox, or marked as sent by hand. Each sending is audited. */
  sentAt: ts('sent_at'),
  sentTo: text('sent_to').array(),
  sentVia: text('sent_via', { enum: SENT_VIA }),
  /** Made from a quote (OR-8): all of it, one milestone of its billing plan, or what was left. */
  quoteId: uuid('quote_id').references((): AnyPgColumn => quotes.id),
  quoteMilestoneId: uuid('quote_milestone_id').references((): AnyPgColumn => quoteMilestones.id, { onDelete: 'set null' }),
  /** Made from a closed month (OR-9): one line per frozen line. Reopening the close removes a draft; the link of a
   *  cancelled invoice goes when the close is reopened. */
  monthCloseId: uuid('month_close_id').references((): AnyPgColumn => monthCloses.id, { onDelete: 'set null' }),
  createdBy: text('created_by').notNull().references(() => user.id),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  index('invoices_entity').on(t.legalEntityId),
  index('invoices_quote').on(t.quoteId),
  index('invoices_quote_milestone').on(t.quoteMilestoneId),
  index('invoices_month_close').on(t.monthCloseId),
  uniqueIndex('invoices_number').on(t.legalEntityId, t.kind, t.number).where(sql`number is not null`),
  index('invoices_rectifies').on(t.rectifiesInvoiceId),
  index('invoices_client').on(t.clientId),
  index('invoices_created').on(t.createdAt, t.id),
  check('invoices_kind', sql`${t.kind} in ('invoice', 'credit_note')`),
  check('invoices_status', sql`${t.status} in ('draft', 'issued', 'cancelled')`),
  check('invoices_discount', sql`(${t.discountKind} is null) = (${t.discountValue} is null) and (${t.discountKind} is null or ${t.discountKind} in ('percent', 'amount'))`),
  check('invoices_discount_value', sql`${t.discountValue} is null or (${t.discountValue} >= 0 and (${t.discountKind} <> 'percent' or ${t.discountValue} <= 100))`),
  check('invoices_second_locale', sql`${t.secondLocale} is null or ${t.secondLocale} in ('es', 'en')`),
  check('invoices_total_complete', sql`(${t.taxTotal} is null) = (${t.total} is null)`),
  check('invoices_number_issued', sql`(${t.number} is null) = (${t.status} = 'draft')`),
  check('invoices_issued_frozen', sql`${t.status} = 'draft' or (${t.issueDate} is not null and ${t.issuedAt} is not null and ${t.issuedBy} is not null and ${t.issuerSnapshot} is not null and ${t.clientSnapshot} is not null and ${t.total} is not null)`),
  check('invoices_credit_note', sql`(${t.kind} = 'credit_note') = (${t.rectifiesInvoiceId} is not null) and (${t.kind} <> 'credit_note' or ${t.rectifyReason} is not null)`),
  check('invoices_cancelled_invoice', sql`${t.status} <> 'cancelled' or ${t.kind} = 'invoice'`),
  check('invoices_pdf_issued', sql`${t.pdfFileId} is null or ${t.status} <> 'draft'`),
  check('invoices_sent', sql`(${t.sentAt} is null) = (${t.sentVia} is null) and (${t.sentAt} is null or (${t.status} <> 'draft' and ${t.sentTo} is not null and ${t.sentVia} in ('email', 'manual')))`),
  check('invoices_quote_milestone', sql`${t.quoteMilestoneId} is null or ${t.quoteId} is not null`),
])

export const QUOTE_STATUSES = ['draft', 'sent', 'accepted', 'rejected'] as const
export type QuoteStatus = typeof QUOTE_STATUSES[number]

/** A quote line as kept in a revision's snapshot (the stored columns, amounts included). */
export interface QuoteLineSnapshot {
  catalogItemId: string | null
  description: string
  quantity: string
  unit: DocumentUnit
  unitPrice: string
  discountPercent: string | null
  taxRateId: string | null
  taxPercent: string | null
  taxExemptionId: string | null
  base: string
  tax: string | null
}

/** A previous revision of a quote, frozen when it was revised (OR-8): what the client received then. Read only. */
export interface QuoteSnapshot {
  revision: number
  number: string | null
  status: QuoteStatus
  clientId: string
  currency: string
  issueDate: string | null
  validUntil: string | null
  discountKind: 'percent' | 'amount' | null
  discountValue: string | null
  notes: string | null
  secondLocale: 'es' | 'en' | null
  bankAccountId: string | null
  subtotal: string
  discountAmount: string
  netTotal: string
  taxTotal: string | null
  total: string | null
  sentAt: string | null
  sentTo: string[] | null
  sentVia: 'email' | 'manual' | null
  /** The PDF the client got for that revision (`files.owner_type = 'quote_pdf'`). */
  pdfFileId: string | null
  lines: QuoteLineSnapshot[]
}

/**
 * Quotes (OR-8, accounting 08): a client's offer, optionally linked to a planned project (the proposal itself stays the
 * planned project's description). Draft → sent → accepted or rejected; «expired» is derived from `valid_until` while
 * sent. The number comes from the company's quote series on the first sending and is kept by every revision: editing a
 * sent quote stores the current revision in `quote_revisions` and brings it back to draft with `revision + 1`. Lines and
 * totals work exactly like an invoice's (`totals.ts`). `pdf_file_id` is the current revision's PDF, stored when sent.
 */
export const quotes = pgTable('quotes', {
  id: uuid('id').primaryKey().defaultRandom(),
  legalEntityId: uuid('legal_entity_id').notNull().references(() => legalEntities.id),
  clientId: uuid('client_id').notNull().references(() => clientAccounts.id),
  plannedProjectId: uuid('planned_project_id').references(() => plannedProjects.id),
  projectId: uuid('project_id').references(() => projects.id),
  number: text('number'),
  revision: integer('revision').notNull().default(1),
  status: text('status', { enum: QUOTE_STATUSES }).notNull().default('draft'),
  currency: char('currency', { length: 3 }).notNull(),
  issueDate: date('issue_date', { mode: 'string' }),
  validUntil: date('valid_until', { mode: 'string' }),
  discountKind: text('discount_kind', { enum: DISCOUNT_KINDS }),
  discountValue: numeric('discount_value', { precision: 14, scale: 3 }),
  notes: text('notes'),
  secondLocale: text('second_locale', { enum: SECOND_LOCALES }),
  bankAccountId: uuid('bank_account_id').references(() => bankAccounts.id),
  subtotal: numeric('subtotal', { precision: 16, scale: 2 }).notNull().default('0'),
  discountAmount: numeric('discount_amount', { precision: 16, scale: 2 }).notNull().default('0'),
  netTotal: numeric('net_total', { precision: 16, scale: 2 }).notNull().default('0'),
  taxTotal: numeric('tax_total', { precision: 16, scale: 2 }).default('0'),
  total: numeric('total', { precision: 16, scale: 2 }).default('0'),
  pdfFileId: uuid('pdf_file_id').references((): AnyPgColumn => files.id),
  sentAt: ts('sent_at'),
  sentTo: text('sent_to').array(),
  sentVia: text('sent_via', { enum: SENT_VIA }),
  decidedAt: ts('decided_at'),
  rejectReason: text('reject_reason'),
  createdBy: text('created_by').notNull().references(() => user.id),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  index('quotes_client').on(t.clientId),
  index('quotes_planned').on(t.plannedProjectId),
  index('quotes_created').on(t.createdAt, t.id),
  uniqueIndex('quotes_number').on(t.legalEntityId, t.number).where(sql`number is not null`),
  check('quotes_status', sql`${t.status} in ('draft', 'sent', 'accepted', 'rejected')`),
  check('quotes_revision', sql`${t.revision} >= 1`),
  check('quotes_discount', sql`(${t.discountKind} is null) = (${t.discountValue} is null) and (${t.discountKind} is null or ${t.discountKind} in ('percent', 'amount'))`),
  check('quotes_discount_value', sql`${t.discountValue} is null or (${t.discountValue} >= 0 and (${t.discountKind} <> 'percent' or ${t.discountValue} <= 100))`),
  check('quotes_second_locale', sql`${t.secondLocale} is null or ${t.secondLocale} in ('es', 'en')`),
  check('quotes_total_complete', sql`(${t.taxTotal} is null) = (${t.total} is null)`),
  // Sent once = numbered; a revision back in draft keeps its number.
  check('quotes_number_sent', sql`${t.status} = 'draft' or (${t.number} is not null and ${t.issueDate} is not null and ${t.sentAt} is not null and ${t.total} is not null)`),
  check('quotes_sent', sql`(${t.sentAt} is null) = (${t.sentVia} is null) and (${t.sentAt} is null or (${t.status} <> 'draft' and ${t.sentTo} is not null and ${t.sentVia} in ('email', 'manual')))`),
  check('quotes_pdf_sent', sql`${t.pdfFileId} is null or ${t.status} <> 'draft'`),
  check('quotes_decided', sql`(${t.decidedAt} is not null) = (${t.status} in ('accepted', 'rejected')) and (${t.rejectReason} is null or ${t.status} = 'rejected')`),
])

/** Quote lines (OR-8): the same columns and rules as invoice lines. */
export const quoteLines = pgTable('quote_lines', {
  id: uuid('id').primaryKey().defaultRandom(),
  quoteId: uuid('quote_id').notNull().references(() => quotes.id, { onDelete: 'cascade' }),
  position: integer('position').notNull(),
  catalogItemId: uuid('catalog_item_id').references(() => catalogItems.id),
  description: text('description').notNull(),
  quantity: numeric('quantity', { precision: 12, scale: 3 }).notNull(),
  unit: text('unit', { enum: DOCUMENT_UNITS }).notNull(),
  unitPrice: numeric('unit_price', { precision: 12, scale: 2 }).notNull(),
  discountPercent: numeric('discount_percent', { precision: 6, scale: 3 }),
  taxRateId: uuid('tax_rate_id').references(() => taxRates.id),
  taxPercent: numeric('tax_percent', { precision: 6, scale: 3 }),
  taxExemptionId: uuid('tax_exemption_id').references(() => taxExemptions.id),
  base: numeric('base', { precision: 16, scale: 2 }).notNull(),
  tax: numeric('tax', { precision: 16, scale: 2 }),
  ...stamps(),
}, t => [
  uniqueIndex('quote_lines_position').on(t.quoteId, t.position),
  check('quote_lines_unit', sql`${t.unit} in ('hour', 'day', 'month', 'unit')`),
  check('quote_lines_discount', sql`${t.discountPercent} is null or ${t.discountPercent} between 0 and 100`),
  check('quote_lines_one_tax', sql`${t.taxRateId} is null or ${t.taxExemptionId} is null`),
  check('quote_lines_tax_percent', sql`(${t.taxRateId} is null) = (${t.taxPercent} is null)`),
])

/** Earlier revisions of a quote (OR-8): a read-only snapshot of each one, taken when the next one started. */
export const quoteRevisions = pgTable('quote_revisions', {
  id: uuid('id').primaryKey().defaultRandom(),
  quoteId: uuid('quote_id').notNull().references(() => quotes.id, { onDelete: 'cascade' }),
  revision: integer('revision').notNull(),
  snapshot: jsonb('snapshot').$type<QuoteSnapshot>().notNull(),
  createdBy: text('created_by').notNull().references(() => user.id),
  createdAt: ts('created_at').notNull().defaultNow(),
}, t => [
  uniqueIndex('quote_revisions_revision').on(t.quoteId, t.revision),
])

/**
 * Billing plan of a quote (OR-8, accounting 08): milestones with a label, a share (all percentages or all amounts,
 * adding up to 100 % or the quote's net) and an optional expected date. The invoice made for a milestone points to it
 * (`invoices.quote_milestone_id`); a milestone is «invoiced» while that invoice is not cancelled.
 */
export const quoteMilestones = pgTable('quote_milestones', {
  id: uuid('id').primaryKey().defaultRandom(),
  quoteId: uuid('quote_id').notNull().references(() => quotes.id, { onDelete: 'cascade' }),
  position: integer('position').notNull(),
  label: text('label').notNull(),
  percent: numeric('percent', { precision: 6, scale: 3 }),
  amount: numeric('amount', { precision: 16, scale: 2 }),
  expectedOn: date('expected_on', { mode: 'string' }),
  ...stamps(),
}, t => [
  uniqueIndex('quote_milestones_position').on(t.quoteId, t.position),
  check('quote_milestones_share', sql`(${t.percent} is null) <> (${t.amount} is null)`),
  check('quote_milestones_percent', sql`${t.percent} is null or (${t.percent} > 0 and ${t.percent} <= 100)`),
  check('quote_milestones_amount', sql`${t.amount} is null or ${t.amount} > 0`),
])

export const PAYMENT_METHODS = ['transfer', 'card', 'cash', 'direct_debit', 'other'] as const
export type PaymentMethod = typeof PAYMENT_METHODS[number]

/**
 * Payments received for an issued invoice (OR-6, accounting 09): several per invoice (split payments), in the invoice's
 * currency, never more than what is pending (total − issued credit notes − payments). The payment state (unpaid,
 * partial, paid, overdue) is derived from these rows when reading, never stored. A wrong payment is deleted (audited),
 * not edited. From phase 3 they become movements of `bank_accounts` without migrating data.
 */
export const invoicePayments = pgTable('invoice_payments', {
  id: uuid('id').primaryKey().defaultRandom(),
  invoiceId: uuid('invoice_id').notNull().references(() => invoices.id),
  paidOn: date('paid_on', { mode: 'string' }).notNull(),
  amount: numeric('amount', { precision: 16, scale: 2 }).notNull(),
  method: text('method', { enum: PAYMENT_METHODS }).notNull(),
  bankAccountId: uuid('bank_account_id').references(() => bankAccounts.id),
  note: text('note'),
  createdBy: text('created_by').notNull().references(() => user.id),
  createdAt: ts('created_at').notNull().defaultNow(),
}, t => [
  index('invoice_payments_invoice').on(t.invoiceId, t.paidOn),
  check('invoice_payments_amount', sql`${t.amount} > 0`),
  check('invoice_payments_method', sql`${t.method} in ('transfer', 'card', 'cash', 'direct_debit', 'other')`),
])

/**
 * Invoice lines (OR-3): a catalogue item or free text, a signed quantity (3 decimals, negative for credit notes), a
 * unit, a net unit price, an optional line discount and at most one tax: a rate (with a copy of its percentage, so
 * changing the rate never changes a saved line) or a «no tax» reason. `base` and `tax` are the server's computation.
 */
export const invoiceLines = pgTable('invoice_lines', {
  id: uuid('id').primaryKey().defaultRandom(),
  invoiceId: uuid('invoice_id').notNull().references(() => invoices.id, { onDelete: 'cascade' }),
  position: integer('position').notNull(),
  catalogItemId: uuid('catalog_item_id').references(() => catalogItems.id),
  description: text('description').notNull(),
  quantity: numeric('quantity', { precision: 12, scale: 3 }).notNull(),
  unit: text('unit', { enum: DOCUMENT_UNITS }).notNull(),
  unitPrice: numeric('unit_price', { precision: 12, scale: 2 }).notNull(),
  discountPercent: numeric('discount_percent', { precision: 6, scale: 3 }),
  taxRateId: uuid('tax_rate_id').references(() => taxRates.id),
  taxPercent: numeric('tax_percent', { precision: 6, scale: 3 }),
  taxExemptionId: uuid('tax_exemption_id').references(() => taxExemptions.id),
  base: numeric('base', { precision: 16, scale: 2 }).notNull(),
  tax: numeric('tax', { precision: 16, scale: 2 }),
  ...stamps(),
}, t => [
  uniqueIndex('invoice_lines_position').on(t.invoiceId, t.position),
  check('invoice_lines_unit', sql`${t.unit} in ('hour', 'day', 'month', 'unit')`),
  check('invoice_lines_discount', sql`${t.discountPercent} is null or ${t.discountPercent} between 0 and 100`),
  check('invoice_lines_one_tax', sql`${t.taxRateId} is null or ${t.taxExemptionId} is null`),
  check('invoice_lines_tax_percent', sql`(${t.taxRateId} is null) = (${t.taxPercent} is null)`),
])

export const SHARE_RESOURCE_TYPES = ['invoice', 'quote'] as const
export type ShareResourceType = typeof SHARE_RESOURCE_TYPES[number]

/**
 * Signed links to a document's PDF (OR-7, accounting 09): `APP_URL/d/<token>` opens it without a session until it
 * expires (1–30 days) or is revoked. Only the SHA-256 of the token is stored; the token is shown once, when created.
 * `resource_type` names what it points to (an issued invoice; quotes from OR-8). Never deleted: revoking keeps the row.
 */
export const shareLinks = pgTable('share_links', {
  id: uuid('id').primaryKey().defaultRandom(),
  resourceType: text('resource_type', { enum: SHARE_RESOURCE_TYPES }).notNull(),
  resourceId: uuid('resource_id').notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: ts('expires_at').notNull(),
  revokedAt: ts('revoked_at'),
  revokedBy: text('revoked_by').references(() => user.id),
  createdBy: text('created_by').notNull().references(() => user.id),
  createdAt: ts('created_at').notNull().defaultNow(),
  lastUsedAt: ts('last_used_at'),
  uses: integer('uses').notNull().default(0),
}, t => [
  index('share_links_resource').on(t.resourceType, t.resourceId, t.createdAt),
  check('share_links_resource_type', sql`${t.resourceType} in ('invoice', 'quote')`),
  check('share_links_expiry', sql`${t.expiresAt} > ${t.createdAt}`),
  check('share_links_revoked', sql`(${t.revokedAt} is null) = (${t.revokedBy} is null)`),
  check('share_links_uses', sql`${t.uses} >= 0`),
])

export const UPLOAD_OWNER_TYPES = ['planned_project', 'expense'] as const
export type UploadOwnerType = typeof UPLOAD_OWNER_TYPES[number]
/**
 * One-time upload links (OR-10, accounting 10): `APP_URL/u/<token>` lets whoever opens it add one file to its owner (the
 * proposal document of a planned project; a receipt of an expense since v0.27.0) without a session, for 30 minutes.
 * Only the SHA-256 of the token is stored. `used_at` is set by the upload itself (claimed before writing, released if
 * the upload fails). Never deleted.
 */
export const uploadLinks = pgTable('upload_links', {
  id: uuid('id').primaryKey().defaultRandom(),
  ownerType: text('owner_type', { enum: UPLOAD_OWNER_TYPES }).notNull(),
  ownerId: uuid('owner_id').notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: ts('expires_at').notNull(),
  usedAt: ts('used_at'),
  createdBy: text('created_by').notNull().references(() => user.id),
  createdAt: ts('created_at').notNull().defaultNow(),
}, t => [
  index('upload_links_owner').on(t.ownerType, t.ownerId, t.createdAt),
  check('upload_links_owner_type', sql`${t.ownerType} in ('planned_project', 'expense')`),
  check('upload_links_expiry', sql`${t.expiresAt} > ${t.createdAt}`),
])

// ---- expenses (v0.27.0, accounting-expenses)

export const EXPENSE_CATEGORY_KINDS = ['general', 'entertainment'] as const
export type ExpenseCategoryKind = typeof EXPENSE_CATEGORY_KINDS[number]

/**
 * Expense categories (OR-1): shared by the installation. The migration creates a generic initial set as editable data
 * (nothing of a country). `tax_deductible_percent` is the share of the tax paid that is deductible by default for
 * expenses of this category (a line can change it); `entertainment` marks client attentions (yearly total apart).
 * Archived with `active = false`, never deleted: expenses keep their category.
 */
export const expenseCategories = pgTable('expense_categories', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  taxDeductiblePercent: numeric('tax_deductible_percent', { precision: 5, scale: 2 }).notNull().default('100'),
  kind: text('kind', { enum: EXPENSE_CATEGORY_KINDS }).notNull().default('general'),
  position: integer('position').notNull().default(0),
  active: boolean('active').notNull().default(true),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  check('expense_categories_percent', sql`${t.taxDeductiblePercent} >= 0 and ${t.taxDeductiblePercent} <= 100`),
  check('expense_categories_kind', sql`${t.kind} in ('general', 'entertainment')`),
])

export const WITHHOLDING_KINDS = ['professional', 'rent', 'non_resident', 'other'] as const
export type WithholdingKind = typeof WITHHOLDING_KINDS[number]

/**
 * Withholding types of an issuing company (OR-1): nothing seeded, each installation configures its own. `percent` is
 * exact (numeric(6,3)). Archived with `active = false`; an expense keeps a copy of the percent.
 */
export const withholdingTypes = pgTable('withholding_types', {
  id: uuid('id').primaryKey().defaultRandom(),
  legalEntityId: uuid('legal_entity_id').notNull().references(() => legalEntities.id),
  name: text('name').notNull(),
  kind: text('kind', { enum: WITHHOLDING_KINDS }).notNull(),
  percent: numeric('percent', { precision: 6, scale: 3 }).notNull(),
  active: boolean('active').notNull().default(true),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  index('withholding_types_entity').on(t.legalEntityId),
  check('withholding_types_percent', sql`${t.percent} >= 0 and ${t.percent} <= 100`),
  check('withholding_types_kind', sql`${t.kind} in ('professional', 'rent', 'non_resident', 'other')`),
])

/**
 * Suppliers (OR-1): shared by the installation, with fiscal data and defaults for new expenses. A tax id another active
 * supplier already has is saved anyway (the service warns). Archived with `active = false`, never deleted.
 */
export const suppliers = pgTable('suppliers', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  legalName: text('legal_name'),
  taxId: text('tax_id'),
  country: char('country', { length: 2 }),
  addressLine1: text('address_line1'),
  addressLine2: text('address_line2'),
  postalCode: text('postal_code'),
  city: text('city'),
  region: text('region'),
  email: text('email'),
  phone: text('phone'),
  defaultCategoryId: uuid('default_category_id').references(() => expenseCategories.id),
  defaultWithholdingTypeId: uuid('default_withholding_type_id').references(() => withholdingTypes.id),
  notes: text('notes'),
  active: boolean('active').notNull().default(true),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  index('suppliers_name').on(t.name),
  /** The repeated-tax-id warning compares tax ids without spaces, dots or dashes and in upper case. */
  index('suppliers_tax_id').on(sql`upper(regexp_replace(${t.taxId}, '[^A-Za-z0-9]', '', 'g'))`),
])

export const EXPENSE_STATUSES = ['to_confirm', 'recorded'] as const
export type ExpenseStatus = typeof EXPENSE_STATUSES[number]
export const EXPENSE_DOCUMENT_KINDS = ['full', 'simplified_qualified', 'simplified', 'ticket', 'none'] as const
export const RATE_SOURCES = ['ecb', 'central_bank', 'customs', 'bank', 'manual'] as const
export const TAX_REGIMES = ['normal', 'reverse_charge', 'exempt', 'not_subject'] as const
export type ExpenseDocumentKind = typeof EXPENSE_DOCUMENT_KINDS[number]
export type TaxRegime = typeof TAX_REGIMES[number]

/**
 * Expenses (OR-2, accounting 11 and 16): supplier invoices, tickets, subscriptions, trips and attentions in one entity.
 * Amounts of the document are its lines (`expense_tax_lines`, document currency); the totals here are the server's
 * computation (`services/accounting/expense-totals.ts`) in the company's currency, null while the expense is
 * incomplete (another currency without a rate: unknown, never 0). A `recorded` expense has a register number from the
 * company's `expense` series; one `to_confirm` (made by a recurring expense, OR-6) has none. Archived, never deleted.
 * Payment (OR-3), project link (OR-5) and recurring origin (OR-6) columns exist from the start.
 */
export const expenses = pgTable('expenses', {
  id: uuid('id').primaryKey().defaultRandom(),
  legalEntityId: uuid('legal_entity_id').notNull().references(() => legalEntities.id),
  registerNumber: text('register_number'),
  supplierId: uuid('supplier_id').references(() => suppliers.id),
  categoryId: uuid('category_id').notNull().references(() => expenseCategories.id),
  description: text('description'),
  documentKind: text('document_kind', { enum: EXPENSE_DOCUMENT_KINDS }).notNull(),
  documentNumber: text('document_number'),
  issueDate: date('issue_date', { mode: 'string' }).notNull(),
  operationDate: date('operation_date', { mode: 'string' }),
  notes: text('notes'),
  currency: char('currency', { length: 3 }).notNull(),
  /** 1 unit of `currency` in the company's currency; null when they are the same, or unknown (incomplete). */
  exchangeRate: numeric('exchange_rate', { precision: 18, scale: 8 }),
  rateSource: text('rate_source', { enum: RATE_SOURCES }),
  rateDate: date('rate_date', { mode: 'string' }),
  /** Document currency: bases + tax paid to the supplier, as printed. */
  documentTotal: numeric('document_total', { precision: 16, scale: 2 }).notNull(),
  // Company currency, null while incomplete.
  baseTotal: numeric('base_total', { precision: 16, scale: 2 }),
  taxTotal: numeric('tax_total', { precision: 16, scale: 2 }),
  selfAssessedTax: numeric('self_assessed_tax', { precision: 16, scale: 2 }),
  deductibleTax: numeric('deductible_tax', { precision: 16, scale: 2 }),
  nonDeductibleTax: numeric('non_deductible_tax', { precision: 16, scale: 2 }),
  withholdingAmount: numeric('withholding_amount', { precision: 16, scale: 2 }),
  total: numeric('total', { precision: 16, scale: 2 }),
  payable: numeric('payable', { precision: 16, scale: 2 }),
  cost: numeric('cost', { precision: 16, scale: 2 }),
  /** One withholding per expense: the type, a copy of its percent and the base (document currency). */
  withholdingTypeId: uuid('withholding_type_id').references(() => withholdingTypes.id),
  withholdingPercent: numeric('withholding_percent', { precision: 6, scale: 3 }),
  withholdingBase: numeric('withholding_base', { precision: 16, scale: 2 }),
  status: text('status', { enum: EXPENSE_STATUSES }).notNull().default('recorded'),
  needsReview: boolean('needs_review').notNull().default(false),
  reviewedBy: text('reviewed_by').references(() => user.id),
  reviewedAt: ts('reviewed_at'),
  archivedAt: ts('archived_at'),
  archivedBy: text('archived_by').references(() => user.id),
  archiveReason: text('archive_reason'),
  // Payment (OR-3): paid ⇔ `paid_on` with a method.
  dueDate: date('due_date', { mode: 'string' }),
  paidOn: date('paid_on', { mode: 'string' }),
  paymentMethod: text('payment_method', { enum: PAYMENT_METHODS }),
  bankAccountId: uuid('bank_account_id').references(() => bankAccounts.id),
  chargedAmount: numeric('charged_amount', { precision: 16, scale: 2 }),
  // Links: project and its direct cost (OR-5), recurring expense that made it (OR-6).
  projectId: uuid('project_id').references(() => projects.id),
  rebillable: boolean('rebillable').notNull().default(false),
  directCostId: uuid('direct_cost_id').references((): AnyPgColumn => directCosts.id),
  recurringExpenseId: uuid('recurring_expense_id').references((): AnyPgColumn => recurringExpenses.id),
  /** The renewal it was made for (the recurring expense's `next_on` then): set once by the scheduler, never from input; `issue_date` may be edited. */
  renewalDate: date('renewal_date', { mode: 'string' }),
  createdBy: text('created_by').notNull().references(() => user.id),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  index('expenses_entity').on(t.legalEntityId, t.issueDate),
  index('expenses_supplier').on(t.supplierId),
  index('expenses_category').on(t.categoryId),
  index('expenses_created').on(t.createdAt, t.id),
  uniqueIndex('expenses_register_number').on(t.legalEntityId, t.registerNumber).where(sql`register_number is not null`),
  /** Same supplier and document number twice (not archived) is the same expense: 409 duplicate_expense. */
  uniqueIndex('expenses_duplicate').on(t.legalEntityId, t.supplierId, sql`lower(${t.documentNumber})`).where(sql`supplier_id is not null and document_number is not null and archived_at is null`),
  /** One expense per renewal: by `renewal_date`, which nobody edits (the document date can move onto another renewal's). */
  uniqueIndex('expenses_recurring_date').on(t.recurringExpenseId, t.renewalDate).where(sql`recurring_expense_id is not null`),
  check('expenses_status', sql`${t.status} in ('to_confirm', 'recorded')`),
  check('expenses_register_recorded', sql`(${t.registerNumber} is not null) = (${t.status} = 'recorded')`),
  check('expenses_document_kind', sql`${t.documentKind} in ('full', 'simplified_qualified', 'simplified', 'ticket', 'none')`),
  check('expenses_rate', sql`${t.exchangeRate} is null or ${t.exchangeRate} > 0`),
  check('expenses_rate_source', sql`${t.rateSource} is null or ${t.rateSource} in ('ecb', 'central_bank', 'customs', 'bank', 'manual')`),
  check('expenses_totals_known', sql`(${t.baseTotal} is null) = (${t.total} is null) and (${t.total} is null) = (${t.payable} is null) and (${t.payable} is null) = (${t.cost} is null) and (${t.cost} is null) = (${t.taxTotal} is null) and (${t.taxTotal} is null) = (${t.selfAssessedTax} is null) and (${t.selfAssessedTax} is null) = (${t.deductibleTax} is null) and (${t.deductibleTax} is null) = (${t.nonDeductibleTax} is null) and (${t.nonDeductibleTax} is null) = (${t.withholdingAmount} is null)`),
  check('expenses_withholding', sql`(${t.withholdingTypeId} is null) = (${t.withholdingPercent} is null) and (${t.withholdingPercent} is null) = (${t.withholdingBase} is null) and (${t.withholdingPercent} is null or ${t.withholdingPercent} between 0 and 100)`),
  check('expenses_reviewed', sql`(${t.reviewedAt} is null) = (${t.reviewedBy} is null)`),
  check('expenses_archived', sql`(${t.archivedAt} is null) = (${t.archivedBy} is null) and (${t.archivedAt} is null or ${t.archiveReason} is not null)`),
  check('expenses_paid', sql`(${t.paidOn} is null) = (${t.paymentMethod} is null) and (${t.paidOn} is not null or (${t.bankAccountId} is null and ${t.chargedAmount} is null))`),
  check('expenses_payment_method', sql`${t.paymentMethod} is null or ${t.paymentMethod} in ('transfer', 'card', 'cash', 'direct_debit', 'other')`),
])

/**
 * Tax lines of an expense (OR-2): 1..N, in the document currency. A company tax rate (with a copy of its percent) or a
 * free percent; `tax` as printed or computed; the regime; and the deductible share of the tax (default the category's),
 * with `deductible` the server's computation. Exempt and not-subject lines have no tax.
 */
export const expenseTaxLines = pgTable('expense_tax_lines', {
  id: uuid('id').primaryKey().defaultRandom(),
  expenseId: uuid('expense_id').notNull().references(() => expenses.id, { onDelete: 'cascade' }),
  position: integer('position').notNull(),
  base: numeric('base', { precision: 16, scale: 2 }).notNull(),
  taxRateId: uuid('tax_rate_id').references(() => taxRates.id),
  percent: numeric('percent', { precision: 6, scale: 3 }),
  tax: numeric('tax', { precision: 16, scale: 2 }).notNull(),
  regime: text('regime', { enum: TAX_REGIMES }).notNull(),
  deductiblePercent: numeric('deductible_percent', { precision: 5, scale: 2 }).notNull(),
  deductible: numeric('deductible', { precision: 16, scale: 2 }).notNull(),
  ...stamps(),
}, t => [
  uniqueIndex('expense_tax_lines_position').on(t.expenseId, t.position),
  check('expense_tax_lines_regime', sql`${t.regime} in ('normal', 'reverse_charge', 'exempt', 'not_subject')`),
  check('expense_tax_lines_percent', sql`${t.percent} is null or ${t.percent} between 0 and 100`),
  check('expense_tax_lines_deductible_percent', sql`${t.deductiblePercent} between 0 and 100`),
  check('expense_tax_lines_rate', sql`${t.taxRateId} is null or ${t.percent} is not null`),
  check('expense_tax_lines_no_tax', sql`${t.regime} not in ('exempt', 'not_subject') or (${t.tax} = 0 and ${t.taxRateId} is null)`),
])

export const RECURRING_PERIOD_UNITS = ['month', 'quarter', 'year'] as const
export type RecurringPeriodUnit = typeof RECURRING_PERIOD_UNITS[number]
/** One tax line of a recurring expense's template (document currency): an estimate, the real one comes on confirming. */
export interface RecurringLineTemplate {
  base: string
  regime: TaxRegime
  taxRateId: string | null
  percent: string | null
}

/**
 * Recurring expenses (OR-6): subscriptions, rents, fees. Every `every` × `period_unit` from `next_on`, the scheduler
 * makes a `to_confirm` expense from the template (`issue_date = next_on`, once: unique `(recurring_expense_id,
 * renewal_date)` on `expenses`) and moves `next_on` on, keeping `anchor_day` (the 31st falls on the last day of shorter
 * months and comes back to the 31st); `notice_days` before, it tells the accounting people. `estimated_total` is the
 * template computed when it was saved (document currency). Archived with `active = false`, never deleted.
 */
export const recurringExpenses = pgTable('recurring_expenses', {
  id: uuid('id').primaryKey().defaultRandom(),
  legalEntityId: uuid('legal_entity_id').notNull().references(() => legalEntities.id),
  supplierId: uuid('supplier_id').references(() => suppliers.id),
  categoryId: uuid('category_id').notNull().references(() => expenseCategories.id),
  description: text('description'),
  documentKind: text('document_kind', { enum: EXPENSE_DOCUMENT_KINDS }).notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  lines: jsonb('lines').$type<RecurringLineTemplate[]>().notNull(),
  withholdingTypeId: uuid('withholding_type_id').references(() => withholdingTypes.id),
  estimatedTotal: numeric('estimated_total', { precision: 16, scale: 2 }).notNull(),
  periodUnit: text('period_unit', { enum: RECURRING_PERIOD_UNITS }).notNull(),
  every: integer('every').notNull().default(1),
  anchorDay: integer('anchor_day').notNull(),
  nextOn: date('next_on', { mode: 'string' }).notNull(),
  noticeDays: integer('notice_days').notNull().default(3),
  projectId: uuid('project_id').references(() => projects.id),
  rebillable: boolean('rebillable').notNull().default(false),
  active: boolean('active').notNull().default(true),
  createdBy: text('created_by').notNull().references(() => user.id),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  index('recurring_expenses_next').on(t.nextOn).where(sql`active`),
  check('recurring_expenses_period_unit', sql`${t.periodUnit} in ('month', 'quarter', 'year')`),
  check('recurring_expenses_every', sql`${t.every} between 1 and 24`),
  check('recurring_expenses_anchor_day', sql`${t.anchorDay} between 1 and 31`),
  check('recurring_expenses_notice_days', sql`${t.noticeDays} between 0 and 30`),
  check('recurring_expenses_document_kind', sql`${t.documentKind} in ('full', 'simplified_qualified', 'simplified', 'ticket', 'none')`),
  check('recurring_expenses_rebillable', sql`not ${t.rebillable} or ${t.projectId} is not null`),
])

// ---- assets and depreciation (v0.28.0, accounting-assets)

export const ASSET_CATEGORY_KINDS = ['tangible', 'intangible'] as const
export type AssetCategoryKind = typeof ASSET_CATEGORY_KINDS[number]

/**
 * Asset categories (OR-1): shared by the installation. The migration creates six generic ones as editable data (nothing
 * of a country, no ranges). `default_life_months` is proposed for new assets; `min_years`–`max_years` (both optional) is
 * the range outside which an asset's life warns without blocking. Archived with `active = false`, never deleted.
 */
export const assetCategories = pgTable('asset_categories', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  kind: text('kind', { enum: ASSET_CATEGORY_KINDS }).notNull().default('tangible'),
  defaultLifeMonths: integer('default_life_months').notNull(),
  minYears: integer('min_years'),
  maxYears: integer('max_years'),
  position: integer('position').notNull().default(0),
  active: boolean('active').notNull().default(true),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  check('asset_categories_kind', sql`${t.kind} in ('tangible', 'intangible')`),
  check('asset_categories_life', sql`${t.defaultLifeMonths} between 1 and 1200`),
  check('asset_categories_years', sql`(${t.minYears} is null or ${t.minYears} between 1 and 100) and (${t.maxYears} is null or ${t.maxYears} between 1 and 100) and (${t.minYears} is null or ${t.maxYears} is null or ${t.minYears} <= ${t.maxYears})`),
])

export const ASSET_DISPOSAL_KINDS = ['sale', 'scrap', 'loss', 'donation'] as const
export type AssetDisposalKind = typeof ASSET_DISPOSAL_KINDS[number]
/** Derived when reading (never stored): archived > disposed > fully_depreciated > active. */
export const ASSET_STATUSES = ['active', 'fully_depreciated', 'disposed', 'archived'] as const
export type AssetStatus = typeof ASSET_STATUSES[number]

/**
 * Assets (OR-3): what a company owns and depreciates, in its currency. `inventory_number` comes from the company's
 * `asset` series when it is created (never given again, archived or not). `cost`, `residual_value` and `life_months` are
 * the initial values; revisions (`asset_revisions`) change them from a month on. An asset that was already in use
 * (`opening_*`, both or neither) brings what was depreciated before. Disposal columns (OR-5) and `expense_id` (OR-4) exist
 * from the start. The schedule is never stored (`services/accounting/asset-schedule.ts`). Archived, never deleted.
 */
export const assets = pgTable('assets', {
  id: uuid('id').primaryKey().defaultRandom(),
  legalEntityId: uuid('legal_entity_id').notNull().references(() => legalEntities.id),
  inventoryNumber: text('inventory_number').notNull(),
  name: text('name').notNull(),
  categoryId: uuid('category_id').notNull().references(() => assetCategories.id),
  expenseId: uuid('expense_id').references(() => expenses.id),
  acquiredOn: date('acquired_on', { mode: 'string' }).notNull(),
  inServiceOn: date('in_service_on', { mode: 'string' }).notNull(),
  cost: numeric('cost', { precision: 14, scale: 2 }).notNull(),
  residualValue: numeric('residual_value', { precision: 14, scale: 2 }).notNull().default('0'),
  lifeMonths: integer('life_months').notNull(),
  openingAccumulated: numeric('opening_accumulated', { precision: 14, scale: 2 }),
  openingAsOf: date('opening_as_of', { mode: 'string' }),
  assignedUserId: text('assigned_user_id').references(() => user.id),
  serialNumber: text('serial_number'),
  location: text('location'),
  notes: text('notes'),
  investmentGood: boolean('investment_good').notNull().default(false),
  regularizationUntil: date('regularization_until', { mode: 'string' }),
  disposedOn: date('disposed_on', { mode: 'string' }),
  disposalKind: text('disposal_kind', { enum: ASSET_DISPOSAL_KINDS }),
  disposalProceeds: numeric('disposal_proceeds', { precision: 14, scale: 2 }),
  disposalInvoiceId: uuid('disposal_invoice_id').references(() => invoices.id),
  disposalNotes: text('disposal_notes'),
  disposedBy: text('disposed_by').references(() => user.id),
  archivedAt: ts('archived_at'),
  archivedBy: text('archived_by').references(() => user.id),
  archiveReason: text('archive_reason'),
  createdBy: text('created_by').notNull().references(() => user.id),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  uniqueIndex('assets_inventory_number').on(t.legalEntityId, t.inventoryNumber),
  index('assets_category').on(t.categoryId),
  index('assets_expense').on(t.expenseId),
  index('assets_assigned_user').on(t.assignedUserId),
  index('assets_created').on(t.createdAt, t.id),
  check('assets_cost', sql`${t.cost} > 0`),
  check('assets_residual', sql`${t.residualValue} >= 0 and ${t.residualValue} < ${t.cost}`),
  check('assets_life', sql`${t.lifeMonths} between 1 and 1200`),
  check('assets_opening', sql`(${t.openingAccumulated} is null) = (${t.openingAsOf} is null) and (${t.openingAccumulated} is null or (${t.openingAccumulated} >= 0 and ${t.openingAccumulated} <= ${t.cost} - ${t.residualValue} and ${t.openingAsOf} >= ${t.inServiceOn}))`),
  check('assets_disposal', sql`(${t.disposedOn} is null) = (${t.disposalKind} is null) and (${t.disposedOn} is null) = (${t.disposedBy} is null) and (${t.disposedOn} is not null or (${t.disposalProceeds} is null and ${t.disposalInvoiceId} is null and ${t.disposalNotes} is null))`),
  check('assets_disposal_kind', sql`${t.disposalKind} is null or ${t.disposalKind} in ('sale', 'scrap', 'loss', 'donation')`),
  check('assets_disposal_proceeds', sql`${t.disposalProceeds} is null or ${t.disposalProceeds} >= 0`),
  check('assets_archived', sql`(${t.archivedAt} is null) = (${t.archivedBy} is null) and (${t.archivedAt} is null or ${t.archiveReason} is not null)`),
])

/**
 * Revisions of an asset's useful life or residual value (OR-5, preg. 14): from `effective_month` (the first day of a
 * month) on, the total life (counted from the start of use) and the residual are these. Never edited nor deleted: a
 * mistake is corrected with another one. One per asset and month.
 */
export const assetRevisions = pgTable('asset_revisions', {
  id: uuid('id').primaryKey().defaultRandom(),
  assetId: uuid('asset_id').notNull().references(() => assets.id),
  effectiveMonth: date('effective_month', { mode: 'string' }).notNull(),
  lifeMonths: integer('life_months').notNull(),
  residualValue: numeric('residual_value', { precision: 14, scale: 2 }).notNull(),
  reason: text('reason').notNull(),
  createdBy: text('created_by').notNull().references(() => user.id),
  createdAt: ts('created_at').notNull().defaultNow(),
}, t => [
  uniqueIndex('asset_revisions_month').on(t.assetId, t.effectiveMonth),
  check('asset_revisions_first_day', sql`extract(day from ${t.effectiveMonth}) = 1`),
  check('asset_revisions_life', sql`${t.lifeMonths} between 1 and 1200`),
  check('asset_revisions_residual', sql`${t.residualValue} >= 0`),
])

export const TREASURY_MOVEMENT_KINDS = ['transfer', 'adjustment'] as const
export type TreasuryMovementKind = typeof TREASURY_MOVEMENT_KINDS[number]

/**
 * Manual treasury movements (v0.29.0, accounting-treasury preg. 10): a transfer between two accounts of the same company
 * and currency (amount > 0, out of `account_id`, into `to_account_id`) or an adjustment of one account (signed amount ≠ 0
 * with a concept: fees, contributions, taxes paid, corrections). Never edited: a mistake is deleted (audited) and made
 * again. Payments and paid expenses are not copied here: they are read from their own rows.
 */
export const treasuryMovements = pgTable('treasury_movements', {
  id: uuid('id').primaryKey().defaultRandom(),
  legalEntityId: uuid('legal_entity_id').notNull().references(() => legalEntities.id),
  kind: text('kind', { enum: TREASURY_MOVEMENT_KINDS }).notNull(),
  accountId: uuid('account_id').notNull().references(() => bankAccounts.id),
  toAccountId: uuid('to_account_id').references(() => bankAccounts.id),
  movedOn: date('moved_on', { mode: 'string' }).notNull(),
  amount: numeric('amount', { precision: 16, scale: 2 }).notNull(),
  concept: text('concept'),
  createdBy: text('created_by').notNull().references(() => user.id),
  createdAt: ts('created_at').notNull().defaultNow(),
}, t => [
  index('treasury_movements_account').on(t.accountId, t.movedOn),
  index('treasury_movements_to_account').on(t.toAccountId, t.movedOn),
  index('treasury_movements_entity').on(t.legalEntityId, t.movedOn),
  check('treasury_movements_kind', sql`${t.kind} in ('transfer', 'adjustment')`),
  check('treasury_movements_shape', sql`(${t.kind} = 'transfer' and ${t.toAccountId} is not null and ${t.toAccountId} <> ${t.accountId} and ${t.amount} > 0) or (${t.kind} = 'adjustment' and ${t.toAccountId} is null and ${t.amount} <> 0 and ${t.concept} is not null)`),
])

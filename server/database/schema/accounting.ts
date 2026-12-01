// Accounting (v0.24.0, accounting-invoicing): a management record of quotes and invoices per issuing company.
import { sql } from 'drizzle-orm'
import { boolean, char, check, index, integer, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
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

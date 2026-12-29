// «Coses ben fetes» (well-done, v0.49.0): short cards people write to each other or about a project, and the private
// notes each one keeps for themselves, which reach the server already encrypted.
import { sql } from 'drizzle-orm'
import { boolean, check, date, index, integer, jsonb, pgTable, primaryKey, text, uuid } from 'drizzle-orm/pg-core'
import { CARD_MAX_LENGTH, type LockedKey } from '../../../shared/utils/well-done'
import { user } from './auth'
import { stamps, ts } from './columns'
import { projects } from './work'

/** For someone, about a project, or both. Plain text in the database: only the private notes are encrypted. */
export const wellDoneCards = pgTable('well_done_cards', {
  id: uuid('id').primaryKey().defaultRandom(),
  authorId: text('author_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  recipientId: text('recipient_id').references(() => user.id, { onDelete: 'cascade' }),
  projectId: uuid('project_id').references(() => projects.id),
  body: text('body').notNull(),
  /** The first time anyone took it. From then on its text is fixed, also if they let it go: its author cannot tell. */
  takenAt: ts('taken_at'),
  /** The recipient does not want it. The author is never told. */
  discardedAt: ts('discarded_at'),
  withdrawnAt: ts('withdrawn_at'),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  index('well_done_cards_recipient').on(t.recipientId, t.createdAt),
  index('well_done_cards_author').on(t.authorId, t.createdAt),
  index('well_done_cards_project').on(t.projectId, t.createdAt),
  check('well_done_cards_about', sql`${t.recipientId} is not null or ${t.projectId} is not null`),
  check('well_done_cards_not_oneself', sql`${t.recipientId} is distinct from ${t.authorId}`),
  check('well_done_cards_body', sql.raw(`length(body) between 1 and ${CARD_MAX_LENGTH}`)),
  check('well_done_cards_discarded', sql`${t.discardedAt} is null or ${t.recipientId} is not null`),
])

/** Who has a card: the recipient once they accept it, or whoever took one about a project. `shared`: on their tree for others too. */
export const wellDoneHangs = pgTable('well_done_hangs', {
  cardId: uuid('card_id').notNull().references(() => wellDoneCards.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  shared: boolean('shared').notNull(),
  /** The last day it was the card of the day. */
  shownOn: date('shown_on'),
  ...stamps(),
}, t => [
  primaryKey({ columns: [t.cardId, t.userId] }),
  index('well_done_hangs_user').on(t.userId),
])

/** The key of someone's private notes, locked in their browser with their password and with their recovery code. */
export const privateVaults = pgTable('private_vaults', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull().unique().references(() => user.id, { onDelete: 'cascade' }),
  byPassword: jsonb('by_password').$type<LockedKey>().notNull(),
  byRecovery: jsonb('by_recovery').$type<LockedKey>().notNull(),
  version: integer('version').notNull().default(1),
  ...stamps(),
})

/** They belong to a vault, not to a person: starting again with another key takes the unreadable ones away. */
export const privateNotes = pgTable('private_notes', {
  /** Chosen by the browser: it is part of what the encryption authenticates. */
  id: uuid('id').primaryKey(),
  vaultId: uuid('vault_id').notNull().references(() => privateVaults.id, { onDelete: 'cascade' }),
  ciphertext: text('ciphertext').notNull(),
  shownOn: date('shown_on'),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [index('private_notes_vault').on(t.vaultId, t.createdAt)])

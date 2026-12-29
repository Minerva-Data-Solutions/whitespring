// «Coses ben fetes» (well-done, v0.49.0): short cards people write to each other or about a project.
import { sql } from 'drizzle-orm'
import { boolean, check, index, integer, pgTable, primaryKey, text, uuid } from 'drizzle-orm/pg-core'
import { CARD_MAX_LENGTH } from '../../../shared/utils/well-done'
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
  ...stamps(),
}, t => [
  primaryKey({ columns: [t.cardId, t.userId] }),
  index('well_done_hangs_user').on(t.userId),
])

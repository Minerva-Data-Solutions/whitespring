// Client portal access (v0.3.0). A client user belongs to one client account (MVP). Revoking keeps the row.
import { sql } from 'drizzle-orm'
import { boolean, check, index, integer, pgTable, primaryKey, text, uuid } from 'drizzle-orm/pg-core'
import { user } from './auth'
import { stamps, ts } from './columns'
import { clientAccounts, projects } from './work'

export const clientAccess = pgTable('client_access', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull().unique().references(() => user.id),
  clientAccountId: uuid('client_account_id').notNull().references(() => clientAccounts.id),
  /** true = every project of the account with the portal enabled; false = only `client_project_access`. */
  allProjects: boolean('all_projects').notNull(),
  grantedBy: text('granted_by').notNull().references(() => user.id),
  grantedAt: ts('granted_at').notNull().defaultNow(),
  revokedAt: ts('revoked_at'),
  revokedBy: text('revoked_by').references(() => user.id),
  ...stamps(),
}, t => [index('client_access_account').on(t.clientAccountId)])

/** Projects granted to a restricted access. Same-client is checked by the service on every write. */
export const clientProjectAccess = pgTable('client_project_access', {
  clientAccessId: uuid('client_access_id').notNull().references(() => clientAccess.id, { onDelete: 'cascade' }),
  projectId: uuid('project_id').notNull().references(() => projects.id),
  ...stamps(),
}, t => [primaryKey({ columns: [t.clientAccessId, t.projectId] })])

/** Project updates for the client (v0.3.0, OR-6): draft → published → withdrawn. Published text is immutable. */
export const projectUpdates = pgTable('project_updates', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id),
  title: text('title'),
  /** Markdown. Rendered and sanitised on the server for the portal. */
  body: text('body').notNull(),
  status: text('status', { enum: ['draft', 'published', 'withdrawn'] }).notNull().default('draft'),
  authorId: text('author_id').notNull().references(() => user.id),
  publishedAt: ts('published_at'),
  publishedBy: text('published_by').references(() => user.id),
  withdrawnAt: ts('withdrawn_at'),
  withdrawnBy: text('withdrawn_by').references(() => user.id),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  index('project_updates_project').on(t.projectId),
  check('project_updates_status', sql`${t.status} in ('draft', 'published', 'withdrawn')`),
  check('project_updates_published_has_author', sql`${t.status} = 'draft' or (${t.publishedAt} is not null and ${t.publishedBy} is not null)`),
])

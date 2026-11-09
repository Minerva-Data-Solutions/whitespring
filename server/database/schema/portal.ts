// Client portal access (v0.3.0). A client user belongs to one client account (MVP). Revoking keeps the row.
import { boolean, index, pgTable, primaryKey, text, uuid } from 'drizzle-orm/pg-core'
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

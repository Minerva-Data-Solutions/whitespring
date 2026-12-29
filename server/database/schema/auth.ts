// Better Auth tables (core + admin plugin + database rate limit). Field keys must match Better Auth model fields.
import { sql } from 'drizzle-orm'
import { bigint, boolean, check, date, integer, pgTable, text, type AnyPgColumn } from 'drizzle-orm/pg-core'
import { TREE_SPECIES } from '../../../shared/utils/work-tree'
import { ts } from './columns'


export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
  role: text('role'),
  banned: boolean('banned').default(false),
  banReason: text('ban_reason'),
  banExpires: ts('ban_expires'),
  // Whitespring: `agent` = service account for automations; token-only, never admin (acces-api ticket 03).
  kind: text('kind', { enum: ['person', 'agent'] }).notNull().default('person'),
  // Agents only (agents-actius 01): the person told about the agent's proposals; null = the admins.
  agentOwnerId: text('agent_owner_id').references((): AnyPgColumn => user.id),
  // Whitespring (task-hours-by-day 07): this person's workday start (HH:MM); null = the installation's.
  workdayStart: text('workday_start'),
  // Whitespring (agent-chat, v0.21.0): when this person accepted the assistant's data notice; null = not yet.
  assistantNoticeAt: ts('assistant_notice_at'),
  // Whitespring (keyboard-first 07, v0.33.0): letters, `/`, `?` and `g + letter` act as shortcuts; off = only ⌘K, arrows, Enter, Esc.
  singleKeyShortcuts: boolean('single_key_shortcuts').notNull().default(true),
  // Whitespring (themes, v0.34.0): a preset id or a theme uuid; null = the installation's default.
  theme: text('theme'),
  // Whitespring (work-tree, v0.42.0): «L'arbre de la feina» shows on my Today; off = hidden there (the API still answers).
  showWorkTree: boolean('show_work_tree').notNull().default(true),
  // Whitespring (work-tree, v0.44.0): the species I chose, and whether the team sees my tree and its level (never my hours).
  treeSpecies: text('tree_species', { enum: TREE_SPECIES }).notNull().default('oak'),
  shareWorkTree: boolean('share_work_tree').notNull().default(true),
  // Whitespring (well-done, v0.49.0): the card of the day and Friday's recap show on my Today, and the last week whose
  // recap I closed (its Monday).
  showWellDone: boolean('show_well_done').notNull().default(true),
  wellDoneWeekClosed: date('well_done_week_closed'),
}, t => [
  check('user_agent_is_member', sql`kind <> 'agent' OR role = 'member'`),
  check('user_tree_species', sql`${t.treeSpecies} in ('oak', 'bonsai', 'fir', 'pine', 'cherry')`),
  check('user_workday_start', sql`${t.workdayStart} is null or ${t.workdayStart} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`),
])

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: ts('expires_at').notNull(),
  token: text('token').notNull().unique(),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  impersonatedBy: text('impersonated_by'),
})

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: ts('access_token_expires_at'),
  refreshTokenExpiresAt: ts('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
})

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: ts('expires_at').notNull(),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
})

export const rateLimit = pgTable('rate_limit', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  count: integer('count').notNull(),
  lastRequest: bigint('last_request', { mode: 'number' }).notNull(),
})

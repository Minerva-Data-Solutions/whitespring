// Installation, people, areas, invitations and audit.
import { sql } from 'drizzle-orm'
import { bigint, boolean, char, check, date, index, integer, jsonb, numeric, pgTable, primaryKey, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'
import { session, user } from './auth'
import { clientAccounts } from './work'
import { files } from './portal'
import { assistantThreads } from './assistant'
import { taxExemptions, taxRates } from './accounting'
import { stamps, ts } from './columns'

/** Project health thresholds (project-health 02). */
export interface HealthThresholds { budgetMarginPoints: number, dueSoonDays: number, dueSoonPendingPercent: number, inactiveDays: number, requestWorkdays: number, blockedWorkdays: number }


export const instanceSettings = pgTable('instance_settings', {
  id: integer('id').primaryKey().default(1),
  companyName: text('company_name').notNull().default('Whitespring'),
  brandName: text('brand_name').notNull().default('Whitespring'),
  logoUrl: text('logo_url'),
  primaryColor: text('primary_color').notNull().default('#4d5575'),
  locale: text('locale').notNull().default('ca'),
  currency: char('currency', { length: 3 }).notNull().default('EUR'),
  timezone: text('timezone').notNull().default('Europe/Andorra'),
  longSessionMinutes: integer('long_session_minutes').notNull().default(600),
  /** Where forgotten time starts on an empty day (task-hours-by-day 07): only proposes times, never a schedule. */
  workdayStart: text('workday_start').notNull().default('09:00'),
  /** Default quota for files uploaded by each client account's users (portal-client 03): 1 GB. */
  clientFileQuotaBytes: bigint('client_file_quota_bytes', { mode: 'number' }).notNull().default(1_000_000_000),
  /** Terms of use and privacy text (Markdown) shown at /legal and linked from the portal and the invitation page. */
  legalText: text('legal_text'),
  legalUpdatedAt: ts('legal_updated_at'),
  /** Shown to a client on a finished project without a valid contact person (client-portal B37); null = none. */
  supportEmail: text('support_email'),
  /** Installed app (installable-app 07): optional short name under the icon; null = the brand name. */
  appShortName: text('app_short_name'),
  /** Content hash of the uploaded app icon (PNG files in `FILES_DIR/app-icon/`); null = the neutral Whitespring mark. */
  appIconHash: text('app_icon_hash'),
  appIconUpdatedAt: ts('app_icon_updated_at'),
  /** Project health thresholds (v0.30.0, project-health 02); missing keys take the defaults of `services/health/thresholds`. */
  healthThresholds: jsonb('health_thresholds').$type<Partial<HealthThresholds>>().notNull().default(sql`'{"budgetMarginPoints":15,"dueSoonDays":7,"dueSoonPendingPercent":20,"inactiveDays":14,"requestWorkdays":3,"blockedWorkdays":5}'::jsonb`),
  /** Changes with every PATCH /settings (project-health OR-6): an edit sent with an older one is 409 `stale`. */
  version: integer('version').notNull().default(1),
  /** Theme for people without their own choice (v0.34.0, themes): a preset id or a shared theme's uuid. */
  defaultTheme: text('default_theme').notNull().default('auto'),
  ...stamps(),
}, t => [
  check('instance_settings_singleton', sql`id = 1`),
  check('instance_settings_workday_start', sql`${t.workdayStart} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`),
])

export const legalEntities = pgTable('legal_entities', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  taxId: text('tax_id'),
  country: char('country', { length: 2 }),
  currency: char('currency', { length: 3 }).notNull().default('EUR'),
  active: boolean('active').notNull().default(true),
  // Fiscal data and document template (v0.26.0, accounting-invoicing OR-1): what an issued invoice needs from its issuer.
  legalName: text('legal_name'),
  addressLine1: text('address_line1'),
  addressLine2: text('address_line2'),
  postalCode: text('postal_code'),
  city: text('city'),
  region: text('region'),
  /** Registry line printed on documents (e.g. the commercial registry entry). */
  registryText: text('registry_text'),
  /** Current logo (`files.owner_type = 'legal_entity_logo'`). */
  logoFileId: uuid('logo_file_id').references((): AnyPgColumn => files.id),
  accentColor: text('accent_color'),
  footerText: text('footer_text'),
  defaultNotes: text('default_notes'),
  /** Days to pay when the client has none of its own. */
  defaultDueDays: integer('default_due_days').notNull().default(30),
  // Tax proposal (OR-2): a line for a client of the company's country gets this rate; a client of another country gets
  // «no tax» with this exemption reason. Both belong to this company (checked by the service). Null = nothing proposed.
  defaultTaxRateId: uuid('default_tax_rate_id').references((): AnyPgColumn => taxRates.id),
  foreignExemptionId: uuid('foreign_exemption_id').references((): AnyPgColumn => taxExemptions.id),
  /** Expenses closed until this day (v0.27.0, accounting-expenses): fiscal fields of earlier expenses are locked. Null = open. */
  expensesClosedUntil: date('expenses_closed_until', { mode: 'string' }),
  // Depreciation (v0.28.0, accounting-assets): how the first and the disposal month count (`daily`: by days;
  // `whole_month`: whole), and the expense cost from which converting it into an asset is suggested (null = never).
  assetProration: text('asset_proration', { enum: ['daily', 'whole_month'] }).notNull().default('daily'),
  assetSuggestThreshold: numeric('asset_suggest_threshold', { precision: 14, scale: 2 }),
  // Payroll (v0.41.0, payroll-dividends 4): the CASS percentages a new payroll proposes (general + retirement branches
  // of the general regime), the company's data, editable; each payroll keeps its own copy.
  payrollWorkerCassPercent: numeric('payroll_worker_cass_percent', { precision: 6, scale: 3 }).notNull().default('6.5'),
  payrollEmployerCassPercent: numeric('payroll_employer_cass_percent', { precision: 6, scale: 3 }).notNull().default('15.5'),
  ...stamps(),
}, t => [
  check('legal_entities_accent_color', sql`${t.accentColor} is null or ${t.accentColor} ~ '^#[0-9a-fA-F]{6}$'`),
  check('legal_entities_default_due_days', sql`${t.defaultDueDays} between 0 and 365`),
  check('legal_entities_asset_proration', sql`${t.assetProration} in ('daily', 'whole_month')`),
  check('legal_entities_asset_suggest_threshold', sql`${t.assetSuggestThreshold} is null or ${t.assetSuggestThreshold} > 0`),
  check('legal_entities_payroll_cass', sql`${t.payrollWorkerCassPercent} between 0 and 100 and ${t.payrollEmployerCassPercent} between 0 and 100`),
])

export const internalMemberships = pgTable('internal_memberships', {
  userId: text('user_id').primaryKey().references(() => user.id, { onDelete: 'cascade' }),
  canViewFinance: boolean('can_view_finance').notNull().default(false),
  canPublish: boolean('can_publish').notNull().default(false),
  canEditOthersTime: boolean('can_edit_others_time').notNull().default(false),
  /** Accounting module (v0.26.0, accounting 14): invoices and quotes. Not implied by `can_view_finance`. */
  canManageAccounting: boolean('can_manage_accounting').notNull().default(false),
  ...stamps(),
})

export const workAreas = pgTable('work_areas', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  kind: text('kind', { enum: ['business', 'personal'] }).notNull(),
  ownerUserId: text('owner_user_id').references(() => user.id),
  visibility: text('visibility', { enum: ['members', 'all_internal'] }).notNull().default('members'),
  archivedAt: ts('archived_at'),
  ...stamps(),
}, (t) => [
  uniqueIndex('work_areas_one_personal_per_user').on(t.ownerUserId).where(sql`kind = 'personal'`),
])

export const workAreaMembers = pgTable('work_area_members', {
  areaId: uuid('area_id').notNull().references(() => workAreas.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  ...stamps(),
}, (t) => [primaryKey({ columns: [t.areaId, t.userId] })])

export const invitations = pgTable('invitations', {
  id: uuid('id').primaryKey().defaultRandom(),
  tokenHash: text('token_hash').notNull().unique(),
  email: text('email'),
  scope: text('scope', { enum: ['internal', 'client'] }).notNull().default('internal'),
  role: text('role', { enum: ['admin', 'member', 'client'] }).notNull(),
  /** Client invitations (v0.3.0): the account and the projects granted on acceptance (null = all projects). */
  clientAccountId: uuid('client_account_id').references((): AnyPgColumn => clientAccounts.id),
  projectIds: uuid('project_ids').array(),
  /** Internal invitations: the accounting flag the person gets on acceptance (admins always get it). */
  canManageAccounting: boolean('can_manage_accounting').notNull().default(false),
  expiresAt: ts('expires_at').notNull(),
  usedAt: ts('used_at'),
  usedBy: text('used_by').references(() => user.id),
  revokedAt: ts('revoked_at'),
  createdBy: text('created_by').references(() => user.id),
  ...stamps(),
}, (t) => [
  // At most one pending bootstrap invitation (created_by IS NULL = created by the bootstrap CLI).
  uniqueIndex('invitations_one_pending_bootstrap').on(sql`(true)`).where(sql`created_by IS NULL AND used_at IS NULL AND revoked_at IS NULL`),
  check('invitations_client_scope', sql`(scope = 'client') = (role = 'client') AND (scope = 'client') = (client_account_id IS NOT NULL)`),
])

// Personal and agent API tokens. Never deleted: revoking sets revoked_at (acces-api tickets 01, 02, 04).
export const apiTokens = pgTable('api_tokens', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull().references(() => user.id),
  name: text('name').notNull(),
  prefix: text('prefix').notNull().unique(),
  tokenHash: text('token_hash').notNull().unique(),
  scope: text('scope', { enum: ['read', 'write'] }).notNull(),
  expiresAt: ts('expires_at'),
  lastUsedAt: ts('last_used_at'),
  revokedAt: ts('revoked_at'),
  revokedBy: text('revoked_by').references(() => user.id),
  createdBy: text('created_by').notNull().references(() => user.id),
  /** Set for OAuth access tokens (agents-actius 06): the person's consent to a client. FK in migration 0022. */
  grantId: uuid('grant_id'),
  /** Set for an assistant turn token (agent-chat, v0.21.0): short-lived, acts as the person inside that thread. */
  assistantThreadId: uuid('assistant_thread_id').references(() => assistantThreads.id, { onDelete: 'set null' }),
  assistantVia: text('assistant_via', { enum: ['api', 'codex'] }),
  ...stamps(),
}, (t) => [index('api_tokens_user').on(t.userId), index('api_tokens_grant').on(t.grantId)])

// Per-token request counters (v0.4.0, agents-mcp ticket 05): one fixed one-minute window per token and kind.
export const apiRateWindows = pgTable('api_rate_windows', {
  tokenId: uuid('token_id').notNull().references(() => apiTokens.id, { onDelete: 'cascade' }),
  windowStart: ts('window_start').notNull(),
  kind: text('kind', { enum: ['read', 'write'] }).notNull(),
  count: integer('count').notNull(),
}, t => [primaryKey({ columns: [t.tokenId, t.windowStart, t.kind] })])

// Outgoing email (v0.5.0): written in the same transaction as the action, sent later by the outbox worker, so a mail
// failure never fails the action. Bodies never contain secrets other than the one-use links they deliver.
export const emailOutbox = pgTable('email_outbox', {
  id: uuid('id').primaryKey().defaultRandom(),
  to: text('to').notNull(),
  subject: text('subject').notNull(),
  text: text('text').notNull(),
  html: text('html'),
  kind: text('kind').notNull(),
  /** Copy recipients (OR-7, documents); `to` may hold several addresses separated by commas. */
  cc: text('cc'),
  /** A stored file sent as attachment (OR-7: an invoice's PDF). The worker reads it from disk when sending. */
  attachmentFileId: uuid('attachment_file_id').references(() => files.id),
  attachmentName: text('attachment_name'),
  /** `dropped`: never sent, because what it was about no longer stood (the reader's access, or the invitation). */
  status: text('status', { enum: ['pending', 'sent', 'failed', 'dropped'] }).notNull().default('pending'),
  attempts: integer('attempts').notNull().default(0),
  nextAttemptAt: ts('next_attempt_at').notNull().defaultNow(),
  lastError: text('last_error'),
  sentAt: ts('sent_at'),
  /** Of a portal mail: the client user it is for and the project it is about, checked again before sending. */
  readerId: text('reader_id'),
  projectId: uuid('project_id'),
  /** Of a client invitation's mail: not sent once the invitation is used, revoked or expired. */
  invitationId: uuid('invitation_id'),
  ...stamps(),
}, t => [
  index('email_outbox_pending').on(t.status, t.nextAttemptAt),
  check('email_outbox_attachment', sql`(${t.attachmentFileId} is null) = (${t.attachmentName} is null)`),
])

/** One-use password reset links (1 h). `createdBy` null = requested by the person through email. */
export const passwordResets = pgTable('password_resets', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: ts('expires_at').notNull(),
  usedAt: ts('used_at'),
  createdBy: text('created_by').references(() => user.id),
  ...stamps(),
})

// Notifications (v0.5.0, us-diari ticket 02). The title is written for the recipient, only with what they can see.
/** Kinds the team receives, and kinds client users receive in the portal (portal-client 05). */
export const TEAM_NOTIFICATION_KINDS = ['task_assigned', 'client_comment', 'due_soon', 'long_session', 'version_approved', 'version_changes_requested', 'client_request', 'client_request_reply', 'client_files', 'proposal_received', 'proposal_resolved', 'agent_message', 'calendar_reauth', 'calendar_rejected_move', 'automation', 'automation_paused', 'webhook_disabled', 'next_step', 'next_step_overdue', 'goal_to_close', 'goal_closed', 'description_suggestion', 'project_moved', 'month_close_due', 'month_close_review', 'hour_bank_threshold', 'capacity_overload', 'invoice_overdue', 'invoice_recurring_due', 'invoice_recurring_created', 'invoice_recurring_failed', 'invoice_recurring_completed', 'expense_payable_overdue', 'expense_recurring_due', 'expense_to_confirm', 'expense_recurring_failed', 'project_health', 'payment_ready', 'client_ask_answered', 'well_done_received'] as const
/** `update_published` and `version_published` are no longer created since v0.48.0 (one `portal_published` per publication). */
export const CLIENT_NOTIFICATION_KINDS = ['portal_published', 'portal_reminder', 'update_published', 'version_published', 'request_reply'] as const
export const NOTIFICATION_KINDS = [...TEAM_NOTIFICATION_KINDS, ...CLIENT_NOTIFICATION_KINDS] as const
export const notifications = pgTable('notifications', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  kind: text('kind', { enum: NOTIFICATION_KINDS }).notNull(),
  title: text('title').notNull(),
  resourceType: text('resource_type').notNull(),
  resourceId: text('resource_id').notNull(),
  /** App path to open (relative, e.g. `/projects/<id>`). */
  path: text('path').notNull(),
  /** Of a client's notice: the project it is about. It shows only while they can still see that project. */
  projectId: uuid('project_id'),
  /** Makes scheduled notifications idempotent (one digest per day, one alert per session). */
  dedupeKey: text('dedupe_key'),
  /** Whoever did it (v0.45.0): a person, an agent or a client user; null = the installation itself (a schedule, a rule). */
  actorId: text('actor_id').references(() => user.id, { onDelete: 'set null' }),
  readAt: ts('read_at'),
  createdAt: ts('created_at').notNull().defaultNow(),
}, t => [
  index('notifications_user').on(t.userId, t.createdAt),
  uniqueIndex('notifications_dedupe').on(t.userId, t.kind, t.dedupeKey).where(sql`dedupe_key IS NOT NULL`),
])

/** Kinds not mailed unless the person turns them on: nothing in them waits for an answer. */
export const EMAIL_OFF_KINDS = ['well_done_received'] as const satisfies readonly (typeof TEAM_NOTIFICATION_KINDS[number])[]

/** Per person and kind; absent row = defaults (in-app always, email and push by kind). */
export const notificationPreferences = pgTable('notification_preferences', {
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  kind: text('kind', { enum: NOTIFICATION_KINDS }).notNull(),
  email: boolean('email').notNull(),
  /** Push for this kind (installable-app 06); null = the kind's default (`PUSH_DEFAULT_KINDS`). */
  push: boolean('push'),
  ...stamps(),
}, t => [primaryKey({ columns: [t.userId, t.kind] })])

// Web Push (installable-app 06, v0.25.0). Team only; off without VAPID keys.
/** Kinds pushed unless the person turns them off: the ones that ask for action. Every other team kind is off by default. */
export const PUSH_DEFAULT_KINDS = ['task_assigned', 'client_comment', 'client_request', 'client_request_reply', 'version_approved', 'version_changes_requested', 'proposal_received', 'agent_message', 'long_session', 'expense_payable_overdue', 'expense_recurring_due', 'expense_to_confirm', 'project_health', 'client_ask_answered'] as const satisfies readonly (typeof TEAM_NOTIFICATION_KINDS[number])[]

/**
 * One browser or installed app of a person. `endpoint` is a credential (whoever knows it can push to the device):
 * never in logs, responses or exports. Tied to the session that created it: signing out or revoking it removes the row.
 */
export const pushSubscriptions = pgTable('push_subscriptions', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  sessionId: text('session_id').notNull().references(() => session.id, { onDelete: 'cascade' }),
  endpoint: text('endpoint').notNull().unique(),
  p256dh: text('p256dh').notNull(),
  auth: text('auth').notNull(),
  /** What the person sees in «Els meus dispositius» (e.g. «Safari · iPhone»). */
  label: text('label'),
  lastSuccessAt: ts('last_success_at'),
  /** Status or error code of the last failed delivery; never the endpoint. */
  lastError: text('last_error'),
  ...stamps(),
}, t => [index('push_subscriptions_user').on(t.userId)])

/** Queued pushes: written with the notification, sent later by the outbox worker (best effort, retried, expiring). */
export const pushOutbox = pgTable('push_outbox', {
  id: uuid('id').primaryKey().defaultRandom(),
  notificationId: uuid('notification_id').notNull().references(() => notifications.id, { onDelete: 'cascade' }),
  subscriptionId: uuid('subscription_id').notNull().references(() => pushSubscriptions.id, { onDelete: 'cascade' }),
  /** `gone`: the push service answered 404 or 410 and the subscription was removed. */
  status: text('status', { enum: ['pending', 'sent', 'failed', 'gone'] }).notNull().default('pending'),
  attempts: integer('attempts').notNull().default(0),
  nextAttemptAt: ts('next_attempt_at').notNull().defaultNow(),
  /** Past this instant the push is not worth sending (24 h; 1 h for a long session). */
  expiresAt: ts('expires_at').notNull(),
  lastError: text('last_error'),
  sentAt: ts('sent_at'),
  ...stamps(),
}, t => [index('push_outbox_pending').on(t.status, t.nextAttemptAt)])

export const auditEvents = pgTable('audit_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  actorId: text('actor_id').references(() => user.id),
  tokenId: uuid('token_id').references(() => apiTokens.id),
  action: text('action').notNull(),
  resourceType: text('resource_type').notNull(),
  resourceId: text('resource_id').notNull(),
  changes: jsonb('changes'),
  at: ts('at').notNull().defaultNow(),
})

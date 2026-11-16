// Automations (v0.9.0, automatitzacions): rules "when X happens, do Y" that run as their creator. Events are written in
// the same transaction as the change that causes them (an outbox); a worker matches them against enabled rules and
// runs each rule at most once per event. Nothing an automation does emits events (no chaining).
import { sql } from 'drizzle-orm'
import { check, index, integer, jsonb, pgTable, primaryKey, text, unique, uuid } from 'drizzle-orm/pg-core'
import { user } from './auth'
import { stamps, ts } from './columns'
import { projects } from './work'

export const AUTOMATION_SCOPES = ['project', 'installation'] as const
export const AUTOMATION_STATUSES = ['disabled', 'enabled', 'paused', 'archived'] as const
export const AUTOMATION_RUN_STATUSES = ['pending', 'running', 'succeeded', 'failed', 'throttled'] as const

export interface AutomationTrigger { type: string, params?: Record<string, unknown> }
export interface AutomationCondition { field: string, op: 'in' | 'not_in', values: (string | null)[] }
export interface AutomationAction { kind: string, [param: string]: unknown }
export interface AutomationStep {
  kind: string
  status: 'done' | 'failed' | 'skipped'
  /** Id of what the action created or changed (task id, notification count…). */
  result?: string | number | null
  code?: string
}

export const automationRules = pgTable('automation_rules', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  description: text('description'),
  scope: text('scope', { enum: AUTOMATION_SCOPES }).notNull(),
  projectId: uuid('project_id').references(() => projects.id),
  /** The rule runs as this person, with their permissions read again on every run. */
  createdBy: text('created_by').notNull().references(() => user.id),
  status: text('status', { enum: AUTOMATION_STATUSES }).notNull().default('disabled'),
  pausedReason: text('paused_reason'),
  trigger: jsonb('trigger').$type<AutomationTrigger>().notNull(),
  conditions: jsonb('conditions').$type<AutomationCondition[]>().notNull(),
  actions: jsonb('actions').$type<AutomationAction[]>().notNull(),
  consecutiveFailures: integer('consecutive_failures').notNull().default(0),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  index('automation_rules_trigger').on(sql`(${t.trigger}->>'type')`, t.status),
  index('automation_rules_project').on(t.projectId),
  check('automation_rules_scope', sql`${t.scope} in ('project', 'installation') and (${t.scope} = 'project') = (${t.projectId} is not null)`),
  check('automation_rules_status', sql`${t.status} in ('disabled', 'enabled', 'paused', 'archived')`),
  check('automation_rules_paused_reason', sql`(${t.status} = 'paused') = (${t.pausedReason} is not null)`),
])

/** The outbox: one row per event, written inside the transaction of the change. `data` holds only catalogue fields. */
export const automationEvents = pgTable('automation_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  type: text('type').notNull(),
  occurredAt: ts('occurred_at').notNull().defaultNow(),
  actorId: text('actor_id').references(() => user.id),
  actorKind: text('actor_kind', { enum: ['person', 'agent', 'client'] }).notNull(),
  projectId: uuid('project_id').references(() => projects.id),
  clientId: uuid('client_id'),
  data: jsonb('data').$type<Record<string, unknown>>().notNull(),
  processedAt: ts('processed_at'),
}, t => [
  index('automation_events_pending').on(t.occurredAt).where(sql`processed_at is null`),
  index('automation_events_type').on(t.type, t.occurredAt),
])

export const automationRuns = pgTable('automation_runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  ruleId: uuid('rule_id').notNull().references(() => automationRules.id),
  eventId: uuid('event_id').notNull(),
  eventType: text('event_type').notNull(),
  ruleVersion: integer('rule_version').notNull(),
  status: text('status', { enum: AUTOMATION_RUN_STATUSES }).notNull().default('pending'),
  failedStep: integer('failed_step'),
  errorCode: text('error_code'),
  steps: jsonb('steps').$type<AutomationStep[]>().notNull().default([]),
  createdAt: ts('created_at').notNull().defaultNow(),
  startedAt: ts('started_at'),
  finishedAt: ts('finished_at'),
}, t => [
  unique('automation_runs_once').on(t.ruleId, t.eventId),
  index('automation_runs_rule').on(t.ruleId, t.createdAt),
  index('automation_runs_pending').on(t.createdAt).where(sql`status = 'pending'`),
  check('automation_runs_status', sql`${t.status} in ('pending', 'running', 'succeeded', 'failed', 'throttled')`),
])

// ---- signed webhooks (automatitzacions 06): destinations are added by admins; secrets only exist encrypted.
export const WEBHOOK_STATUSES = ['enabled', 'disabled', 'archived'] as const
export const webhookDestinations = pgTable('webhook_destinations', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  url: text('url').notNull(),
  status: text('status', { enum: WEBHOOK_STATUSES }).notNull().default('enabled'),
  /** `gone` (410), `failing` (3 days of failures) or `manual`. */
  disabledReason: text('disabled_reason'),
  /** Standard Webhooks signing secret (`whsec_…`), encrypted. During a rotation the previous one signs too for 7 days. */
  secretEnc: text('secret_enc').notNull(),
  previousSecretEnc: text('previous_secret_enc'),
  previousSecretExpiresAt: ts('previous_secret_expires_at'),
  /** Optional extra header for receivers that cannot check an HMAC (n8n, Zapier, Make). The value is encrypted. */
  headerName: text('header_name'),
  headerValueEnc: text('header_value_enc'),
  /** First failure of the current failing streak; null after any success. */
  failingSince: ts('failing_since'),
  createdBy: text('created_by').notNull().references(() => user.id),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  check('webhook_destinations_status', sql`${t.status} in ('enabled', 'disabled', 'archived')`),
  check('webhook_destinations_header', sql`(${t.headerName} is null) = (${t.headerValueEnc} is null)`),
])

export const WEBHOOK_DELIVERY_STATUSES = ['pending', 'delivered', 'failed'] as const
/** One message to one destination; retried with backoff. Never stores response bodies or headers. */
export const webhookDeliveries = pgTable('webhook_deliveries', {
  id: uuid('id').primaryKey().defaultRandom(),
  destinationId: uuid('destination_id').notNull().references(() => webhookDestinations.id),
  eventId: uuid('event_id'),
  ruleId: uuid('rule_id').references(() => automationRules.id),
  type: text('type').notNull(),
  /** The exact JSON body sent (catalogue fields only), so every retry signs the same bytes. */
  payload: text('payload').notNull(),
  status: text('status', { enum: WEBHOOK_DELIVERY_STATUSES }).notNull().default('pending'),
  attempts: integer('attempts').notNull().default(0),
  nextAttemptAt: ts('next_attempt_at').notNull().defaultNow(),
  lastStatusCode: integer('last_status_code'),
  lastErrorCode: text('last_error_code'),
  lastDurationMs: integer('last_duration_ms'),
  deliveredAt: ts('delivered_at'),
  createdAt: ts('created_at').notNull().defaultNow(),
}, t => [
  index('webhook_deliveries_pending').on(t.nextAttemptAt).where(sql`status = 'pending'`),
  index('webhook_deliveries_destination').on(t.destinationId, t.createdAt),
  check('webhook_deliveries_status', sql`${t.status} in ('pending', 'delivered', 'failed')`),
])

/** Keeps scheduled, due-date and threshold triggers from firing twice (`schedule:…`, `due:…`, `threshold:…`). */
export const automationMarks = pgTable('automation_marks', {
  ruleId: uuid('rule_id').notNull().references(() => automationRules.id),
  key: text('key').notNull(),
  createdAt: ts('created_at').notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.ruleId, t.key] })])

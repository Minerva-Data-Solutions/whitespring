// Assistant chat (v0.21.0, agent-chat): a person talks to a model that acts in Whitespring as them, through the same
// /api/v1 routes. Threads are private to their owner (404 for anyone else, admins included). Usage keeps counts only,
// never text. Optional: nothing here is used unless the admin turns the assistant on.
import { sql } from 'drizzle-orm'
import { boolean, check, date, index, integer, jsonb, numeric, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { user } from './auth'
import { stamps, ts } from './columns'

export const ASSISTANT_VIAS = ['api', 'codex'] as const
export type AssistantVia = typeof ASSISTANT_VIAS[number]
export const ASSISTANT_CONTEXT_TYPES = ['project', 'client', 'task', 'goal'] as const
export const ASSISTANT_ACTION_STATUSES = ['pending', 'executing', 'confirmed', 'rejected', 'expired', 'failed'] as const

/** Installation switch and limits (single row, id = 1; absent = defaults: off). Admin only. */
export const assistantSettings = pgTable('assistant_settings', {
  id: integer('id').primaryKey().default(1),
  enabled: boolean('enabled').notNull().default(false),
  codexEnabled: boolean('codex_enabled').notNull().default(false),
  /** Monthly cap for the whole installation, in AI_PRICE_CURRENCY (or tokens when no prices are set); null = none. */
  monthlyLimit: numeric('monthly_limit', { precision: 14, scale: 6 }),
  personLimit: numeric('person_limit', { precision: 14, scale: 6 }),
  /** Threads without activity for longer are deleted at night; null = kept until the person deletes them. */
  retentionDays: integer('retention_days'),
  noticeAcceptedAt: ts('notice_accepted_at'),
  noticeAcceptedBy: text('notice_accepted_by').references(() => user.id),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  check('assistant_settings_singleton', sql`${t.id} = 1`),
  check('assistant_settings_limits', sql`(${t.monthlyLimit} is null or ${t.monthlyLimit} >= 0) and (${t.personLimit} is null or ${t.personLimit} >= 0)`),
  check('assistant_settings_retention', sql`${t.retentionDays} is null or ${t.retentionDays} between 1 and 3650`),
])

export const assistantThreads = pgTable('assistant_threads', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  via: text('via', { enum: ASSISTANT_VIAS }).notNull().default('api'),
  contextType: text('context_type', { enum: ASSISTANT_CONTEXT_TYPES }),
  contextId: uuid('context_id'),
  /** v0.21.0 tool groups (loadToolset); kept for old threads, no longer written. */
  toolsets: text('toolsets').array().notNull().default(sql`'{}'::text[]`),
  /** Tools the model found with searchTools (v0.22.0), newest last, at most MAX_EXTRA. */
  extraTools: text('extra_tools').array().notNull().default(sql`'{}'::text[]`),
  archivedAt: ts('archived_at'),
  lastActivityAt: ts('last_activity_at').notNull().defaultNow(),
  /** A turn is running until then: one turn per thread at a time (claimed atomically, released at the end). */
  turnUntil: ts('turn_until'),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  index('assistant_threads_user').on(t.userId, t.lastActivityAt),
  check('assistant_threads_context', sql`(${t.contextType} is null) = (${t.contextId} is null)`),
])

export const assistantMessages = pgTable('assistant_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  threadId: uuid('thread_id').notNull().references(() => assistantThreads.id, { onDelete: 'cascade' }),
  seq: integer('seq').notNull(),
  role: text('role', { enum: ['user', 'assistant', 'tool'] }).notNull(),
  /** `transcript`: a pasted meeting transcript or notes (v0.22.0); only in this private thread. */
  kind: text('kind', { enum: ['text', 'transcript'] }).notNull().default('text'),
  content: text('content').notNull().default(''),
  /** Tool lines: the operation, how it ended and what it touched (the resource the person can open). */
  toolName: text('tool_name'),
  toolStatus: text('tool_status'),
  resourceType: text('resource_type'),
  resourceId: text('resource_id'),
  /** What the model saw for this tool call (the route's JSON answer, trimmed): needed to continue the thread. */
  toolCallId: text('tool_call_id'),
  toolArgs: jsonb('tool_args'),
  toolOutput: text('tool_output'),
  tokensIn: integer('tokens_in'),
  tokensOut: integer('tokens_out'),
  /** Idempotency-Key of the request that sent a user message: a retry never runs the turn twice. */
  idempotencyKey: text('idempotency_key'),
  createdAt: ts('created_at').notNull().defaultNow(),
}, t => [
  uniqueIndex('assistant_messages_seq').on(t.threadId, t.seq),
  uniqueIndex('assistant_messages_key').on(t.threadId, t.idempotencyKey).where(sql`${t.idempotencyKey} is not null`),
])

/** Something the model asked for that waits for the person: a destructive call, or a proposal it created. */
export const assistantActions = pgTable('assistant_actions', {
  id: uuid('id').primaryKey().defaultRandom(),
  threadId: uuid('thread_id').notNull().references(() => assistantThreads.id, { onDelete: 'cascade' }),
  messageId: uuid('message_id').references(() => assistantMessages.id, { onDelete: 'set null' }),
  /** The model's tool call: its answer in the thread is updated when the person decides. */
  toolCallId: text('tool_call_id').notNull(),
  operation: text('operation').notNull(),
  args: jsonb('args').$type<Record<string, unknown>>().notNull(),
  kind: text('kind', { enum: ['destructive', 'approval'] }).notNull(),
  proposalId: uuid('proposal_id'),
  status: text('status', { enum: ASSISTANT_ACTION_STATUSES }).notNull().default('pending'),
  /** Route answer once confirmed, or the error code if it failed. */
  result: jsonb('result'),
  decidedAt: ts('decided_at'),
  expiresAt: ts('expires_at').notNull(),
  createdAt: ts('created_at').notNull().defaultNow(),
}, t => [
  index('assistant_actions_thread').on(t.threadId, t.createdAt),
  check('assistant_actions_approval', sql`(${t.kind} = 'approval') = (${t.proposalId} is not null)`),
])

/**
 * Monthly counts per person: turns, tokens and cost. Never text. `cost` is the known part (turns that had prices);
 * tokens of turns without prices are kept apart, so the cost shows as unknown (never 0) while they exist and the money
 * limits can still count them once prices are set.
 */
export const assistantUsage = pgTable('assistant_usage', {
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  month: date('month').notNull(),
  turns: integer('turns').notNull().default(0),
  tokensIn: integer('tokens_in').notNull().default(0),
  tokensOut: integer('tokens_out').notNull().default(0),
  cost: numeric('cost', { precision: 14, scale: 6 }).notNull().default('0'),
  unpricedTokensIn: integer('unpriced_tokens_in').notNull().default(0),
  unpricedTokensOut: integer('unpriced_tokens_out').notNull().default(0),
  ...stamps(),
}, t => [
  uniqueIndex('assistant_usage_person_month').on(t.userId, t.month),
  check('assistant_usage_month', sql`extract(day from ${t.month}) = 1`),
])

/** A person's own ChatGPT login for Codex (via 2), encrypted with ENCRYPTION_KEY. Never shared, never shown. */
export const assistantCodexCredentials = pgTable('assistant_codex_credentials', {
  userId: text('user_id').primaryKey().references(() => user.id, { onDelete: 'cascade' }),
  kind: text('kind', { enum: ['device', 'access_token'] }).notNull(),
  secret: text('secret').notNull(),
  connectedAt: ts('connected_at').notNull().defaultNow(),
  lastErrorCode: text('last_error_code'),
  ...stamps(),
})

// ---- v0.22.0 (assistant-transcripts): changes taken from a pasted transcript, reviewed before anything runs.
export const CHANGE_KINDS = ['meeting', 'note', 'stage', 'nextStep', 'plannedProject', 'task', 'quickItem'] as const
export type ChangeKind = typeof CHANGE_KINDS[number]

export const assistantChangeSets = pgTable('assistant_change_sets', {
  id: uuid('id').primaryKey().defaultRandom(),
  threadId: uuid('thread_id').notNull().references(() => assistantThreads.id, { onDelete: 'cascade' }),
  messageId: uuid('message_id').references(() => assistantMessages.id, { onDelete: 'set null' }),
  status: text('status', { enum: ['open', 'applying', 'applied', 'partial', 'discarded'] }).notNull().default('open'),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [index('assistant_change_sets_thread').on(t.threadId, t.createdAt)])

export const assistantChangeItems = pgTable('assistant_change_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  changeSetId: uuid('change_set_id').notNull().references(() => assistantChangeSets.id, { onDelete: 'cascade' }),
  position: integer('position').notNull(),
  kind: text('kind', { enum: CHANGE_KINDS }).notNull(),
  /** What the model extracted (titles, dates, amount, names): edited by the person; the route arguments are built from it. */
  draft: jsonb('draft').$type<Record<string, unknown>>().notNull(),
  /** The literal sentence of the transcript that justifies it (checked against the text). */
  quote: text('quote').notNull(),
  groupKey: text('group_key'),
  targetType: text('target_type', { enum: ['client', 'project', 'none'] }).notNull(),
  targetId: uuid('target_id'),
  /** When the record is not certain: up to 5 the person can see, to choose from. */
  candidates: jsonb('candidates').$type<{ id: string, label: string }[]>().notNull().default(sql`'[]'::jsonb`),
  /** The value before (e.g. the client's current stage), read as the person. */
  current: jsonb('current'),
  selected: boolean('selected').notNull(),
  status: text('status', { enum: ['pending', 'applied', 'failed', 'skipped'] }).notNull().default('pending'),
  result: jsonb('result'),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [uniqueIndex('assistant_change_items_position').on(t.changeSetId, t.position)])

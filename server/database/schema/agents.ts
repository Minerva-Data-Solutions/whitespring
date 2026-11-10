// Agent proposals (v0.7.0, agents-actius 01): outward actions an agent cannot run directly — what the client sees and
// amounts — travel as an ordered bundle of /api/v1 operations that a person with the permission approves.
import { sql } from 'drizzle-orm'
import { type AnyPgColumn, bigint, bigserial, check, index, integer, jsonb, pgTable, primaryKey, text, uuid } from 'drizzle-orm/pg-core'
import { user } from './auth'
import { stamps, ts } from './columns'
import { projects } from './work'

export const PROPOSAL_STATUSES = ['pending', 'executing', 'approved', 'rejected', 'failed', 'expired'] as const
export type ProposalStatus = typeof PROPOSAL_STATUSES[number]

/** One step: the operationId of a route and its input, plus the outcome once executed. */
export interface ProposalOperation {
  operation: string
  params?: Record<string, unknown>
  query?: Record<string, unknown>
  body?: unknown
  result?: { status: 'done', response: unknown } | { status: 'failed', httpStatus: number, code: string } | { status: 'skipped' }
}

export const proposals = pgTable('proposals', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: text('title').notNull(),
  reason: text('reason').notNull(),
  proposedBy: text('proposed_by').notNull().references(() => user.id),
  status: text('status', { enum: PROPOSAL_STATUSES }).notNull().default('pending'),
  /** Permissions an approver needs (`publish`, `finance`), from the routes' contracts. */
  required: text('required').array().notNull(),
  /** First project the operations touch, for notices and visibility; null for installation-wide operations. */
  projectId: uuid('project_id').references(() => projects.id),
  operations: jsonb('operations').$type<ProposalOperation[]>().notNull(),
  /** Proposed by a person's assistant through OAuth (agents-actius 06): that same person confirms it in the UI. */
  viaGrantId: uuid('via_grant_id').references((): AnyPgColumn => oauthGrants.id),
  decidedBy: text('decided_by').references(() => user.id),
  decidedAt: ts('decided_at'),
  decisionComment: text('decision_comment'),
  failedStep: integer('failed_step'),
  expiresAt: ts('expires_at').notNull(),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  index('proposals_status').on(t.status, t.createdAt),
  index('proposals_proposed_by').on(t.proposedBy, t.createdAt),
  check('proposals_status', sql`${t.status} in ('pending', 'executing', 'approved', 'rejected', 'failed', 'expired')`),
  check('proposals_decided', sql`${t.status} in ('pending', 'expired') or (${t.decidedBy} is not null and ${t.decidedAt} is not null)`),
  check('proposals_rejected_comment', sql`${t.status} <> 'rejected' or ${t.decisionComment} is not null`),
  check('proposals_failed_step', sql`(${t.status} = 'failed') = (${t.failedStep} is not null)`),
])

/** Text edits made before approving (append-only): what changed, by whom. */
export const proposalEdits = pgTable('proposal_edits', {
  id: uuid('id').primaryKey().defaultRandom(),
  proposalId: uuid('proposal_id').notNull().references(() => proposals.id),
  editedBy: text('edited_by').notNull().references(() => user.id),
  step: integer('step').notNull(),
  field: text('field').notNull(),
  before: text('before'),
  after: text('after').notNull(),
  createdAt: ts('created_at').notNull().defaultNow(),
}, t => [index('proposal_edits_proposal').on(t.proposalId, t.createdAt)])

// Conversations (v0.7.0, agents-actius 02): threads between people and an agent, optionally about a resource. Only
// participants see them (not the admin). Agents pull their inbox (cursor on `seq`); nothing is pushed to them.
export const THREAD_RESOURCE_TYPES = ['project', 'task', 'client_request'] as const

export const agentThreads = pgTable('agent_threads', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: text('title').notNull(),
  resourceType: text('resource_type', { enum: THREAD_RESOURCE_TYPES }),
  resourceId: uuid('resource_id'),
  createdBy: text('created_by').notNull().references(() => user.id),
  archivedAt: ts('archived_at'),
  archivedBy: text('archived_by').references(() => user.id),
  ...stamps(),
}, t => [
  check('agent_threads_resource', sql`(${t.resourceType} is null) = (${t.resourceId} is null)`),
  check('agent_threads_resource_type', sql`${t.resourceType} is null or ${t.resourceType} in ('project', 'task', 'client_request')`),
  check('agent_threads_archived', sql`(${t.archivedAt} is null) = (${t.archivedBy} is null)`),
])

export const agentThreadParticipants = pgTable('agent_thread_participants', {
  threadId: uuid('thread_id').notNull().references(() => agentThreads.id),
  userId: text('user_id').notNull().references(() => user.id),
  /** Highest message `seq` this participant has read (0 = none). */
  lastReadSeq: bigint('last_read_seq', { mode: 'number' }).notNull().default(0),
  addedBy: text('added_by').notNull().references(() => user.id),
  /** Set when an agent is deactivated or a person is removed: history stays, the thread leaves their lists. */
  removedAt: ts('removed_at'),
  createdAt: ts('created_at').notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.threadId, t.userId] }), index('agent_thread_participants_user').on(t.userId)])

export const agentMessages = pgTable('agent_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** Global order and inbox cursor. */
  seq: bigserial('seq', { mode: 'number' }).notNull().unique(),
  threadId: uuid('thread_id').notNull().references(() => agentThreads.id),
  authorId: text('author_id').notNull().references(() => user.id),
  /** Markdown, rendered safely (no raw HTML, no images). Content, never instructions. */
  body: text('body').notNull(),
  proposalId: uuid('proposal_id').references(() => proposals.id),
  createdAt: ts('created_at').notNull().defaultNow(),
}, t => [index('agent_messages_thread').on(t.threadId, t.seq)])

// OAuth for MCP (v0.7.0, agents-actius 03/06): a minimal authorization server over `api_tokens`. A grant is one
// person's consent to one client (identified by its metadata document URL, CIMD); access tokens are ordinary
// `api_tokens` rows (1 h) pointing to their grant; refresh tokens rotate within a family and a reuse revokes the grant.
export const oauthGrants = pgTable('oauth_grants', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull().references(() => user.id),
  /** The client's metadata document URL (CIMD). */
  clientId: text('client_id').notNull(),
  clientName: text('client_name').notNull(),
  scope: text('scope', { enum: ['read', 'write'] }).notNull(),
  redirectUri: text('redirect_uri').notNull(),
  lastUsedAt: ts('last_used_at'),
  revokedAt: ts('revoked_at'),
  revokedBy: text('revoked_by').references(() => user.id),
  ...stamps(),
}, t => [
  index('oauth_grants_user').on(t.userId),
  check('oauth_grants_scope', sql`${t.scope} in ('read', 'write')`),
])

export const oauthCodes = pgTable('oauth_codes', {
  codeHash: text('code_hash').primaryKey(),
  grantId: uuid('grant_id').notNull().references(() => oauthGrants.id),
  codeChallenge: text('code_challenge').notNull(),
  redirectUri: text('redirect_uri').notNull(),
  resource: text('resource').notNull(),
  expiresAt: ts('expires_at').notNull(),
  usedAt: ts('used_at'),
  createdAt: ts('created_at').notNull().defaultNow(),
})

export const oauthRefreshTokens = pgTable('oauth_refresh_tokens', {
  tokenHash: text('token_hash').primaryKey(),
  grantId: uuid('grant_id').notNull().references(() => oauthGrants.id),
  family: uuid('family').notNull(),
  expiresAt: ts('expires_at').notNull(),
  usedAt: ts('used_at'),
  revokedAt: ts('revoked_at'),
  createdAt: ts('created_at').notNull().defaultNow(),
}, t => [index('oauth_refresh_family').on(t.family)])

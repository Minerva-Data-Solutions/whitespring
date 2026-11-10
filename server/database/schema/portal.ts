// Client portal access (v0.3.0). A client user belongs to one client account (MVP). Revoking keeps the row.
import { sql } from 'drizzle-orm'
import { boolean, char, check, index, integer, pgTable, primaryKey, text, unique, uuid } from 'drizzle-orm/pg-core'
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

/** Deliverables of a project (v0.3.0, OR-7). Archived, never deleted. */
export const deliverables = pgTable('deliverables', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id),
  title: text('title').notNull(),
  /** Internal description; the portal shows only the title and published versions. */
  description: text('description'),
  archivedAt: ts('archived_at'),
  createdBy: text('created_by').notNull().references(() => user.id),
  ...stamps(),
}, t => [index('deliverables_project').on(t.projectId)])

/** Numbered versions: draft → published → withdrawn. A published version is immutable. */
export const deliverableVersions = pgTable('deliverable_versions', {
  id: uuid('id').primaryKey().defaultRandom(),
  deliverableId: uuid('deliverable_id').notNull().references(() => deliverables.id),
  number: integer('number').notNull(),
  /** Markdown note for the client, published with the version. */
  note: text('note'),
  status: text('status', { enum: ['draft', 'published', 'withdrawn'] }).notNull().default('draft'),
  authorId: text('author_id').notNull().references(() => user.id),
  publishedAt: ts('published_at'),
  publishedBy: text('published_by').references(() => user.id),
  withdrawnAt: ts('withdrawn_at'),
  withdrawnBy: text('withdrawn_by').references(() => user.id),
  ...stamps(),
}, t => [
  unique('deliverable_versions_number').on(t.deliverableId, t.number),
  check('deliverable_versions_status', sql`${t.status} in ('draft', 'published', 'withdrawn')`),
])

/** Uploaded files: bytes on the private volume under a generated key, never served statically. */
export const files = pgTable('files', {
  id: uuid('id').primaryKey().defaultRandom(),
  storageKey: text('storage_key').notNull().unique(),
  originalName: text('original_name').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  sha256: char('sha256', { length: 64 }).notNull(),
  ownerType: text('owner_type', { enum: ['deliverable_version'] }).notNull(),
  ownerId: uuid('owner_id').notNull(),
  createdBy: text('created_by').notNull().references(() => user.id),
  ...stamps(),
}, t => [index('files_owner').on(t.ownerType, t.ownerId)])

/**
 * Comments on deliverables with two separate audiences (v0.3.0, OR-8). Append-only: a trigger in migration 0009
 * refuses any UPDATE, so a comment can never move from `internal` to `client` (or change its text).
 */
export const comments = pgTable('comments', {
  id: uuid('id').primaryKey().defaultRandom(),
  resourceType: text('resource_type', { enum: ['deliverable'] }).notNull(),
  resourceId: uuid('resource_id').notNull(),
  audience: text('audience', { enum: ['internal', 'client'] }).notNull(),
  authorId: text('author_id').notNull().references(() => user.id),
  body: text('body').notNull(),
  createdAt: ts('created_at').notNull().defaultNow(),
}, t => [
  index('comments_resource').on(t.resourceType, t.resourceId, t.createdAt),
  check('comments_audience', sql`${t.audience} in ('internal', 'client')`),
])

/**
 * A client's decision on a published deliverable version (v0.6.0, portal-client 01). Append-only history: the
 * current state of a version is its latest row (none = pending). Not a legal signature. A trigger in migration 0016
 * refuses UPDATE and DELETE, like comments.
 */
export const versionDecisions = pgTable('version_decisions', {
  id: uuid('id').primaryKey().defaultRandom(),
  versionId: uuid('version_id').notNull().references(() => deliverableVersions.id),
  decision: text('decision', { enum: ['approved', 'changes_requested'] }).notNull(),
  /** The comment written with the decision (client thread of the deliverable); required for changes_requested. */
  commentId: uuid('comment_id').references(() => comments.id),
  decidedBy: text('decided_by').notNull().references(() => user.id),
  decidedAt: ts('decided_at').notNull().defaultNow(),
}, t => [
  index('version_decisions_version').on(t.versionId, t.decidedAt),
  check('version_decisions_decision', sql`${t.decision} in ('approved', 'changes_requested')`),
  check('version_decisions_comment', sql`${t.decision} = 'approved' or ${t.commentId} is not null`),
])

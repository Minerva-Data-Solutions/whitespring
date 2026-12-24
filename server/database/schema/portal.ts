// Client portal access (v0.3.0). A client user belongs to one client account (MVP). Revoking keeps the row.
import { sql } from 'drizzle-orm'
import { boolean, char, check, date, index, integer, jsonb, pgTable, primaryKey, text, unique, uniqueIndex, uuid, type AnyPgColumn } from 'drizzle-orm/pg-core'
import { user } from './auth'
import { stamps, ts } from './columns'
import { clientAccounts, projects, tasks } from './work'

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
  /** A website instead of a file (never both: the service checks it, the file lives in `files`). */
  url: text('url'),
  approvalRequested: boolean('approval_requested').notNull().default(true),
  /** By when the client is asked to answer. */
  dueDate: date('due_date'),
  /** Optimistic lock of a draft, and what the publication review checks. */
  revision: integer('revision').notNull().default(1),
  lastRemindedAt: ts('last_reminded_at'),
  lastRemindedBy: text('last_reminded_by').references(() => user.id),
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
  check('deliverable_versions_due', sql`${t.dueDate} is null or ${t.approvalRequested}`),
])

/** Uploaded files: bytes on the private volume under a generated key, never served statically. */
export const FILE_ORIGINS = ['photo', 'scan', 'electronic_original'] as const
export type FileOrigin = typeof FILE_ORIGINS[number]

export const files = pgTable('files', {
  id: uuid('id').primaryKey().defaultRandom(),
  storageKey: text('storage_key').notNull().unique(),
  originalName: text('original_name').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  sha256: char('sha256', { length: 64 }).notNull(),
  ownerType: text('owner_type', { enum: ['deliverable_version', 'client_document', 'legal_entity_logo', 'invoice_pdf', 'quote_pdf', 'planned_project', 'expense', 'asset'] }).notNull(),
  /** Antivirus verdict at upload (portal-client 03): `clean` when clamd was configured, else `not_scanned`. Infected files are never stored. */
  /** Set for files uploaded by a client user: counts towards that client account's quota. */
  clientAccountId: uuid('client_account_id').references(() => clientAccounts.id),
  scanStatus: text('scan_status', { enum: ['clean', 'not_scanned'] }).notNull().default('not_scanned'),
  ownerId: uuid('owner_id').notNull(),
  createdBy: text('created_by').notNull().references(() => user.id),
  /**
   * How an expense's receipt was obtained (accounting-expenses OR-4): `photo` (a working copy: keep the paper), `scan`
   * or `electronic_original` (the file as received, stored byte for byte). Null for every other kind of file.
   */
  origin: text('origin', { enum: FILE_ORIGINS }),
  /** Detached from its owner (an expense's receipt withdrawn): the row and the bytes stay, audited. */
  detachedAt: ts('detached_at'),
  detachedBy: text('detached_by').references(() => user.id),
  ...stamps(),
}, t => [
  index('files_owner').on(t.ownerType, t.ownerId),
  check('files_scan_status', sql`${t.scanStatus} in ('clean', 'not_scanned')`),
  check('files_origin', sql`${t.origin} in ('photo', 'scan', 'electronic_original')`),
  check('files_detached', sql`(${t.detachedAt} is null) = (${t.detachedBy} is null)`),
])

/**
 * Comments on deliverables with two separate audiences (v0.3.0, OR-8). Append-only: a trigger in migration 0009
 * refuses any UPDATE, so a comment can never move from `internal` to `client` (or change its text).
 */
export const comments = pgTable('comments', {
  id: uuid('id').primaryKey().defaultRandom(),
  resourceType: text('resource_type', { enum: ['deliverable', 'client_request'] }).notNull(),
  resourceId: uuid('resource_id').notNull(),
  audience: text('audience', { enum: ['internal', 'client'] }).notNull(),
  authorId: text('author_id').notNull().references(() => user.id),
  body: text('body').notNull(),
  // The app's clock, like the publications and closings a thread is put in order with.
  createdAt: ts('created_at').notNull().defaultNow().$defaultFn(() => new Date()),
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
  // The app's clock, as in `comments`: the thread puts both in order.
  decidedAt: ts('decided_at').notNull().defaultNow().$defaultFn(() => new Date()),
}, t => [
  index('version_decisions_version').on(t.versionId, t.decidedAt),
  check('version_decisions_decision', sql`${t.decision} in ('approved', 'changes_requested')`),
  check('version_decisions_comment', sql`${t.decision} = 'approved' or ${t.commentId} is not null`),
])

export const REQUEST_KINDS = ['question', 'change', 'issue'] as const
export const REQUEST_STATUSES = ['new', 'in_progress', 'resolved', 'discarded'] as const

/**
 * A client's request on one of their projects (v0.6.0, portal-client 02): a question, a change or an issue. The team
 * moves it new → in_progress → resolved | discarded (optimistic `version`). The conversation lives in `comments`
 * (`resource_type = 'client_request'`) with the usual separate audiences.
 */
export const clientRequests = pgTable('client_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id),
  kind: text('kind', { enum: REQUEST_KINDS }).notNull(),
  title: text('title').notNull(),
  /** Markdown, rendered and sanitised on the server for the portal. */
  body: text('body').notNull(),
  status: text('status', { enum: REQUEST_STATUSES }).notNull().default('new'),
  createdBy: text('created_by').notNull().references(() => user.id),
  /** Registered by the team on the client's behalf (e.g. received by phone). */
  createdByTeam: boolean('created_by_team').notNull().default(false),
  /** Shown to the client when discarded; optional note when resolved. */
  closedReason: text('closed_reason'),
  closedAt: ts('closed_at'),
  closedBy: text('closed_by').references(() => user.id),
  version: integer('version').notNull().default(1),
  /** The closed request this one takes up again («Torna'n a parlar»), same project. */
  followsId: uuid('follows_id').references((): AnyPgColumn => clientRequests.id),
  ...stamps(),
  createdAt: ts('created_at').notNull().defaultNow().$defaultFn(() => new Date()),
}, t => [
  index('client_requests_project').on(t.projectId, t.status),
  check('client_requests_kind', sql`${t.kind} in ('question', 'change', 'issue')`),
  check('client_requests_status', sql`${t.status} in ('new', 'in_progress', 'resolved', 'discarded')`),
  check('client_requests_closed', sql`(${t.status} in ('resolved', 'discarded')) = (${t.closedAt} is not null)`),
  check('client_requests_discard_reason', sql`${t.status} <> 'discarded' or ${t.closedReason} is not null`),
])

/** Internal tasks created from (or linked to) a request. The client never sees them. */
export const clientRequestTasks = pgTable('client_request_tasks', {
  requestId: uuid('request_id').notNull().references(() => clientRequests.id),
  taskId: uuid('task_id').notNull().references(() => tasks.id),
  createdBy: text('created_by').notNull().references(() => user.id),
  createdAt: ts('created_at').notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.requestId, t.taskId] })])

/**
 * A file a client user brought to one of their projects (v0.6.0, portal-client 03): in «Documents del client» or
 * attached to a request. Born pending review; the team marks it reviewed, links it to tasks or archives it (it then
 * leaves the portal and is kept). The client may withdraw their own (archived too: archive before delete).
 */
/** Something the team asks the client for (v0.48.0): files, photos, a text or an answer. draft → published → withdrawn. */
export const ASK_KINDS = ['files', 'photos', 'text', 'answer'] as const
export type AskKind = typeof ASK_KINDS[number]

export const clientAsks = pgTable('client_asks', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id),
  kind: text('kind', { enum: ASK_KINDS }).notNull(),
  title: text('title').notNull(),
  detail: text('detail'),
  dueDate: date('due_date'),
  status: text('status', { enum: ['draft', 'published', 'withdrawn'] }).notNull().default('draft'),
  authorId: text('author_id').notNull().references(() => user.id),
  publishedAt: ts('published_at'),
  publishedBy: text('published_by').references(() => user.id),
  withdrawnAt: ts('withdrawn_at'),
  withdrawnBy: text('withdrawn_by').references(() => user.id),
  lastRemindedAt: ts('last_reminded_at'),
  lastRemindedBy: text('last_reminded_by').references(() => user.id),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  index('client_asks_project').on(t.projectId, t.createdAt),
  check('client_asks_kind', sql`${t.kind} in ('files', 'photos', 'text', 'answer')`),
  check('client_asks_status', sql`${t.status} in ('draft', 'published', 'withdrawn')`),
  check('client_asks_published_has_author', sql`${t.status} = 'draft' or (${t.publishedAt} is not null and ${t.publishedBy} is not null)`),
])

/**
 * One response to an ask: a text, or a group of files (`client_documents.ask_answer_id`).
 * The team sees nothing of it until it is sent (`submittedAt`); an unsent one is deleted after a day.
 */
export const clientAskAnswers = pgTable('client_ask_answers', {
  id: uuid('id').primaryKey().defaultRandom(),
  askId: uuid('ask_id').notNull().references(() => clientAsks.id),
  body: text('body'),
  createdBy: text('created_by').notNull().references(() => user.id),
  submittedAt: ts('submitted_at'),
  withdrawnAt: ts('withdrawn_at'),
  reviewedAt: ts('reviewed_at'),
  reviewedBy: text('reviewed_by').references(() => user.id),
  ...stamps(),
}, t => [
  index('client_ask_answers_ask').on(t.askId),
  uniqueIndex('client_ask_answers_one_sent').on(t.askId).where(sql`${t.submittedAt} is not null and ${t.withdrawnAt} is null`),
  uniqueIndex('client_ask_answers_one_open').on(t.askId, t.createdBy).where(sql`${t.submittedAt} is null`),
  check('client_ask_answers_withdrawn_was_sent', sql`${t.withdrawnAt} is null or ${t.submittedAt} is not null`),
  check('client_ask_answers_reviewed_was_sent', sql`${t.reviewedAt} is null or ${t.submittedAt} is not null`),
  check('client_ask_answers_review_has_author', sql`(${t.reviewedAt} is null) = (${t.reviewedBy} is null)`),
])

export const clientDocuments = pgTable('client_documents', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id),
  requestId: uuid('request_id').references(() => clientRequests.id),
  uploadedBy: text('uploaded_by').notNull().references(() => user.id),
  reviewStatus: text('review_status', { enum: ['pending', 'reviewed'] }).notNull().default('pending'),
  reviewedBy: text('reviewed_by').references(() => user.id),
  reviewedAt: ts('reviewed_at'),
  archivedAt: ts('archived_at'),
  archivedBy: text('archived_by').references(() => user.id),
  /** The response to an ask this file is part of; null = a file the client sent on their own. */
  askAnswerId: uuid('ask_answer_id').references(() => clientAskAnswers.id),
  ...stamps(),
}, t => [
  index('client_documents_project').on(t.projectId, t.createdAt),
  index('client_documents_answer').on(t.askAnswerId),
  index('client_documents_request').on(t.requestId),
  check('client_documents_review', sql`${t.reviewStatus} in ('pending', 'reviewed')`),
  check('client_documents_reviewed_has_author', sql`${t.reviewStatus} = 'pending' or (${t.reviewedBy} is not null and ${t.reviewedAt} is not null)`),
])

export const clientDocumentTasks = pgTable('client_document_tasks', {
  documentId: uuid('document_id').notNull().references(() => clientDocuments.id),
  taskId: uuid('task_id').notNull().references(() => tasks.id),
  createdBy: text('created_by').notNull().references(() => user.id),
  createdAt: ts('created_at').notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.documentId, t.taskId] })])

/** One act of publishing on a project (v0.48.0, client-portal). Append-only: a trigger guards it. */
export const portalPublications = pgTable('portal_publications', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id),
  publishedBy: text('published_by').notNull().references(() => user.id),
  publishedAt: ts('published_at').notNull().defaultNow(),
  /** The client users who could see the project at that moment. */
  readerIds: text('reader_ids').array().notNull(),
  /** null = nobody could see it, so nobody was told. */
  notifiedAt: ts('notified_at'),
}, t => [index('portal_publications_project').on(t.projectId, t.publishedAt)])

/** What an item said when it went out and what it replaced. */
export interface PublicationSnapshot {
  /** Its place among what was published together: a mail that waits lists the titles in the same order. */
  position?: number
  title: string | null
  text: string | null
  previous: string | null
  /** «Com va»: the client status, kept with the text so a withdrawal restores both. */
  status?: string | null
  previousStatus?: string | null
  contactId?: string | null
  previousContactId?: string | null
  /** «Com va» and the contact: the publication that was on screen before this one, which withdrawing brings back. */
  previousPublicationId?: string | null
  /** File version number. */
  number?: number
  /** Milestone: shown or hidden. */
  shared?: boolean
}

/**
 * Fixed links of a project's home (client-portal OR-4): draft → published → withdrawn. A published one never changes:
 * editing it prepares another row that replaces it (`replacesId`), and publishing that one retires this one.
 */
export const projectLinks = pgTable('project_links', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id),
  title: text('title').notNull(),
  url: text('url').notNull(),
  position: integer('position').notNull(),
  status: text('status', { enum: ['draft', 'published', 'withdrawn'] }).notNull().default('draft'),
  replacesId: uuid('replaces_id').references((): AnyPgColumn => projectLinks.id),
  authorId: text('author_id').notNull().references(() => user.id),
  publishedAt: ts('published_at'),
  publishedBy: text('published_by').references(() => user.id),
  withdrawnAt: ts('withdrawn_at'),
  withdrawnBy: text('withdrawn_by').references(() => user.id),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  index('project_links_project').on(t.projectId, t.position),
  uniqueIndex('project_links_one_replacement').on(t.replacesId).where(sql`${t.status} = 'draft'`),
  check('project_links_status', sql`${t.status} in ('draft', 'published', 'withdrawn')`),
  check('project_links_published_has_author', sql`${t.status} = 'draft' or (${t.publishedAt} is not null and ${t.publishedBy} is not null)`),
])

/** What can reach the portal (services/portal/items.ts). */
export const PORTAL_KINDS = ['info', 'update', 'version', 'milestone', 'contact', 'ask', 'link'] as const
export type PortalKind = typeof PORTAL_KINDS[number]

export const portalPublicationItems = pgTable('portal_publication_items', {
  publicationId: uuid('publication_id').notNull().references(() => portalPublications.id),
  kind: text('kind', { enum: PORTAL_KINDS }).notNull(),
  resourceId: uuid('resource_id').notNull(),
  snapshot: jsonb('snapshot').$type<PublicationSnapshot>().notNull(),
}, t => [primaryKey({ columns: [t.publicationId, t.kind, t.resourceId] })])

/** Who a team reply in a client thread could reach (v0.48.0). `deliveredAt` null = saved and not delivered. */
export const commentDeliveries = pgTable('comment_deliveries', {
  commentId: uuid('comment_id').primaryKey().references(() => comments.id),
  readerIds: text('reader_ids').array().notNull(),
  deliveredAt: ts('delivered_at'),
})

/** The team set a client's thread aside («gràcies» needs no answer): handled up to that message (client-portal B2). */
export const clientThreadHandled = pgTable('client_thread_handled', {
  resourceType: text('resource_type', { enum: ['deliverable', 'client_request'] }).notNull(),
  resourceId: uuid('resource_id').notNull(),
  /** A later client message makes it the team's turn again. */
  handledThrough: ts('handled_through').notNull(),
  by: text('by').notNull().references(() => user.id),
  ...stamps(),
}, t => [
  primaryKey({ columns: [t.resourceType, t.resourceId] }),
  check('client_thread_handled_type', sql`${t.resourceType} in ('deliverable', 'client_request')`),
])

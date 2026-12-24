// Clients, projects, milestones, tasks and external references.
import { sql } from 'drizzle-orm'
import { bigint, boolean, char, check, date, foreignKey, index, integer, numeric, pgTable, primaryKey, text, unique, uuid, type AnyPgColumn } from 'drizzle-orm/pg-core'
import { PAYMENT_MOMENTS, PAYMENT_STATUSES, PHASE_TONES } from '../../../shared/utils/offer'
import { CLIENT_STAGES, LOST_REASONS } from '../../../shared/utils/pipeline'
import { user } from './auth'
import { goals } from './goals'
import { stamps, ts } from './columns'
import { legalEntities, workAreas } from './core'


export { CLIENT_STAGES, LOST_REASONS }
export const CLIENT_SOURCES = ['referral', 'website', 'social', 'event', 'other'] as const

export const clientAccounts = pgTable('client_accounts', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  legalName: text('legal_name'),
  taxId: text('tax_id'),
  email: text('email'),
  phone: text('phone'),
  locale: text('locale').notNull().default('ca'),
  status: text('status', { enum: ['active', 'inactive'] }).notNull().default('active'),
  notes: text('notes'),
  /** Own quota for files uploaded by this client's users (bytes); null = the installation default (portal-client 03). */
  fileQuotaBytes: bigint('file_quota_bytes', { mode: 'number' }),
  // Light CRM (v0.10.0, clients-pipeline 02/03): where the relationship is, who carries it, and how they found us.
  // Internal only: never in any portal projection.
  stage: text('stage', { enum: CLIENT_STAGES }).notNull().default('prospect'),
  stageChangedAt: ts('stage_changed_at').notNull().defaultNow(),
  lostReason: text('lost_reason', { enum: LOST_REASONS }),
  lostNote: text('lost_note'),
  salesOwnerId: text('sales_owner_id').references(() => user.id),
  source: text('source', { enum: CLIENT_SOURCES }),
  website: text('website'),
  // Fiscal data (v0.26.0, accounting-invoicing OR-1): who an invoice is addressed to. Internal only, never in the portal.
  addressLine1: text('address_line1'),
  addressLine2: text('address_line2'),
  postalCode: text('postal_code'),
  city: text('city'),
  region: text('region'),
  country: char('country', { length: 2 }),
  isBusiness: boolean('is_business').notNull().default(true),
  billingEmail: text('billing_email'),
  /** Days to pay; null = the issuing company's default. */
  dueDays: integer('due_days'),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  check('client_accounts_due_days', sql`${t.dueDays} is null or ${t.dueDays} between 0 and 365`),
  index('client_accounts_stage').on(t.stage),
  check('client_accounts_stage_check', sql`${t.stage} in ('prospect', 'talking', 'proposal_sent', 'active', 'on_hold', 'lost')`),
  check('client_accounts_lost_reason', sql`${t.stage} <> 'lost' or ${t.lostReason} is not null`),
])

export const clientContacts = pgTable('client_contacts', {
  id: uuid('id').primaryKey().defaultRandom(),
  clientId: uuid('client_id').notNull().references(() => clientAccounts.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  email: text('email'),
  phone: text('phone'),
  role: text('role'),
  ...stamps(),
})

/** `hour_bank` (v0.18.0, hour-bank 02): hours included each month for a fixed fee; overage at the project's hourly price. */
export const CONTRACT_TYPES = ['fixed_price', 'hourly', 'hour_bank'] as const
export type ContractType = typeof CONTRACT_TYPES[number]

export const PROJECT_STATUSES = ['draft', 'active', 'on_hold', 'completed', 'archived'] as const

/** How a task or project description renders (block-editor 02). */
export const DESCRIPTION_FORMATS = ['plain', 'markdown'] as const

/** Status as told to the client; independent from the internal project status. */
export const CLIENT_STATUSES = ['planned', 'in_progress', 'on_hold', 'in_review', 'delivered'] as const

export const projects = pgTable('projects', {
  id: uuid('id').primaryKey().defaultRandom(),
  areaId: uuid('area_id').notNull().references(() => workAreas.id),
  clientId: uuid('client_id').references(() => clientAccounts.id),
  legalEntityId: uuid('legal_entity_id').references(() => legalEntities.id),
  name: text('name').notNull(),
  description: text('description'),
  /** How `description` renders (block-editor 02): `plain` = written before v0.12.0 or copied from a field that keeps line breaks; `markdown` = CommonMark + GFM. */
  descriptionFormat: text('description_format', { enum: DESCRIPTION_FORMATS }).notNull().default('markdown'),
  status: text('status', { enum: PROJECT_STATUSES }).notNull().default('draft'),
  ownerId: text('owner_id').notNull().references(() => user.id),
  startDate: date('start_date', { mode: 'string' }),
  dueDate: date('due_date', { mode: 'string' }),
  currency: char('currency', { length: 3 }).notNull(),
  // `hourly` (us-diari 07): billed by closed, billable sessions rounded up to `billing_increment_minutes` × the
  // project's hourly price in force on each session's local start date. No agreed amount or hours budget required.
  contractType: text('contract_type', { enum: CONTRACT_TYPES }).notNull().default('fixed_price'),
  /** Hour bank (v0.18.0): the last month it covers, inclusive; null = no end. Its terms live in `hour_bank_terms`. */
  hourBankEndMonth: char('hour_bank_end_month', { length: 7 }),
  billingIncrementMinutes: integer('billing_increment_minutes').notNull().default(1),
  estimatedRemainingMinutes: integer('estimated_remaining_minutes'),
  portalEnabled: boolean('portal_enabled').notNull().default(false),
  /** The template it was created from (v0.23.0): information only, the project never follows the template. */
  templateId: uuid('template_id'),
  /** Won from an offer without preparing it yet (v0.37.0): phases and payments, no tasks; «Prepara el projecte» pending. */
  needsPreparation: boolean('needs_preparation').notNull().default(false),
  // Client-facing follow-up (v0.3.0). Drafts are private; the portal only reads the published copy (author + date).
  clientObjective: text('client_objective'),
  clientStatus: text('client_status', { enum: CLIENT_STATUSES }),
  publishedObjective: text('published_objective'),
  publishedStatus: text('published_status', { enum: CLIENT_STATUSES }),
  publishedAt: ts('published_at'),
  publishedBy: text('published_by').references(() => user.id),
  // The portal as a whole (v0.48.0, client-portal). Opened once; `portalEnabled` false afterwards means paused.
  portalOpenedAt: ts('portal_opened_at'),
  portalOpenedBy: text('portal_opened_by').references(() => user.id),
  /** Draft contact person and the published one, like «Com va» above. */
  clientContactId: text('client_contact_id').references(() => user.id),
  publishedContactId: text('published_contact_id').references(() => user.id),
  /** Who last changed each of those drafts, and a counter so a publication can tell they are still the ones reviewed. */
  clientInfoBy: text('client_info_by').references(() => user.id),
  clientContactBy: text('client_contact_by').references(() => user.id),
  clientInfoRevision: integer('client_info_revision').notNull().default(1),
  /** The publication that put on screen what the client sees of each; null = nothing to take back. */
  publishedInfoPublicationId: uuid('published_info_publication_id'),
  publishedContactPublicationId: uuid('published_contact_publication_id'),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, (t) => [
  index('projects_area_idx').on(t.areaId),
  check('projects_billing_increment', sql`${t.billingIncrementMinutes} IN (1, 6, 15, 30)`),
])

export const budgetRevisions = pgTable('budget_revisions', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  revision: integer('revision').notNull(),
  agreedAmount: numeric('agreed_amount', { precision: 14, scale: 2 }),
  budgetMinutes: integer('budget_minutes'),
  /** Per hores (v0.38.0): the price per hour the revision was made with; null before v0.38.0 or for other contracts. */
  hourlyAmount: numeric('hourly_amount', { precision: 12, scale: 2 }),
  effectiveDate: date('effective_date', { mode: 'string' }).notNull(),
  reason: text('reason'),
  createdBy: text('created_by').notNull().references(() => user.id),
  ...stamps(),
}, (t) => [unique('budget_revisions_project_revision').on(t.projectId, t.revision)])

export const projectMembers = pgTable('project_members', {
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  ...stamps(),
}, (t) => [primaryKey({ columns: [t.projectId, t.userId] })])

export const milestones = pgTable('milestones', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  dueDate: date('due_date', { mode: 'string' }),
  status: text('status', { enum: ['open', 'done'] }).notNull().default('open'),
  position: integer('position').notNull().default(0),
  /** Phase colour (v0.37.0, `--tone-*`); null = the tone of its position. */
  tone: text('tone', { enum: PHASE_TONES }),
  /** Shown in the client portal. Sharing is a publication act (publish permission, audited). */
  sharedWithClient: boolean('shared_with_client').notNull().default(false),
  /** A prepared change of the above, not published yet (v0.48.0); null = none. */
  shareDraft: boolean('share_draft'),
  shareDraftBy: text('share_draft_by').references(() => user.id),
  ...stamps(),
}, (t) => [unique('milestones_id_project').on(t.id, t.projectId)])

export const TASK_STATUSES = ['pending', 'ready', 'in_progress', 'blocked', 'in_review', 'done', 'cancelled'] as const
export const TASK_PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const

export const tasks = pgTable('tasks', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  milestoneId: uuid('milestone_id'),
  parentId: uuid('parent_id'),
  title: text('title').notNull(),
  description: text('description'),
  descriptionFormat: text('description_format', { enum: DESCRIPTION_FORMATS }).notNull().default('markdown'),
  status: text('status', { enum: TASK_STATUSES }).notNull().default('pending'),
  priority: text('priority', { enum: TASK_PRIORITIES }).notNull().default('normal'),
  assigneeId: text('assignee_id').references(() => user.id),
  /** Who reviews it (visual-redesign 01): optional; while `in_review` the task is theirs in Tasques › Equip. */
  reviewerId: text('reviewer_id').references(() => user.id),
  estimateMinutes: integer('estimate_minutes'),
  dueDate: date('due_date', { mode: 'string' }),
  /** The goal it helps with (quick-list-goals 04): a company goal only for tasks in a business area visible to everyone. */
  goalId: uuid('goal_id').references(() => goals.id, { onDelete: 'set null' }),
  /** When `status` last changed (project-health: blocked since when). Set by the task service. */
  statusChangedAt: ts('status_changed_at').notNull().defaultNow(),
  // v0.37.0 (offer-to-project 04): due after another task of the same project (finish → start), `lag_min_days` up to
  // `lag_max_days` working days later; a null minimum is an open lag («per programar»). The composite FK
  // (after_task_id, project_id) → tasks ON DELETE SET NULL (after_task_id) lives in a custom migration.
  afterTaskId: uuid('after_task_id'),
  lagMinDays: integer('lag_min_days'),
  lagMaxDays: integer('lag_max_days'),
  /** Runs in parallel: its planned blocks never conflict in Today with those of another parallel task. */
  parallel: boolean('parallel').notNull().default(false),
  /** Waits for this payment of the project (it warns, never blocks). */
  paymentId: uuid('payment_id').references((): AnyPgColumn => projectPayments.id, { onDelete: 'set null' }),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, (t) => [
  unique('tasks_id_project').on(t.id, t.projectId),
  check('tasks_lag', sql`coalesce(${t.lagMinDays}, 0) >= 0 and (${t.lagMaxDays} is null or (${t.lagMinDays} is not null and ${t.lagMaxDays} >= ${t.lagMinDays}))`),
  check('tasks_after_self', sql`${t.afterTaskId} is null or ${t.afterTaskId} <> ${t.id}`),
  // Milestone and parent must belong to the same project (composite FKs).
  // Composite FK (milestone_id, project_id) → milestones ON DELETE SET NULL (milestone_id) lives in the custom migration.
  foreignKey({ columns: [t.parentId, t.projectId], foreignColumns: [t.id, t.projectId] }),
  index('tasks_project_idx').on(t.projectId),
  index('tasks_assignee_idx').on(t.assigneeId),
  index('tasks_reviewer_idx').on(t.reviewerId),
])

/**
 * The payment plan of a project (v0.37.0, offer-to-project 06): copied from its service when the project is created.
 * Internal people see label, share and moment; amounts and invoices only through the linked quote milestone, with the
 * accounting flag. `ready` = «a punt per facturar»: nothing is ever invoiced by itself.
 */
export const projectPayments = pgTable('project_payments', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  position: integer('position').notNull(),
  label: text('label').notNull(),
  percent: numeric('percent', { precision: 6, scale: 3 }).notNull(),
  moment: text('moment', { enum: PAYMENT_MOMENTS }).notNull(),
  milestoneId: uuid('milestone_id').references(() => milestones.id, { onDelete: 'set null' }),
  /** `date`: when it is expected. */
  dueDate: date('due_date', { mode: 'string' }),
  status: text('status', { enum: PAYMENT_STATUSES }).notNull().default('pending'),
  readyAt: ts('ready_at'),
  /** The quote's billing milestone it is invoiced through (accounting); null = no quote yet. */
  quoteMilestoneId: uuid('quote_milestone_id'),
  ...stamps(),
}, t => [
  index('project_payments_project').on(t.projectId, t.position),
  check('project_payments_percent', sql`${t.percent} > 0 and ${t.percent} <= 100`),
  check('project_payments_moment', sql`${t.moment} in ('on_win', 'phase_end', 'project_end', 'date')`),
  check('project_payments_status', sql`${t.status} in ('pending', 'ready') and (${t.status} = 'ready') = (${t.readyAt} is not null)`),
])

export const externalRefs = pgTable('external_refs', {
  id: uuid('id').primaryKey().defaultRandom(),
  resourceType: text('resource_type', { enum: ['project', 'client'] }).notNull(),
  resourceId: uuid('resource_id').notNull(),
  provider: text('provider', { enum: ['notion', 'akaunting', 'other'] }).notNull(),
  label: text('label'),
  url: text('url').notNull(),
  ...stamps(),
}, (t) => [index('external_refs_resource_idx').on(t.resourceType, t.resourceId)])


/**
 * Idempotency of the CSV importer (us-diari 03): each imported row's external key, per entity, points to the record it
 * created. Re-importing a key skips the row; nothing is ever updated or duplicated by an import.
 */
export const importKeys = pgTable('import_keys', {
  entityType: text('entity_type', { enum: ['client', 'project', 'task'] }).notNull(),
  externalKey: text('external_key').notNull(),
  resourceId: uuid('resource_id').notNull(),
  createdBy: text('created_by').notNull().references(() => user.id),
  createdAt: ts('created_at').notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.entityType, t.externalKey] })])

// Light CRM (v0.10.0, clients-pipeline): what happened with each client. Internal only; never in a portal projection.
import { sql } from 'drizzle-orm'
import { check, date, index, integer, numeric, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { user } from './auth'
import { stamps, ts } from './columns'
import { clientAccounts, projects, tasks } from './work'
import { projectTemplates } from './templates'

export const ACTIVITY_KINDS = ['meeting', 'call', 'note', 'email'] as const

/** A meeting, call, note or pasted email (clients-pipeline 03). Edited by its author or an admin; archived, never deleted. */
export const clientActivities = pgTable('client_activities', {
  id: uuid('id').primaryKey().defaultRandom(),
  clientId: uuid('client_id').notNull().references(() => clientAccounts.id),
  kind: text('kind', { enum: ACTIVITY_KINDS }).notNull(),
  occurredAt: ts('occurred_at').notNull().defaultNow(),
  subject: text('subject'),
  /** Markdown (rendered without raw HTML or images). For emails, the pasted text. */
  body: text('body').notNull(),
  emailDirection: text('email_direction', { enum: ['received', 'sent'] }),
  /** People of the team who took part. */
  userIds: text('user_ids').array().notNull().default(sql`'{}'::text[]`),
  /** Contacts of this client who took part. */
  contactIds: uuid('contact_ids').array().notNull().default(sql`'{}'::uuid[]`),
  authorId: text('author_id').notNull().references(() => user.id),
  archivedAt: ts('archived_at'),
  archivedBy: text('archived_by').references(() => user.id),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  index('client_activities_client').on(t.clientId, t.occurredAt),
  check('client_activities_kind', sql`${t.kind} in ('meeting', 'call', 'note', 'email')`),
  check('client_activities_email_direction', sql`(${t.kind} = 'email') or ${t.emailDirection} is null`),
  check('client_activities_archived', sql`(${t.archivedAt} is null) = (${t.archivedBy} is null)`),
])

export const NEXT_STEP_STATUSES = ['open', 'done', 'cancelled'] as const

/**
 * What comes next with a client (clients-pipeline 04): a person of the team, a civil date and an optional local time
 * (installation time zone). Closed as done (optionally with a note that becomes an activity, or as a task) or cancelled.
 */
export const clientNextSteps = pgTable('client_next_steps', {
  id: uuid('id').primaryKey().defaultRandom(),
  clientId: uuid('client_id').notNull().references(() => clientAccounts.id),
  title: text('title').notNull(),
  assigneeId: text('assignee_id').notNull().references(() => user.id),
  dueDate: date('due_date', { mode: 'string' }).notNull(),
  /** Local `HH:MM` in the installation time zone; none = the morning notice at 08:00. */
  dueTime: text('due_time'),
  status: text('status', { enum: NEXT_STEP_STATUSES }).notNull().default('open'),
  doneAt: ts('done_at'),
  doneBy: text('done_by').references(() => user.id),
  /** The note written when it was done, kept on the timeline. */
  activityId: uuid('activity_id').references(() => clientActivities.id),
  /** The task it became. */
  taskId: uuid('task_id').references(() => tasks.id, { onDelete: 'set null' }),
  cancelReason: text('cancel_reason'),
  createdBy: text('created_by').notNull().references(() => user.id),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  index('client_next_steps_assignee').on(t.assigneeId, t.status, t.dueDate),
  index('client_next_steps_client').on(t.clientId, t.status, t.dueDate),
  check('client_next_steps_status', sql`${t.status} in ('open', 'done', 'cancelled')`),
  check('client_next_steps_time', sql`${t.dueTime} is null or ${t.dueTime} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`),
  check('client_next_steps_closed', sql`(${t.status} = 'open') = (${t.doneAt} is null)`),
])

export const PLANNED_STATUSES = ['idea', 'sent', 'won', 'lost'] as const

/**
 * A project put to a client before it exists (clients-pipeline 05): Idea → Sent → Won (becomes a real project) or Lost
 * (with a reason). The estimated amount is seen and set only with the finance permission; unknown is NULL, never 0.
 */
export const plannedProjects = pgTable('planned_projects', {
  id: uuid('id').primaryKey().defaultRandom(),
  clientId: uuid('client_id').notNull().references(() => clientAccounts.id),
  name: text('name').notNull(),
  description: text('description'),
  status: text('status', { enum: PLANNED_STATUSES }).notNull().default('idea'),
  estimatedAmount: numeric('estimated_amount', { precision: 14, scale: 2 }),
  currency: text('currency').notNull(),
  estimatedMinutes: integer('estimated_minutes'),
  expectedOn: date('expected_on', { mode: 'string' }),
  sentOn: date('sent_on', { mode: 'string' }),
  lostReason: text('lost_reason', { enum: ['price', 'timing', 'competitor', 'no_response', 'other'] }),
  lostNote: text('lost_note'),
  /** The real project it became. */
  projectId: uuid('project_id').references(() => projects.id),
  /** The service it offers (v0.37.0, offer-to-project 02): the template the project will be prepared from. */
  templateId: uuid('template_id').references(() => projectTemplates.id),
  archivedAt: ts('archived_at'),
  createdBy: text('created_by').notNull().references(() => user.id),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  index('planned_projects_client').on(t.clientId, t.status),
  check('planned_projects_status', sql`${t.status} in ('idea', 'sent', 'won', 'lost')`),
  check('planned_projects_won', sql`(${t.status} = 'won') = (${t.projectId} is not null)`),
  check('planned_projects_lost', sql`${t.status} <> 'lost' or ${t.lostReason} is not null`),
  check('planned_projects_reason', sql`${t.lostReason} is null or ${t.lostReason} in ('price', 'timing', 'competitor', 'no_response', 'other')`),
  check('planned_projects_amount', sql`${t.estimatedAmount} is null or ${t.estimatedAmount} >= 0`),
  check('planned_projects_minutes', sql`${t.estimatedMinutes} is null or ${t.estimatedMinutes} >= 0`),
  check('planned_projects_currency', sql`${t.currency} ~ '^[A-Z]{3}$'`),
])

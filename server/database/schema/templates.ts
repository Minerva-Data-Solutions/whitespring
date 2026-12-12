// Project templates (v0.23.0, project-templates): the structure of a project to start new ones from — milestones,
// tasks and subtasks with relative days and roles instead of people, the contract and (finance permission only) its
// amounts, and paused automations. Private to their creator until shared with the internal team; archived, never deleted.
import { sql } from 'drizzle-orm'
import { boolean, char, check, index, integer, jsonb, numeric, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { user } from './auth'
import { stamps, ts } from './columns'
import { CONTRACT_TYPES, TASK_PRIORITIES } from './work'
import { PAYMENT_MOMENTS, PHASE_TONES } from '../../../shared/utils/offer'

export const projectTemplates = pgTable('project_templates', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  description: text('description'),
  createdBy: text('created_by').notNull().references(() => user.id),
  /** Shared with the whole internal team (null = only its creator sees it). */
  sharedAt: ts('shared_at'),
  sharedBy: text('shared_by').references(() => user.id),
  archivedAt: ts('archived_at'),
  currency: char('currency', { length: 3 }),
  contractType: text('contract_type', { enum: CONTRACT_TYPES }).notNull().default('fixed_price'),
  billingIncrementMinutes: integer('billing_increment_minutes').notNull().default(1),
  /** Hours budget: not an amount, kept for everyone. */
  budgetMinutes: integer('budget_minutes'),
  /** Amounts: only read and written with the finance permission; null = none (never 0 for unknown). */
  agreedAmount: numeric('agreed_amount', { precision: 14, scale: 2 }),
  hourlyAmount: numeric('hourly_amount', { precision: 14, scale: 2 }),
  hourBankMinutes: integer('hour_bank_minutes'),
  hourBankFee: numeric('hour_bank_fee', { precision: 14, scale: 2 }),
  /** Named roles («Disseny») that a person is chosen for when a project is created. */
  roles: text('roles').array().notNull().default(sql`'{}'::text[]`),
  /** Quote lines of the service (v0.37.0): the shape of a quote's lines; read and written only with the accounting flag. */
  quoteLines: jsonb('quote_lines').$type<Record<string, unknown>[]>(),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  index('project_templates_created_by').on(t.createdBy),
  check('project_templates_increment', sql`${t.billingIncrementMinutes} IN (1, 6, 15, 30)`),
  check('project_templates_values', sql`coalesce(${t.agreedAmount}, 0) >= 0 and coalesce(${t.hourlyAmount}, 0) >= 0 and coalesce(${t.hourBankFee}, 0) >= 0 and coalesce(${t.budgetMinutes}, 0) >= 0 and coalesce(${t.hourBankMinutes}, 0) >= 0`),
])

export const projectTemplateMilestones = pgTable('project_template_milestones', {
  templateId: uuid('template_id').notNull().references(() => projectTemplates.id, { onDelete: 'cascade' }),
  key: text('key').notNull(),
  title: text('title').notNull(),
  /** Days from the project's start (0 = the start date); null = no date. */
  offsetDays: integer('offset_days'),
  /** Phase colour (v0.37.0, `--tone-*`); null = the tone of its position. */
  tone: text('tone', { enum: PHASE_TONES }),
  position: integer('position').notNull(),
}, t => [uniqueIndex('project_template_milestones_key').on(t.templateId, t.key)])

export const projectTemplateTasks = pgTable('project_template_tasks', {
  templateId: uuid('template_id').notNull().references(() => projectTemplates.id, { onDelete: 'cascade' }),
  key: text('key').notNull(),
  parentKey: text('parent_key'),
  milestoneKey: text('milestone_key'),
  title: text('title').notNull(),
  description: text('description'),
  priority: text('priority', { enum: TASK_PRIORITIES }).notNull().default('normal'),
  estimateMinutes: integer('estimate_minutes'),
  dueOffsetDays: integer('due_offset_days'),
  role: text('role'),
  /** v0.37.0: due after this task of the template (finish → start), `lag_min_days`..`lag_max_days` working days later;
   *  a null minimum is an open lag (no date until someone decides). */
  afterKey: text('after_key'),
  lagMinDays: integer('lag_min_days'),
  lagMaxDays: integer('lag_max_days'),
  /** Runs in parallel: its planned blocks never conflict with those of another parallel task in Today. */
  parallel: boolean('parallel').notNull().default(false),
  /** Waits for this share of the payment plan (it warns, it never blocks). */
  paymentKey: text('payment_key'),
  position: integer('position').notNull(),
}, t => [
  uniqueIndex('project_template_tasks_key').on(t.templateId, t.key),
  check('project_template_tasks_lag', sql`coalesce(${t.lagMinDays}, 0) >= 0 and (${t.lagMaxDays} is null or (${t.lagMinDays} is not null and ${t.lagMaxDays} >= ${t.lagMinDays}))`),
])

/** The payment plan of a service (v0.37.0): shares in percent adding up to 100, each with its moment. */
export const projectTemplatePayments = pgTable('project_template_payments', {
  templateId: uuid('template_id').notNull().references(() => projectTemplates.id, { onDelete: 'cascade' }),
  key: text('key').notNull(),
  label: text('label').notNull(),
  percent: numeric('percent', { precision: 6, scale: 3 }).notNull(),
  moment: text('moment', { enum: PAYMENT_MOMENTS }).notNull(),
  /** `phase_end`: the phase (milestone key) whose end it waits for. */
  milestoneKey: text('milestone_key'),
  /** `date`: days from the project's start. */
  offsetDays: integer('offset_days'),
  position: integer('position').notNull(),
}, t => [
  uniqueIndex('project_template_payments_key').on(t.templateId, t.key),
  check('project_template_payments_percent', sql`${t.percent} > 0 and ${t.percent} <= 100`),
  check('project_template_payments_moment', sql`${t.moment} in ('on_win', 'phase_end', 'project_end', 'date') and (${t.moment} = 'phase_end') = (${t.milestoneKey} is not null) and (${t.moment} = 'date') = (${t.offsetDays} is not null)`),
])

/** A project rule without its project: created paused, with whoever creates the project as its creator. */
export const projectTemplateAutomations = pgTable('project_template_automations', {
  id: uuid('id').primaryKey().defaultRandom(),
  templateId: uuid('template_id').notNull().references(() => projectTemplates.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  rule: jsonb('rule').$type<Record<string, unknown>>().notNull(),
  position: integer('position').notNull(),
})

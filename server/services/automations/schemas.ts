// Input and stored shapes of automation rules (automatitzacions 04). Shared by the service, the contracts and the UI.
import { z } from 'zod'
import { TASK_PRIORITIES, TASK_STATUSES } from '../../database/schema/work'
import { EVENT_TYPES, RECIPIENT_ROLES } from './catalog'

const uuid = z.uuid()
const userId = z.string().min(1).max(100)
const tmpl = (max: number) => z.string().trim().min(1).max(max).meta({ description: 'Plain text; may contain catalogue placeholders such as {data.title}' })

export const Condition = z.object({
  field: z.string().min(1).max(60).meta({ description: 'A field of the trigger event (see GET /automations/catalog)' }),
  op: z.enum(['in', 'not_in']),
  values: z.array(z.string().max(100).nullable()).min(1).max(50).meta({ description: 'null = empty (e.g. unassigned)' }),
}).meta({ id: 'AutomationCondition' })

export const TaskCreateAction = z.object({
  kind: z.literal('task.create'),
  projectId: uuid.nullish().meta({ description: 'Default: the event\'s project. A project rule can only create tasks in its project' }),
  title: tmpl(200),
  description: z.string().max(5000).nullish(),
  assigneeId: userId.nullish(),
  assigneeRole: z.enum(RECIPIENT_ROLES).nullish().meta({ description: 'Assign to a person of the event instead of a named one' }),
  priority: z.enum(TASK_PRIORITIES).nullish(),
  dueInDays: z.number().int().min(0).max(365).nullish().meta({ description: 'Due date = the run day (installation time zone) + N' }),
}).meta({ id: 'AutomationTaskCreate' })

export const TaskUpdateAction = z.object({
  kind: z.literal('task.update'),
  status: z.enum(TASK_STATUSES).nullish(),
  priority: z.enum(TASK_PRIORITIES).nullish(),
  assigneeId: userId.nullish(),
  assigneeRole: z.enum(RECIPIENT_ROLES).nullish(),
}).meta({ id: 'AutomationTaskUpdate' })

export const NotifyAction = z.object({
  kind: z.literal('notify'),
  userIds: z.array(userId).max(20).default([]),
  roles: z.array(z.enum(RECIPIENT_ROLES)).max(3).default([]),
  text: tmpl(200),
}).meta({ id: 'AutomationNotify' })

export const AgentMessageAction = z.object({
  kind: z.literal('agent.message'),
  threadId: uuid.nullish().meta({ description: 'Write in this existing conversation (the rule\'s creator must take part in it)…' }),
  agentId: userId.nullish().meta({ description: '…or open a new conversation with this agent, about the event\'s request or project' }),
  title: z.string().trim().max(200).nullish().meta({ description: 'Title of the new conversation (placeholders allowed)' }),
  text: tmpl(5000).meta({ description: 'Markdown; values put in by placeholders are escaped (they cannot add formatting or links)' }),
}).meta({ id: 'AutomationAgentMessage' })

export const WebhookAction = z.object({
  kind: z.literal('webhook'),
  destinationId: uuid.meta({ description: 'A webhook destination added by an admin (GET /webhooks lists the ones you can pick)' }),
}).meta({ id: 'AutomationWebhook' })

export const Action = z.discriminatedUnion('kind', [TaskCreateAction, TaskUpdateAction, NotifyAction, AgentMessageAction, WebhookAction]).meta({ id: 'AutomationAction' })

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).meta({ description: 'Local time HH:MM (installation time zone)' })
export const ScheduleParams = z.object({
  frequency: z.enum(['daily', 'weekly', 'monthly']),
  time: hhmm,
  weekdays: z.array(z.number().int().min(1).max(7)).min(1).max(7).optional().meta({ description: 'Weekly: ISO days, 1 = Monday' }),
  dayOfMonth: z.number().int().min(1).max(31).optional().meta({ description: 'Monthly: 29–31 mean the last day in shorter months' }),
}).strict().meta({ id: 'AutomationScheduleParams' })
export const DueParams = z.object({ days: z.number().int().min(0).max(14).meta({ description: 'task.due_soon: due date = today + days' }) }).strict().meta({ id: 'AutomationDueParams' })
export const ThresholdParams = z.object({ percent: z.number().int().min(1).max(200).meta({ description: 'Closed hours over the current hours budget' }) }).strict().meta({ id: 'AutomationThresholdParams' })
export const LevelParams = z.object({ level: z.enum(['at_risk', 'off_track']).meta({ description: 'project.health_worsened: at_risk (default) = any worsening to at risk or worse; off_track = only to off track' }) }).strict().meta({ id: 'AutomationLevelParams' })
const NoParams = z.object({}).strict()

export const Trigger = z.object({
  type: z.enum(EVENT_TYPES),
  params: z.union([ScheduleParams, DueParams, ThresholdParams, LevelParams, NoParams]).default({}).meta({ description: 'Required by schedule.fired, task.due_soon and project.hours_threshold_crossed; optional `level` for project.health_worsened (see the catalogue)' }),
}).meta({ id: 'AutomationTrigger' })

export const RuleInput = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).nullish(),
  scope: z.enum(['project', 'installation']),
  projectId: uuid.nullish(),
  trigger: Trigger,
  conditions: z.array(Condition).max(10).default([]),
  actions: z.array(Action).min(1).max(5),
})
export const RulePatch = RuleInput.omit({ scope: true, projectId: true }).partial().extend({ version: z.number().int().positive() })

export type RuleInputT = z.infer<typeof RuleInput>
export type RulePatchT = z.infer<typeof RulePatch>
export type ActionT = z.infer<typeof Action>
export type ConditionT = z.infer<typeof Condition>

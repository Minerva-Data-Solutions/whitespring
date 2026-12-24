// The closed catalogue of automation events, fields, actions and placeholders (automatitzacions 03/04). One source for
// validating rules, for the editor and for agents (GET /automations/catalog). Events carry ids and safe fields only:
// never client-written text, internal comments, amounts or per-person hours.
import { REQUEST_KINDS, REQUEST_STATUSES } from '../../database/schema/portal'
import { ACTIVITY_KINDS, PLANNED_STATUSES } from '../../database/schema/pipeline'
import { CLIENT_STAGES, LOST_REASONS, TASK_PRIORITIES, TASK_STATUSES } from '../../database/schema/work'
import { GOAL_OUTCOMES, GOAL_PERIODS } from '../../database/schema/goals'
import { HEALTH_LEVELS } from '../../database/schema/health'

/** What a condition value is: drives validation and the editor's picker. */
export type ValueKind = 'task_status' | 'task_priority' | 'user' | 'actor_kind' | 'request_kind' | 'request_status' | 'comment_resource' | 'proposal_status'
  | 'client_stage' | 'lost_reason' | 'planned_status' | 'activity_kind' | 'goal_period' | 'goal_outcome' | 'health_level'

export interface FieldDef { field: string, kind: ValueKind }
export interface EventDef {
  group: 'tasks' | 'portal' | 'time' | 'agents' | 'schedule' | 'clients' | 'goals'
  /** Not about a project (light CRM, v0.10.0): installation rules only; recipients by role are the sales owner and the actor. */
  installationOnly?: boolean
  /** The event names a person responsible for it (`data.assigneeId`) without being a task: the `task_assignee` role applies. */
  hasAssignee?: boolean
  fields: FieldDef[]
  placeholders: string[]
  /** Actions that need the event's task (task.update, assignee: event) are allowed. */
  hasTask: boolean
  /** Trigger parameters the rule must give (automatitzacions 07). */
  params?: 'schedule' | 'days' | 'percent' | 'level'
  sample: Record<string, unknown>
}

export const VALUE_OPTIONS: Record<Exclude<ValueKind, 'user'>, readonly string[]> = {
  task_status: TASK_STATUSES,
  task_priority: TASK_PRIORITIES,
  actor_kind: ['person', 'agent', 'client'],
  request_kind: REQUEST_KINDS,
  request_status: REQUEST_STATUSES,
  comment_resource: ['deliverable', 'client_request'],
  proposal_status: ['approved', 'rejected', 'failed', 'expired'],
  client_stage: CLIENT_STAGES,
  lost_reason: LOST_REASONS,
  planned_status: PLANNED_STATUSES,
  activity_kind: ACTIVITY_KINDS,
  goal_period: GOAL_PERIODS,
  goal_outcome: GOAL_OUTCOMES,
  health_level: HEALTH_LEVELS,
}

const actorKind: FieldDef = { field: 'actor.kind', kind: 'actor_kind' }
const common = ['project.name', 'client.name', 'actor.name']

const taskFields: FieldDef[] = [
  { field: 'data.status', kind: 'task_status' },
  { field: 'data.priority', kind: 'task_priority' },
  { field: 'data.assigneeId', kind: 'user' },
  actorKind,
]
const taskPlaceholders = ['data.title', 'data.status', 'data.priority', 'data.dueDate', 'assignee.name', ...common]
const taskSample = { taskId: null, title: 'Tasca d\'exemple', status: 'blocked', priority: 'high', assigneeId: null, dueDate: null, milestoneId: null }

const versionDef: EventDef = {
  group: 'portal', fields: [actorKind], hasTask: false,
  placeholders: ['data.deliverableTitle', 'data.versionNumber', ...common],
  sample: { deliverableId: null, deliverableTitle: 'Logotip', versionId: null, versionNumber: 2 },
}
const requestSample = { requestId: null, kind: 'change', title: 'Canviar el color del menú', status: 'new', createdByTeam: false }

// ---- light CRM (v0.10.0, clients-pipeline 06): never amounts, never the text of an activity
const clientCommon = ['client.name', 'owner.name', 'actor.name']
const stepDef = (days: boolean): EventDef => ({
  group: 'clients', installationOnly: true, hasTask: false, hasAssignee: true, ...(days ? { params: 'days' as const } : {}),
  fields: [{ field: 'data.assigneeId', kind: 'user' }],
  placeholders: ['data.title', 'data.dueDate', 'assignee.name', 'client.name', 'owner.name'],
  sample: { stepId: null, title: 'Trucar per la proposta', clientId: null, clientName: 'Acme', assigneeId: null, dueDate: days ? '2026-12-01' : '2026-11-01' },
})

export const EVENTS: Record<string, EventDef> = {
  // ---- tasks
  'task.created': { group: 'tasks', fields: taskFields, placeholders: taskPlaceholders, hasTask: true, sample: taskSample },
  'task.status_changed': {
    group: 'tasks',
    fields: [...taskFields, { field: 'data.from', kind: 'task_status' }, { field: 'data.to', kind: 'task_status' }],
    placeholders: [...taskPlaceholders, 'data.from', 'data.to'],
    hasTask: true,
    sample: { ...taskSample, from: 'in_progress', to: 'blocked' },
  },
  'task.assignee_changed': {
    group: 'tasks',
    fields: [...taskFields, { field: 'data.from', kind: 'user' }, { field: 'data.to', kind: 'user' }],
    placeholders: taskPlaceholders,
    hasTask: true,
    sample: { ...taskSample, from: null, to: null },
  },
  // ---- client portal (v0.6.0): never the client's text, only what the team already sees by name
  'deliverable.version.approved': versionDef,
  'deliverable.version.changes_requested': versionDef,
  'client_request.created': {
    group: 'portal', hasTask: false,
    fields: [{ field: 'data.kind', kind: 'request_kind' }, actorKind],
    placeholders: ['data.title', 'data.kind', ...common],
    sample: requestSample,
  },
  'client_request.status_changed': {
    group: 'portal', hasTask: false,
    fields: [{ field: 'data.kind', kind: 'request_kind' }, { field: 'data.from', kind: 'request_status' }, { field: 'data.to', kind: 'request_status' }, actorKind],
    placeholders: ['data.title', 'data.kind', 'data.from', 'data.to', ...common],
    sample: { ...requestSample, from: 'new', to: 'in_progress' },
  },
  'client_document.uploaded': {
    group: 'portal', hasTask: false, fields: [actorKind], placeholders: common,
    sample: { documentId: null, requestId: null },
  },
  'client_ask.answered': {
    group: 'portal', hasTask: false, fields: [actorKind], placeholders: ['data.title', ...common],
    sample: { askId: null, answerId: null, kind: 'photos', title: '' },
  },
  'client_comment.created': {
    group: 'portal', hasTask: false,
    fields: [{ field: 'data.resourceType', kind: 'comment_resource' }],
    placeholders: ['data.resourceTitle', ...common],
    sample: { resourceType: 'client_request', resourceId: null, resourceTitle: 'Canviar el color del menú', commentId: null },
  },
  // ---- time, due dates and hours (07): fired by the scheduler for each rule, once per task and date / per revision
  'task.due_soon': { group: 'time', fields: taskFields, placeholders: taskPlaceholders, hasTask: true, params: 'days', sample: { ...taskSample, dueDate: '2026-12-01' } },
  'task.overdue': { group: 'time', fields: taskFields, placeholders: taskPlaceholders, hasTask: true, sample: { ...taskSample, dueDate: '2026-11-01' } },
  'project.hours_threshold_crossed': {
    group: 'time', hasTask: false, fields: [], params: 'percent',
    placeholders: ['data.percent', 'data.budgetHours', 'data.closedHours', 'project.name', 'client.name'],
    sample: { percent: 80, budgetMinutes: 600, closedMinutes: 492, budgetHours: '10', closedHours: '8,2' },
  },
  // ---- project health (v0.30.0, project-health 04): the team reading (never amounts); `params.level` = from which level
  'project.health_worsened': {
    group: 'time', hasTask: false, params: 'level',
    fields: [{ field: 'data.from', kind: 'health_level' }, { field: 'data.to', kind: 'health_level' }],
    placeholders: ['data.from', 'data.to', 'project.name', 'client.name'],
    sample: { from: 'on_track', to: 'at_risk', signals: ['milestone_overdue'] },
  },
  // ---- agents (v0.7.0)
  'proposal.resolved': {
    group: 'agents', hasTask: false,
    fields: [{ field: 'data.status', kind: 'proposal_status' }, { field: 'data.proposedBy', kind: 'user' }],
    placeholders: ['data.title', 'data.status', 'proposer.name', 'project.name', 'actor.name'],
    sample: { proposalId: null, title: 'Publicar la novetat de la setmana', status: 'rejected', proposedBy: null },
  },
  // ---- clients (v0.10.0): installation rules only
  'client.stage_changed': {
    group: 'clients', installationOnly: true, hasTask: false,
    fields: [{ field: 'data.from', kind: 'client_stage' }, { field: 'data.to', kind: 'client_stage' }, { field: 'data.lostReason', kind: 'lost_reason' }, actorKind],
    placeholders: ['data.from', 'data.to', 'data.lostReason', ...clientCommon],
    sample: { clientId: null, clientName: 'Acme', from: 'proposal_sent', to: 'lost', lostReason: 'price' },
  },
  'client.next_step_due': stepDef(true),
  'client.next_step_overdue': stepDef(false),
  'planned_project.status_changed': {
    group: 'clients', installationOnly: true, hasTask: false,
    fields: [{ field: 'data.from', kind: 'planned_status' }, { field: 'data.to', kind: 'planned_status' }, { field: 'data.lostReason', kind: 'lost_reason' }, actorKind],
    placeholders: ['data.name', 'data.from', 'data.to', 'data.lostReason', ...clientCommon],
    sample: { plannedProjectId: null, name: 'Botiga en línia', clientId: null, clientName: 'Acme', from: 'sent', to: 'won', lostReason: null },
  },
  'client.activity_logged': {
    group: 'clients', installationOnly: true, hasTask: false,
    fields: [{ field: 'data.kind', kind: 'activity_kind' }, actorKind],
    placeholders: ['data.kind', ...clientCommon],
    sample: { activityId: null, kind: 'meeting', clientId: null, clientName: 'Acme' },
  },
  // ---- company goals (v0.11.0, quick-list-goals 06): installation rules only; never personal goals or item titles
  'goal.target_reached': {
    group: 'goals', installationOnly: true, hasTask: false,
    fields: [{ field: 'data.period', kind: 'goal_period' }, { field: 'data.ownerId', kind: 'user' }, actorKind],
    placeholders: ['data.title', 'data.period', 'data.startsOn', 'owner.name', 'actor.name'],
    sample: { goalId: null, title: 'Trobar tres clients', period: 'month', startsOn: '2026-11-01', measure: 'counter', ownerId: null },
  },
  'goal.closed': {
    group: 'goals', installationOnly: true, hasTask: false,
    fields: [{ field: 'data.outcome', kind: 'goal_outcome' }, { field: 'data.period', kind: 'goal_period' }, { field: 'data.ownerId', kind: 'user' }, actorKind],
    placeholders: ['data.title', 'data.period', 'data.startsOn', 'data.outcome', 'owner.name', 'actor.name'],
    sample: { goalId: null, title: 'Trobar tres clients', period: 'month', startsOn: '2026-11-01', measure: 'counter', ownerId: null, outcome: 'partial' },
  },
  // ---- schedule
  'schedule.fired': {
    group: 'schedule', hasTask: false, fields: [], params: 'schedule',
    placeholders: ['data.scheduledFor', 'project.name'],
    sample: { scheduledFor: '2026-11-16 09:00' },
  },
}
export const EVENT_TYPES = Object.keys(EVENTS) as [string, ...string[]]

export const ACTION_KINDS = ['notify', 'task.create', 'task.update', 'agent.message', 'webhook'] as const
export type ActionKind = typeof ACTION_KINDS[number]

/** Who a `notify` action (or a created task's assignee) can point to besides named people. */
export const RECIPIENT_ROLES = ['project_owner', 'task_assignee', 'actor', 'sales_owner', 'goal_owner'] as const

/** The roles an event can resolve to a person. */
export function rolesFor(e: EventDef): typeof RECIPIENT_ROLES[number][] {
  if (e.group === 'clients') return [...(e.hasAssignee ? ['task_assignee' as const] : []), 'sales_owner', 'actor']
  if (e.group === 'goals') return ['goal_owner', 'actor']
  return ['project_owner', ...(e.hasTask ? ['task_assignee' as const] : []), 'actor']
}

/** Templates: starting points for the editor (data, not code). `agent.message` ones need an agent chosen first. */
export const TEMPLATES = [
  {
    key: 'blocked_notify_owner',
    trigger: { type: 'task.status_changed' },
    conditions: [{ field: 'data.to', op: 'in', values: ['blocked'] }],
    actions: [{ kind: 'notify', roles: ['project_owner'], userIds: [], text: 'Tasca bloquejada: {data.title} ({project.name})' }],
  },
  {
    key: 'review_task_on_done',
    trigger: { type: 'task.status_changed' },
    conditions: [{ field: 'data.to', op: 'in', values: ['in_review'] }],
    actions: [{ kind: 'notify', roles: ['project_owner'], userIds: [], text: 'Per revisar: {data.title}' }],
  },
  {
    key: 'urgent_new_task',
    trigger: { type: 'task.created' },
    conditions: [{ field: 'data.priority', op: 'in', values: ['urgent'] }],
    actions: [{ kind: 'notify', roles: ['project_owner', 'task_assignee'], userIds: [], text: 'Tasca urgent nova: {data.title} ({project.name})' }],
  },
  {
    key: 'due_tomorrow_notify',
    trigger: { type: 'task.due_soon', params: { days: 1 } },
    conditions: [],
    actions: [{ kind: 'notify', roles: ['task_assignee'], userIds: [], text: 'Venç demà: {data.title} ({project.name})' }],
  },
  {
    key: 'hours_80_notify',
    trigger: { type: 'project.hours_threshold_crossed', params: { percent: 80 } },
    conditions: [],
    actions: [{ kind: 'notify', roles: ['project_owner'], userIds: [], text: '{project.name} ha arribat al {data.percent}% de les hores ({data.closedHours} de {data.budgetHours} h)' }],
  },
  {
    key: 'health_worsened_notify_owner',
    trigger: { type: 'project.health_worsened', params: { level: 'at_risk' } },
    conditions: [],
    actions: [{ kind: 'notify', roles: ['project_owner'], userIds: [], text: 'La salut de {project.name} ha empitjorat' }],
  },
  {
    key: 'client_lost_notify_admin',
    trigger: { type: 'client.stage_changed' },
    conditions: [{ field: 'data.to', op: 'in', values: ['lost'] }],
    actions: [{ kind: 'notify', roles: ['sales_owner'], userIds: [], text: 'Client perdut: {client.name} ({data.lostReason})' }],
  },
  {
    key: 'next_step_overdue_notify_owner',
    trigger: { type: 'client.next_step_overdue' },
    conditions: [],
    actions: [{ kind: 'notify', roles: ['sales_owner'], userIds: [], text: 'Pas endarrerit amb {client.name}: {data.title} ({assignee.name})' }],
  },
  {
    key: 'goal_closed_notify_owner',
    trigger: { type: 'goal.closed' },
    conditions: [{ field: 'data.outcome', op: 'in', values: ['missed', 'partial'] }],
    actions: [{ kind: 'notify', roles: ['goal_owner'], userIds: [], text: 'Objectiu tancat: {data.title} ({data.outcome})' }],
  },
  {
    key: 'goal_reached_notify_owner',
    trigger: { type: 'goal.target_reached' },
    conditions: [],
    actions: [{ kind: 'notify', roles: ['goal_owner'], userIds: [], text: 'Meta assolida: {data.title}' }],
  },
  {
    key: 'weekly_agent_summary',
    trigger: { type: 'schedule.fired', params: { frequency: 'weekly', time: '09:00', weekdays: [1] } },
    conditions: [],
    actions: [{ kind: 'agent.message', title: 'Resum setmanal {data.scheduledFor}', text: 'És dilluns: prepara el resum setmanal dels projectes amb les eines de Whitespring.' }],
  },
  {
    key: 'changes_requested_task',
    trigger: { type: 'deliverable.version.changes_requested' },
    conditions: [],
    actions: [{ kind: 'task.create', title: 'Revisar els canvis demanats: {data.deliverableTitle} v{data.versionNumber}', assigneeRole: 'project_owner', priority: 'high', dueInDays: 2 }],
  },
  {
    key: 'new_request_notify_owner',
    trigger: { type: 'client_request.created' },
    conditions: [{ field: 'actor.kind', op: 'in', values: ['client'] }],
    actions: [{ kind: 'notify', roles: ['project_owner'], userIds: [], text: 'Sol·licitud nova de {client.name}: {data.title}' }],
  },
  {
    key: 'new_request_to_agent',
    trigger: { type: 'client_request.created' },
    conditions: [],
    actions: [{ kind: 'agent.message', title: 'Sol·licitud: {data.title}', text: 'Nova sol·licitud ({data.kind}) a {project.name}: **{data.title}**. Llegeix-la per l\'API i proposa com classificar-la.' }],
  },
] as const

export function catalog() {
  return {
    events: Object.entries(EVENTS).map(([type, e]) => ({
      type, group: e.group, hasTask: e.hasTask, params: e.params ?? null, installationOnly: !!e.installationOnly, roles: rolesFor(e),
      fields: e.fields.map(f => ({ field: f.field, kind: f.kind, options: f.kind === 'user' ? null : [...VALUE_OPTIONS[f.kind]] })),
      placeholders: e.placeholders.map(p => `{${p}}`),
    })),
    actions: [...ACTION_KINDS],
    recipientRoles: [...RECIPIENT_ROLES],
    templates: TEMPLATES.map(t => JSON.parse(JSON.stringify(t)) as { key: string, trigger: { type: string, params?: Record<string, unknown> }, conditions: { field: string, op: 'in' | 'not_in', values: (string | null)[] }[], actions: Record<string, unknown>[] }),
    limits: { actions: 5, conditions: 10, values: 50 },
  }
}

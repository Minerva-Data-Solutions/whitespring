// The closed catalogue of automation events, fields, actions and placeholders (automatitzacions 03/04). One source for
// validating rules, for the editor and for agents (GET /automations/catalog). Events carry ids and safe fields only:
// never client-written text, internal comments, amounts or per-person hours.
import { REQUEST_KINDS, REQUEST_STATUSES } from '../../database/schema/portal'
import { TASK_PRIORITIES, TASK_STATUSES } from '../../database/schema/work'

/** What a condition value is: drives validation and the editor's picker. */
export type ValueKind = 'task_status' | 'task_priority' | 'user' | 'actor_kind' | 'request_kind' | 'request_status' | 'comment_resource' | 'proposal_status'

export interface FieldDef { field: string, kind: ValueKind }
export interface EventDef {
  group: 'tasks' | 'portal' | 'time' | 'agents' | 'schedule'
  fields: FieldDef[]
  placeholders: string[]
  /** Actions that need the event's task (task.update, assignee: event) are allowed. */
  hasTask: boolean
  /** Trigger parameters the rule must give (automatitzacions 07). */
  params?: 'schedule' | 'days' | 'percent'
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
  // ---- agents (v0.7.0)
  'proposal.resolved': {
    group: 'agents', hasTask: false,
    fields: [{ field: 'data.status', kind: 'proposal_status' }, { field: 'data.proposedBy', kind: 'user' }],
    placeholders: ['data.title', 'data.status', 'proposer.name', 'project.name', 'actor.name'],
    sample: { proposalId: null, title: 'Publicar la novetat de la setmana', status: 'rejected', proposedBy: null },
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
export const RECIPIENT_ROLES = ['project_owner', 'task_assignee', 'actor'] as const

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
      type, group: e.group, hasTask: e.hasTask, params: e.params ?? null,
      fields: e.fields.map(f => ({ field: f.field, kind: f.kind, options: f.kind === 'user' ? null : [...VALUE_OPTIONS[f.kind]] })),
      placeholders: e.placeholders.map(p => `{${p}}`),
    })),
    actions: [...ACTION_KINDS],
    recipientRoles: [...RECIPIENT_ROLES],
    templates: TEMPLATES.map(t => JSON.parse(JSON.stringify(t)) as { key: string, trigger: { type: string, params?: Record<string, unknown> }, conditions: { field: string, op: 'in' | 'not_in', values: (string | null)[] }[], actions: Record<string, unknown>[] }),
    limits: { actions: 5, conditions: 10, values: 50 },
  }
}

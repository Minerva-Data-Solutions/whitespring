// Pure-ish helpers shared by the runner and the dry run: the event envelope, condition checks and placeholders.
import { eq } from 'drizzle-orm'
import ca from '../../../i18n/locales/ca.json'
import type { DbOrTx } from '../../database'
import { clientAccounts, projects, user, type automationEvents } from '../../database/schema'
import type { AutomationCondition } from '../../database/schema/automations'

export interface Envelope {
  id: string | null
  type: string
  occurredAt: string
  actor: { id: string | null, kind: 'person' | 'agent' | 'client' }
  origin: 'user' | 'automation'
  projectId: string | null
  clientId: string | null
  data: Record<string, unknown>
}

export function envelopeOf(e: typeof automationEvents.$inferSelect): Envelope {
  return {
    id: e.id, type: e.type, occurredAt: e.occurredAt.toISOString(), actor: { id: e.actorId, kind: e.actorKind },
    origin: 'user', projectId: e.projectId, clientId: e.clientId, data: e.data,
  }
}

export function fieldValue(env: Envelope, field: string): unknown {
  const [root, key] = field.split('.') as [string, string]
  if (root === 'data') return env.data[key] ?? null
  if (root === 'actor' && key === 'kind') return env.actor.kind
  return undefined
}

export function evaluateConditions(conditions: AutomationCondition[], env: Envelope) {
  const results = conditions.map((c) => {
    const actual = fieldValue(env, c.field)
    const hit = c.values.some(v => v === (actual ?? null))
    return { field: c.field, op: c.op, values: c.values, actual: actual == null ? null : String(actual), passed: c.op === 'in' ? hit : !hit }
  })
  return { passed: results.every(r => r.passed), results }
}

export const PLACEHOLDER = /\{([a-z]+\.[a-zA-Z]+)\}/g
export const placeholdersIn = (text: string) => [...text.matchAll(PLACEHOLDER)].map(m => m[1]!)

export interface RenderContext {
  env: Envelope
  project: { name: string, ownerId: string } | null
  clientName: string | null
  actorName: string | null
  assigneeName: string | null
  proposerName: string | null
  /** The client's sales owner (light CRM). */
  salesOwner: { id: string, name: string } | null
  /** The person responsible for a company goal (goal events). */
  goalOwnerName: string | null
}

const nameOf = async (db: DbOrTx, id: unknown) => {
  if (typeof id !== 'string') return null
  const [u] = await db.select({ name: user.name }).from(user).where(eq(user.id, id))
  return u?.name ?? null
}

export async function renderContext(db: DbOrTx, env: Envelope): Promise<RenderContext> {
  const [p] = env.projectId ? await db.select({ name: projects.name, ownerId: projects.ownerId }).from(projects).where(eq(projects.id, env.projectId)) : []
  const [c] = env.clientId ? await db.select({ name: clientAccounts.name, ownerId: clientAccounts.salesOwnerId }).from(clientAccounts).where(eq(clientAccounts.id, env.clientId)) : []
  const ownerName = await nameOf(db, c?.ownerId)
  return {
    env, project: p ?? null, clientName: c?.name ?? null, actorName: await nameOf(db, env.actor.id),
    salesOwner: c?.ownerId && ownerName ? { id: c.ownerId, name: ownerName } : null,
    assigneeName: await nameOf(db, env.data.assigneeId), proposerName: await nameOf(db, env.data.proposedBy),
    goalOwnerName: env.type.startsWith('goal.') ? await nameOf(db, env.data.ownerId) : null,
  }
}

const L = ca as unknown as {
  tasks: { status: Record<string, string>, priorities: Record<string, string> }
  requests: { kind: Record<string, string>, status: Record<string, string> }
  proposals: { status: Record<string, string> }
  pipeline: { stage: Record<string, string>, reason: Record<string, string> }
  planned: { status: Record<string, string> }
  activity: { kind: Record<string, string> }
  goals: { week: string, month: string, outcomes: Record<string, string> }
}
/** Status-like values read as people say them; which table depends on the event. */
function label(type: string, key: string, v: string) {
  if (type.startsWith('task.')) {
    if (key === 'status' || key === 'from' || key === 'to') return L.tasks.status[v] ?? v
    if (key === 'priority') return L.tasks.priorities[v] ?? v
  }
  if (type.startsWith('client_request.')) {
    if (key === 'kind') return L.requests.kind[v] ?? v
    if (key === 'status' || key === 'from' || key === 'to') return L.requests.status[v] ?? v
  }
  if (type === 'proposal.resolved' && key === 'status') return L.proposals.status[v] ?? v
  if (key === 'lostReason') return L.pipeline.reason[v] ?? v
  if (type === 'client.stage_changed' && (key === 'from' || key === 'to')) return L.pipeline.stage[v] ?? v
  if (type === 'planned_project.status_changed' && (key === 'from' || key === 'to')) return L.planned.status[v] ?? v
  if (type === 'client.activity_logged' && key === 'kind') return L.activity.kind[v] ?? v
  if (type.startsWith('goal.') && key === 'period') return (v === 'week' ? L.goals.week : L.goals.month).toLowerCase()
  if (type.startsWith('goal.') && key === 'outcome') return (L.goals.outcomes[v] ?? v).toLowerCase()
  return v
}

/** Markdown-escape a value so a placeholder can never add formatting, links or HTML to an agent message. */
export const escapeMarkdown = (s: string) => s.replace(/[\\`*_{}[\]()#+\-.!|<>~]/g, c => `\\${c}`)

/** Plain-text substitution. Unknown or absent values render empty. `escape` wraps each inserted value. */
export function render(text: string, ctx: RenderContext, escape: (s: string) => string = s => s) {
  return text.replace(PLACEHOLDER, (_, path: string) => {
    const [root, key] = path.split('.') as [string, string]
    let v: unknown = null
    if (root === 'data') {
      v = ctx.env.data[key]
      if (typeof v === 'string') v = label(ctx.env.type, key, v)
    }
    else if (path === 'project.name') v = ctx.project?.name
    else if (path === 'client.name') v = ctx.clientName
    else if (path === 'actor.name') v = ctx.actorName
    else if (path === 'assignee.name') v = ctx.assigneeName
    else if (path === 'proposer.name') v = ctx.proposerName
    else if (path === 'owner.name') v = ctx.salesOwner?.name ?? ctx.goalOwnerName
    return v == null ? '' : escape(String(v))
  })
}

// Automation actions (automatitzacions 04). Each one goes through the ordinary service as the rule's creator (marked
// `automation`), so it inherits every validation and permission: if the creator could not do it by hand, it fails
// with the same error code.
import { eq } from 'drizzle-orm'
import { getDb } from '../../database'
import { automationRules } from '../../database/schema'
import type { Actor } from '../access/actor'
import { createThread, postMessage } from '../agent-threads'
import { fail } from '../errors'
import { notify, recipient } from '../notifications'
import { civilDate, requireVisibleProject } from '../projects'
import { getSettings } from '../settings'
import { createTask, requireVisibleTask, updateTask } from '../tasks'
import { addDays } from '../../../shared/utils/tz'
import { escapeMarkdown, render, type RenderContext } from './evaluate'
import type { ActionT } from './schemas'
import { enqueueWebhook } from './webhooks'

type Role = 'project_owner' | 'task_assignee' | 'actor' | 'sales_owner' | 'goal_owner'

function personFor(role: Role, ctx: RenderContext): string | null {
  if (role === 'project_owner') return ctx.project?.ownerId ?? null
  if (role === 'sales_owner') return ctx.salesOwner?.id ?? null
  if (role === 'goal_owner') return ctx.env.type.startsWith('goal.') && typeof ctx.env.data.ownerId === 'string' ? ctx.env.data.ownerId : null
  if (role === 'task_assignee') return typeof ctx.env.data.assigneeId === 'string' ? ctx.env.data.assigneeId : null
  return ctx.env.actor.kind === 'client' ? null : ctx.env.actor.id
}

const str = (v: unknown) => (typeof v === 'string' ? v : null)
const eventTaskId = (ctx: RenderContext) => str(ctx.env.data.taskId) ?? fail(400, 'automation_no_task')

/** What an event is about, for the notice link and the resource of a new conversation. */
export function eventResource(ctx: RenderContext): { type: 'task' | 'client_request' | 'proposal' | 'project' | 'client', id: string, path: string } | null {
  const d = ctx.env.data
  const p = ctx.env.projectId
  if (str(d.taskId) && p) return { type: 'task', id: str(d.taskId)!, path: `/projects/${p}` }
  const requestId = str(d.requestId) ?? (d.resourceType === 'client_request' ? str(d.resourceId) : null)
  if (requestId) return { type: 'client_request', id: requestId, path: `/requests/${requestId}` }
  if (str(d.proposalId)) return { type: 'proposal', id: str(d.proposalId)!, path: `/proposals/${str(d.proposalId)}` }
  if (p) return { type: 'project', id: p, path: `/projects/${p}` }
  if (ctx.env.clientId) return { type: 'client', id: ctx.env.clientId, path: `/clients/${ctx.env.clientId}` }
  return null
}

export async function runAction(actor: Actor, a: ActionT, ctx: RenderContext): Promise<string | number | null> {
  if (a.kind === 'task.create') {
    const projectId = a.projectId ?? ctx.env.projectId ?? fail(400, 'automation_no_project')
    const assigneeId = a.assigneeId ?? (a.assigneeRole ? personFor(a.assigneeRole, ctx) : null)
    const dueDate = a.dueInDays == null ? null : addDays(civilDate((await getSettings()).timezone), a.dueInDays)
    const t = await createTask(actor, projectId, {
      title: render(a.title, ctx).slice(0, 200) || '—',
      description: a.description ? render(a.description, ctx) : null,
      assigneeId, priority: a.priority ?? undefined, dueDate,
    })
    return t.id
  }
  if (a.kind === 'task.update') {
    const current = await requireVisibleTask(actor, eventTaskId(ctx))
    const assigneeId = a.assigneeId !== undefined ? a.assigneeId : a.assigneeRole ? personFor(a.assigneeRole, ctx) : undefined
    const patch = {
      ...(a.status ? { status: a.status } : {}),
      ...(a.priority ? { priority: a.priority } : {}),
      ...(assigneeId !== undefined ? { assigneeId } : {}),
    }
    const changed = Object.entries(patch).some(([k, v]) => (current as Record<string, unknown>)[k] !== v)
    if (!changed) return current.id
    const t = await updateTask(actor, current.id, current.version, patch)
    return t.id
  }
  if (a.kind === 'webhook') {
    // Only queued here (counts as done); delivery and its retries are the queue's business (05).
    const [r] = await getDb().select({ name: automationRules.name }).from(automationRules).where(eq(automationRules.id, actor.automation!.ruleId))
    return enqueueWebhook(getDb(), a.destinationId, ctx.env, { id: actor.automation!.ruleId, name: r?.name ?? '' })
  }
  if (a.kind === 'agent.message') {
    // Values from the event are escaped: an event can never add formatting, links or instructions-looking markup.
    const body = render(a.text, ctx, escapeMarkdown).slice(0, 20000)
    if (a.threadId) {
      await postMessage(actor, a.threadId, { body })
      return a.threadId
    }
    const res = eventResource(ctx)
    const resource = res && res.type !== 'proposal' && res.type !== 'client' ? { type: res.type, id: res.id } : null
    const t = await createThread(actor, {
      with: a.agentId ?? fail(400, 'automation_no_agent'),
      title: (a.title ? render(a.title, ctx) : '').slice(0, 200) || render('{project.name}', ctx) || render('{client.name}', ctx) || '—',
      resource, body,
    })
    return t.id
  }
  // notify: named people plus people of the event; each must still see the project, deactivated people are skipped.
  const ids = new Set<string>(a.userIds)
  for (const role of a.roles) {
    const id = personFor(role, ctx)
    if (id) ids.add(id)
  }
  const title = render(a.text, ctx).slice(0, 200) || '—'
  const res = eventResource(ctx)
  let sent = 0
  for (const id of ids) {
    const to = await recipient(id)
    if (!to || to.kind !== 'person') continue
    if (ctx.env.projectId && !(await requireVisibleProject(to, ctx.env.projectId).then(() => true, () => false))) continue
    const ok = await notify(getDb(), {
      userId: id, kind: 'automation', title,
      resourceType: res?.type ?? 'automation_rule', resourceId: res?.id ?? actor.automation!.ruleId,
      path: res?.path ?? '/today',
      dedupeKey: `${ctx.env.id ?? 'test'}:${actor.automation!.ruleId}`,
    })
    if (ok) sent++
  }
  return sent
}

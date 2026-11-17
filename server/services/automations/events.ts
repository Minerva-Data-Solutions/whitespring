// Event outbox (automatitzacions 05): written inside the transaction of the change, so a rolled-back change has no
// event and a committed one is never lost. Changes made by an automation emit nothing (no chaining, 04).
import { eq } from 'drizzle-orm'
import type { DbOrTx } from '../../database'
import { automationEvents, projects } from '../../database/schema'
import type { Actor } from '../access/actor'
import { EVENTS } from './catalog'

/** `clientId` names the client of events that are not about a project (light CRM). */
export async function emitEvent(db: DbOrTx, actor: Actor | null, type: string, projectId: string | null, data: Record<string, unknown>, forClient: string | null = null) {
  if (actor?.automation) return
  if (!EVENTS[type]) throw new Error(`unknown automation event ${type}`)
  let clientId: string | null = forClient
  if (projectId) {
    const [p] = await db.select({ clientId: projects.clientId }).from(projects).where(eq(projects.id, projectId))
    clientId = p?.clientId ?? null
  }
  await db.insert(automationEvents).values({
    type,
    actorId: actor?.userId ?? null,
    actorKind: !actor ? 'person' : actor.role === 'client' ? 'client' : actor.kind,
    projectId,
    clientId,
    data,
  })
}

/** The safe fields of a task for its events (catalogue 03): never the description. */
export function taskEventData(t: { id: string, title: string, status: string, priority: string, assigneeId: string | null, dueDate: string | null, milestoneId: string | null }) {
  return { taskId: t.id, title: t.title, status: t.status, priority: t.priority, assigneeId: t.assigneeId, dueDate: t.dueDate, milestoneId: t.milestoneId }
}

// A client's «Activitat» (v0.38.0, visual-redesign OR-12): what was logged (meetings, calls, notes, emails) and what
// happened (stage changes, steps done, cancelled or turned into a task, offers sent, won or lost), newest first, each with
// its author and date. The events come from the audit trail; «Desfés» reverts one while its state still matches and
// retires it (and its own undo) from the feed. Internal only; amounts never appear here.
import { and, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../../database'
import { auditEvents, clientAccounts, clientActivities, clientNextSteps, plannedProjects, user } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { listActivities } from './activities'
import { emitStageChanged } from './board'

const requireInternal = (actor: Actor) => { if (actor.role === 'client') fail(403, 'forbidden') }

export type FeedAction = 'stage' | 'step_done' | 'step_cancelled' | 'step_converted' | 'offer_sent' | 'offer_won' | 'offer_lost'
// `next_step.reopen` is only read to know which step events were undone.
const ACTIONS = ['client.stage', 'next_step.done', 'next_step.cancel', 'next_step.convert', 'next_step.reopen', 'planned_project.status'] as const

interface Changes { from?: string, to?: string, reason?: string, withNote?: boolean, next?: string, undoOf?: string, taskId?: string }
type EventRow = { id: string, action: string, resourceId: string, changes: unknown, at: Date, actorId: string | null, actorName: string | null }

async function requireClient(db: DbOrTx, id: string) {
  const [c] = await db.select().from(clientAccounts).where(eq(clientAccounts.id, id))
  return c ?? notFound()
}

/** The audit events of this client, its steps and its offers, oldest first. */
async function eventsOf(db: DbOrTx, clientId: string) {
  const [steps, offers] = await Promise.all([
    db.select().from(clientNextSteps).where(eq(clientNextSteps.clientId, clientId)),
    db.select().from(plannedProjects).where(eq(plannedProjects.clientId, clientId)),
  ])
  const ids = [clientId, ...steps.map(s => s.id), ...offers.map(o => o.id)]
  const rows: EventRow[] = await db.select({ id: auditEvents.id, action: auditEvents.action, resourceId: auditEvents.resourceId, changes: auditEvents.changes, at: auditEvents.at, actorId: auditEvents.actorId, actorName: user.name })
    .from(auditEvents).leftJoin(user, eq(user.id, auditEvents.actorId))
    .where(and(inArray(auditEvents.action, [...ACTIONS]), inArray(auditEvents.resourceId, ids), or(
      and(eq(auditEvents.resourceType, 'client'), eq(auditEvents.resourceId, clientId)),
      inArray(auditEvents.resourceType, ['client_next_step', 'planned_project']),
    ))).orderBy(auditEvents.at, auditEvents.id)
  return { rows, steps: new Map(steps.map(s => [s.id, s])), offers: new Map(offers.map(o => [o.id, o])) }
}

function actionOf(r: EventRow): FeedAction | null {
  const c = (r.changes ?? {}) as Changes
  if (r.action === 'client.stage') return c.from === c.to ? null : 'stage'
  if (r.action === 'next_step.done') return 'step_done'
  if (r.action === 'next_step.cancel') return 'step_cancelled'
  if (r.action === 'next_step.convert') return 'step_converted'
  if (r.action === 'planned_project.status') return c.to === 'sent' ? 'offer_sent' : c.to === 'won' ? 'offer_won' : c.to === 'lost' ? 'offer_lost' : null
  return null
}

/** The events still in the feed: neither undone nor an undo; each one says whether «Desfés» can revert it now. */
async function liveEvents(db: DbOrTx, client: typeof clientAccounts.$inferSelect) {
  const { rows, steps, offers } = await eventsOf(db, client.id)
  const undone = new Set(rows.map(r => (r.changes as Changes | null)?.undoOf).filter((x): x is string => !!x))
  const live = rows.filter(r => !(r.changes as Changes | null)?.undoOf && !undone.has(r.id) && actionOf(r))
  // Only the newest live event of a resource can be undone, and only while what it did is still so.
  const newest = new Map<string, string>()
  for (const r of live) newest.set(r.resourceId, r.id)
  const undoable = (r: EventRow) => {
    if (newest.get(r.resourceId) !== r.id) return false
    const c = (r.changes ?? {}) as Changes
    switch (actionOf(r)) {
      case 'stage': return client.stage === c.to && c.from !== 'lost'
      case 'step_done': return steps.get(r.resourceId)?.status === 'done' && !steps.get(r.resourceId)?.taskId
      case 'step_cancelled': return steps.get(r.resourceId)?.status === 'cancelled'
      case 'offer_sent': return offers.get(r.resourceId)?.status === 'sent' && !offers.get(r.resourceId)?.archivedAt && c.from === 'idea'
      case 'offer_lost': return offers.get(r.resourceId)?.status === 'lost' && !offers.get(r.resourceId)?.archivedAt
      default: return false // a won offer has a project; a converted step has a task: neither goes back from here
    }
  }
  return { live, undoable, steps, offers }
}

/**
 * The feed, newest first: activities (the note a step was done with goes inside that step's entry, not twice) and
 * events. `limit` counts entries; `total` says how many there are.
 */
export async function clientFeed(actor: Actor, clientId: string, f: { limit?: number } = {}) {
  requireInternal(actor)
  const db = getDb()
  const client = await requireClient(db, clientId)
  const [{ live, undoable, steps, offers }, acts] = await Promise.all([liveEvents(db, client), listActivities(actor, clientId, { limit: 500 })])
  const notes = new Map(acts.map(a => [a.id, a]))
  const inSteps = new Set<string>()
  const events = live.map((r) => {
    const c = (r.changes ?? {}) as Changes
    const action = actionOf(r)!
    const step = steps.get(r.resourceId)
    const offer = offers.get(r.resourceId)
    const note = action === 'step_done' && step?.activityId ? notes.get(step.activityId) : undefined
    if (note) inSteps.add(note.id)
    return {
      type: 'event' as const, id: r.id, at: r.at, authorId: r.actorId, authorName: r.actorName,
      event: {
        action, resourceId: r.resourceId, from: c.from ?? null, to: c.to ?? null, reason: c.reason ?? null,
        title: step?.title ?? offer?.name ?? null, note: note?.body ?? (action === 'stage' && c.to === 'lost' && client.stage === 'lost' ? client.lostNote : action === 'offer_lost' ? offer?.lostNote ?? null : null),
        undo: undoable(r),
      },
    }
  })
  const activities = acts.filter(a => !inSteps.has(a.id)).map(a => ({ type: 'activity' as const, id: a.id, at: a.occurredAt, authorId: a.authorId, authorName: a.authorName, activity: a }))
  const all = [...events, ...activities].sort((x, y) => y.at.getTime() - x.at.getTime() || y.id.localeCompare(x.id))
  return { total: all.length, items: all.slice(0, Math.min(f.limit ?? 50, 200)) }
}

/**
 * «Desfés» on a feed entry: a stage move goes back (a move into Lost back to where it was; a move out of Lost is not
 * undone here, its reason and note are gone), a step done or cancelled opens again (its note is archived and the step
 * created with it is cancelled), an offer sent goes back to idea and a lost one to what it was. Refused once something
 * else happened to it (`409 undo_stale`). The undo is audited with `undoOf`, and both leave the feed.
 */
export async function undoEvent(actor: Actor, clientId: string, eventId: string) {
  requireInternal(actor)
  const db = getDb()
  await db.transaction(async (tx) => {
    // One undo at a time per client: the checks below read the state the revert then writes.
    await tx.execute(sql`select 1 from ${clientAccounts} where ${clientAccounts.id} = ${clientId} for update`)
    const client = await requireClient(tx, clientId)
    const { live, undoable, steps, offers } = await liveEvents(tx, client)
    const r = live.find(x => x.id === eventId)
    if (!r) notFound()
    if (!undoable(r!)) fail(409, 'undo_stale')
    const c = (r!.changes ?? {}) as Changes
    const now = new Date()
    switch (actionOf(r!)) {
      case 'stage': {
        await tx.update(clientAccounts).set({ stage: c.from as typeof client.stage, stageChangedAt: now, lostReason: null, lostNote: null, version: sql`${clientAccounts.version} + 1`, updatedAt: now }).where(eq(clientAccounts.id, clientId))
        await audit(tx, actor, 'client.stage', 'client', clientId, { from: c.to, to: c.from, undoOf: r!.id })
        await emitStageChanged(tx, actor, client, c.from!, null)
        break
      }
      case 'step_done':
      case 'step_cancelled': {
        const s = steps.get(r!.resourceId)!
        await tx.update(clientNextSteps).set({ status: 'open', doneAt: null, doneBy: null, activityId: null, cancelReason: null, version: sql`${clientNextSteps.version} + 1`, updatedAt: now }).where(eq(clientNextSteps.id, s.id))
        if (s.activityId) await tx.update(clientActivities).set({ archivedAt: now, archivedBy: actor.userId, version: sql`${clientActivities.version} + 1`, updatedAt: now }).where(and(eq(clientActivities.id, s.activityId), isNull(clientActivities.archivedAt)))
        if (c.next) await tx.update(clientNextSteps).set({ status: 'cancelled', doneAt: now, doneBy: actor.userId, version: sql`${clientNextSteps.version} + 1`, updatedAt: now }).where(and(eq(clientNextSteps.id, c.next), eq(clientNextSteps.status, 'open')))
        await audit(tx, actor, 'next_step.reopen', 'client_next_step', s.id, { undoOf: r!.id, ...(c.next ? { cancelled: c.next } : {}) })
        break
      }
      case 'offer_sent':
      case 'offer_lost': {
        const o = offers.get(r!.resourceId)!
        const back = actionOf(r!) === 'offer_sent' ? 'idea' : (c.from as 'idea' | 'sent')
        await tx.update(plannedProjects).set({ status: back, ...(back === 'idea' ? { sentOn: null } : {}), lostReason: null, lostNote: null, version: sql`${plannedProjects.version} + 1`, updatedAt: now }).where(eq(plannedProjects.id, o.id))
        await audit(tx, actor, 'planned_project.status', 'planned_project', o.id, { from: o.status, to: back, undoOf: r!.id })
        break
      }
    }
  })
  return clientFeed(actor, clientId, { limit: 5 })
}

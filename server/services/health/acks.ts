// Acknowledging a health signal (v0.30.0, project-health OR-3): the project's owner or an admin, people only, says
// why an active signal is known and until when it should not count. It ends by itself when `until` arrives or the
// signal worsens (evaluate.ts); withdrawing it ends it now. Every change is audited (never the reason's text).
import { and, eq, isNull } from 'drizzle-orm'
import { getDb } from '../../database'
import { projectHealthAcks } from '../../database/schema'
import type { HealthSignal } from '../../database/schema/health'
import { addDays } from '../../../shared/utils/tz'
import { requirePerson, type Actor } from '../access/actor'
import { audit } from '../audit'
import { onceByKey } from '../idempotency'
import { fail, notFound, pgCode } from '../errors'
import { requireVisibleProject } from '../projects'
import { getProjectHealth, personReading } from './check'
import { ackKeys } from './signals'

/** How far an acknowledgement may reach (project-health 03): from tomorrow to today + 30; the form proposes today + 14. */
export const ACK_MAX_DAYS = 30
export const ACK_DEFAULT_DAYS = 14

/** The project's owner or an admin, and only people (the contract says `personOnly` too). 404 if not visible. */
async function requireAckManager(actor: Actor, projectId: string) {
  requirePerson(actor)
  const p = await requireVisibleProject(actor, projectId)
  if (actor.role !== 'admin' && p.ownerId !== actor.userId) fail(403, 'forbidden')
  return p
}

/** `reason` is the optional note (visual-redesign 03): only readers with the finance permission see it. */
export interface AckInput { signal: HealthSignal, reason?: string | null, until: string }

/**
 * POST /projects/{id}/health/acknowledgements: the signal must be active in the reader's reading now. With an
 * `Idempotency-Key`, a retry returns the health again instead of `already_acknowledged`.
 */
export async function acknowledgeSignal(actor: Actor, projectId: string, input: AckInput, key?: string, now = new Date()) {
  const p = await requireAckManager(actor, projectId)
  // Read before the transaction: the reading takes its own connections (its evaluation's lock, the finance summary), and
  // holding one here while it waits for another would starve the pool under concurrent acknowledgements. The unique
  // index on the active acknowledgement re-checks the one thing that may have changed meanwhile.
  const { full, finance, today } = await personReading(actor, p, now)
  await onceByKey(actor.userId, key, `health.acknowledge:${projectId}`, async (tx) => {
    if (input.until <= today || input.until > addDays(today, ACK_MAX_DAYS)) fail(400, 'invalid_until', { min: addDays(today, 1), max: addDays(today, ACK_MAX_DAYS) })
    const s = full.find(x => x.code === input.signal)
    if (s?.state === 'acknowledged') fail(409, 'already_acknowledged')
    if (!s || s.state !== 'active' || !s.level) fail(409, 'signal_not_active')
    const reason = input.reason?.trim() || null
    // A savepoint: a concurrent acknowledgement of the same signal is a clean 409, not an aborted transaction.
    const row = await tx.transaction(async (sp) => {
      const [r] = await sp.insert(projectHealthAcks).values({
        projectId, signal: input.signal, reason, until: input.until, levelAt: s!.level!, itemsAt: ackKeys(s!, finance), createdBy: actor.userId,
      }).returning({ id: projectHealthAcks.id })
      return r!
    }).catch((err: unknown) => (pgCode(err) === '23505' ? fail(409, 'already_acknowledged') : Promise.reject(err)))
    await audit(tx, actor, 'project_health.acknowledge', 'project', projectId, { signal: input.signal, until: input.until, ackId: row.id })
    return { ackId: row.id }
  })
  // The level is evaluated again (the team reading is stored if it changed) and returned.
  return getProjectHealth(actor, projectId, now)
}

/** DELETE /projects/{id}/health/acknowledgements/{signal}: ends the active acknowledgement now; the signal counts again. */
export async function withdrawAcknowledgement(actor: Actor, projectId: string, signal: HealthSignal, now = new Date()) {
  await requireAckManager(actor, projectId)
  await getDb().transaction(async (tx) => {
    const [row] = await tx.update(projectHealthAcks).set({ endedAt: now, endedBy: actor.userId, endReason: 'withdrawn' })
      .where(and(eq(projectHealthAcks.projectId, projectId), eq(projectHealthAcks.signal, signal), isNull(projectHealthAcks.endedAt)))
      .returning({ id: projectHealthAcks.id })
    if (!row) notFound()
    await audit(tx, actor, 'project_health.withdraw', 'project', projectId, { signal, ackId: row!.id })
  })
  return getProjectHealth(actor, projectId, now)
}

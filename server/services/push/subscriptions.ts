// A person's devices with push on (installable-app 06). A device is one browser or installed app: it is registered
// from a browser session and lives as long as that session does (the row goes with the session: sign-out, revocation,
// deactivation). The endpoint is a credential: it is stored to send, and never returned, logged or audited.
import { and, asc, count, eq, gt, ne } from 'drizzle-orm'
import ca from '../../../i18n/locales/ca.json'
import { getDb, type DbOrTx } from '../../database'
import { pushSubscriptions, session, user } from '../../database/schema'
import { requireInternal, requirePerson, type Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { getSettings } from '../settings'
import { validSubscriptionKeys } from './encrypt'
import { allowedPushEndpoint } from './hosts'
import { deliverPush } from './outbox'
import { vapidConfig } from './vapid'

/** Enough for every browser and phone of one person; keeps one account from making the server fan out without bound. */
export const MAX_DEVICES = 10

export interface DeviceInput {
  endpoint: string, keys: { p256dh: string, auth: string }, label?: string | null
  /** The app re-sending its subscription when it opens: only a device the server still knows is updated, none is created. */
  refresh?: boolean
}
type Row = typeof pushSubscriptions.$inferSelect

/** What the API shows of a device. `current`: it is the device of the browser session making the request. */
const view = (r: Row, actor: Actor) => ({ id: r.id, label: r.label, createdAt: r.createdAt, lastSuccessAt: r.lastSuccessAt, current: !!actor.sessionId && r.sessionId === actor.sessionId })

/** «Safari · iPhone»: enough to tell devices apart in the list, from the browser's own description of itself. */
export function deviceLabel(userAgent: string | undefined) {
  if (!userAgent) return null
  const browser = /Edg(e|A|iOS)?\//.test(userAgent) ? 'Edge' : /Firefox\/|FxiOS\//.test(userAgent) ? 'Firefox' : /Chrome\/|CriOS\//.test(userAgent) ? 'Chrome' : /Safari\//.test(userAgent) ? 'Safari' : null
  const device = /iPhone/.test(userAgent) ? 'iPhone' : /iPad/.test(userAgent) ? 'iPad' : /Android/.test(userAgent) ? 'Android' : /Macintosh/.test(userAgent) ? 'Mac' : /Windows/.test(userAgent) ? 'Windows' : /Linux/.test(userAgent) ? 'Linux' : null
  return [browser, device].filter(Boolean).join(' · ') || null
}

export async function listDevices(actor: Actor) {
  requireInternal(actor)
  const rows = await getDb().select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, actor.userId)).orderBy(asc(pushSubscriptions.createdAt))
  return rows.map(r => view(r, actor))
}

/**
 * Turn push on for the browser of this session, or refresh its subscription (idempotent by endpoint). People only and
 * with a browser session: a token or an agent has no device. One session has one device: a new endpoint from the same
 * session replaces the old one (browsers renew subscriptions). An endpoint that belonged to someone else (a shared
 * computer) starts again as this person's, without what was queued for the other.
 *
 * `refresh` is what the app sends by itself when it opens (and the worker when the browser renews the subscription).
 * The stored device is the person's consent, so a refresh never creates one: it updates the device that has this
 * endpoint, or the device of this session (a renewed endpoint), and otherwise answers `push_device_unknown` — a device
 * removed from another browser, or one whose session has ended (signed out, revoked or expired), only comes back when
 * the person turns push on.
 */
export async function registerDevice(actor: Actor, input: DeviceInput, userAgent?: string) {
  requireInternal(actor)
  requirePerson(actor)
  if (!actor.sessionId) fail(403, 'token_not_allowed')
  if (!vapidConfig()) fail(409, 'push_not_configured')
  if (!allowedPushEndpoint(input.endpoint)) fail(400, 'push_endpoint_not_allowed')
  if (!validSubscriptionKeys(input.keys)) fail(400, 'invalid_subscription_keys')
  const sessionId = actor.sessionId!
  const label = input.label?.trim() || deviceLabel(userAgent)
  const device = await getDb().transaction(async (tx) => {
    const now = new Date()
    // One registration at a time per person, so the count below is the count when the row goes in. Locks are always
    // taken in this order — the person, the session, the devices — which is also the order of deactivating an account.
    // «No key update»: it waits for another registration, not for rows that merely reference the person.
    await tx.select({ id: user.id }).from(user).where(eq(user.id, actor.userId)).for('no key update')
    // The session must be alive in this same transaction: a device never outlives the session it belongs to.
    const [s] = await tx.select({ id: session.id }).from(session).where(and(eq(session.id, sessionId), eq(session.userId, actor.userId), gt(session.expiresAt, now))).for('update')
    if (!s) fail(401, 'unauthenticated')
    const [existing] = await tx.select().from(pushSubscriptions).where(eq(pushSubscriptions.endpoint, input.endpoint)).for('update')
    const values = { sessionId, p256dh: input.keys.p256dh, auth: input.keys.auth, label, lastError: null, updatedAt: now }
    if (input.refresh && existing?.userId !== actor.userId) {
      // Someone else's endpoint is never taken by a refresh; a new endpoint is only accepted for this session's device.
      const [mine] = existing ? [] : await tx.select().from(pushSubscriptions).where(and(eq(pushSubscriptions.sessionId, sessionId), eq(pushSubscriptions.userId, actor.userId))).for('update')
      if (!mine) return null
      const [row] = await tx.update(pushSubscriptions).set({ ...values, endpoint: input.endpoint, label: input.label?.trim() || mine.label || label }).where(eq(pushSubscriptions.id, mine.id)).returning()
      return view(row!, actor)
    }
    if (input.refresh && existing && existing.sessionId !== sessionId) {
      // The device belongs to another session of this person. While that session lives the consent stands and the
      // device follows the person here (same browser, signed in again); once it has ended the device ended with it,
      // even if nothing has removed its row yet: it goes now, and only the person's click brings push back.
      const [alive] = await tx.select({ id: session.id }).from(session).where(and(eq(session.id, existing.sessionId), gt(session.expiresAt, now)))
      if (!alive) {
        await tx.delete(pushSubscriptions).where(eq(pushSubscriptions.id, existing.id))
        return null
      }
    }
    if (existing?.userId === actor.userId) {
      await tx.delete(pushSubscriptions).where(and(eq(pushSubscriptions.sessionId, sessionId), ne(pushSubscriptions.id, existing.id)))
      // A refresh (the app re-sends its subscription every time it opens) keeps the name the person gave.
      const [row] = await tx.update(pushSubscriptions).set({ ...values, label: input.label?.trim() || existing.label || label }).where(eq(pushSubscriptions.id, existing.id)).returning()
      return view(row!, actor)
    }
    if (existing) await tx.delete(pushSubscriptions).where(eq(pushSubscriptions.id, existing.id))
    await tx.delete(pushSubscriptions).where(eq(pushSubscriptions.sessionId, sessionId))
    const [{ n }] = await tx.select({ n: count() }).from(pushSubscriptions).where(eq(pushSubscriptions.userId, actor.userId)) as [{ n: number }]
    if (n >= MAX_DEVICES) fail(409, 'too_many_push_devices')
    const [row] = await tx.insert(pushSubscriptions).values({ userId: actor.userId, endpoint: input.endpoint, ...values }).returning()
    await audit(tx, actor, 'push_device.register', 'push_subscription', row!.id, { label })
    return view(row!, actor)
  })
  // Outside the transaction, so removing a stale device above is kept.
  return device ?? fail(409, 'push_device_unknown')
}

async function own(db: DbOrTx, actor: Actor, id: string) {
  requireInternal(actor)
  const [row] = await db.select().from(pushSubscriptions).where(and(eq(pushSubscriptions.id, id), eq(pushSubscriptions.userId, actor.userId)))
  return row ?? notFound()
}

/** Turn push off for one of my devices (from any of them: a lost phone is removed from the computer). */
export async function removeDevice(actor: Actor, id: string) {
  const db = getDb()
  const row = await own(db, actor, id)
  await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, row.id))
  await audit(db, actor, 'push_device.remove', 'push_subscription', row.id, { label: row.label })
  return { ok: true as const }
}

/**
 * Send a test notification to one of my devices now, outside the queue, and say what the push service answered.
 * `sent` means accepted by the service, not shown on the device. `gone`: the device no longer exists and was removed.
 */
export async function testDevice(actor: Actor, id: string) {
  const db = getDb()
  const row = await own(db, actor, id)
  if (!vapidConfig()) fail(409, 'push_not_configured')
  const { locale } = await getSettings(db)
  // A test is for now: not worth delivering to a device that comes back tomorrow.
  const o = await deliverPush(db, row, { title: ca.notify.pushTest, path: '/settings?tab=notifications', tag: 'push_test' }, { ttlSeconds: 60, locale })
  const result = { status: o.result === 'retry' ? 'failed' as const : o.result, code: o.result === 'sent' ? null : o.code }
  await audit(db, actor, 'push_device.test', 'push_subscription', row.id, result)
  return result
}

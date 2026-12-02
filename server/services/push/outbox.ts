// Push queue (installable-app 06). `notify()` writes one row per device inside its own transaction; the worker sends
// them later, so a push failure never fails the action. Best effort: retried with backoff, dropped once the notice is
// read, too old or its kind turned off by the person. The bell stays the reference. Only ids, kinds and short codes are
// ever logged.
import { createHash } from 'node:crypto'
import { and, asc, eq, gt, inArray, lte } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../../database'
import { notificationPreferences, notifications, pushOutbox, pushSubscriptions, session, user } from '../../database/schema'
import { countUnread, pushOn } from '../notifications'
import { notificationHeadline } from '../notify-text'
import { getSettings } from '../settings'
import { sendPush, type PushOutcome, type PushTarget } from './send'
import { vapidConfig } from './vapid'

export const MAX_ATTEMPTS = 5
const HOUR = 3600_000
/** How long a notice is worth pushing: a day; an hour for «your timer has been running for long». */
export const pushLifetimeMs = (kind: string) => (kind === 'long_session' ? HOUR : 24 * HOUR)
const appUrl = () => (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, '')

/**
 * The message a device receives, encrypted: a Declarative Web Push document (Push API §3.3, WebKit). Safari shows it
 * by itself; everywhere else the service worker parses exactly this and calls `showNotification`:
 *
 *   { "web_push": 8030,
 *     "notification": { "title": "T'han assignat la tasca «Logo»", "navigate": "https://app.example/tasks?task=…",
 *                       "tag": "task_assigned:task:<id>", "lang": "ca", "app_badge": "3" },
 *     "app_badge": "3" }
 *
 * `title` is the bell's headline (the resource's name, never content); `navigate` is an absolute address of this
 * installation; `tag` replaces an earlier notice about the same thing on the device; `app_badge` is the person's
 * unread count as a decimal string, inside `notification` (WebKit's example) and at the top level (other drafts).
 */
interface PushPayload {
  web_push: 8030
  notification: { title: string, navigate: string, tag: string, lang: string, app_badge: string }
  app_badge: string
}
function pushPayload(n: { title: string, path: string, tag: string }, lang: string, unread: number): PushPayload {
  const badge = String(unread)
  return { web_push: 8030, notification: { title: n.title, navigate: `${appUrl()}${n.path}`, tag: n.tag, lang, app_badge: badge }, app_badge: badge }
}

/** Not encrypted on the wire, so it says nothing: a digest of the tag, hexadecimal (Mozilla only takes [A-Za-z0-9]). */
const pushTopic = (tag: string) => createHash('sha256').update(tag).digest('hex').slice(0, 32)

/** Queue a notification for every device of the person whose session is still alive. Nothing without VAPID keys. */
export async function enqueuePush(db: DbOrTx, n: { notificationId: string, userId: string, kind: string }, now = new Date()) {
  if (!vapidConfig()) return 0
  const devices = await db.select({ id: pushSubscriptions.id }).from(pushSubscriptions)
    .innerJoin(session, eq(session.id, pushSubscriptions.sessionId))
    .where(and(eq(pushSubscriptions.userId, n.userId), gt(session.expiresAt, now)))
  if (!devices.length) return 0
  const expiresAt = new Date(now.getTime() + pushLifetimeMs(n.kind))
  await db.insert(pushOutbox).values(devices.map(d => ({ notificationId: n.notificationId, subscriptionId: d.id, nextAttemptAt: now, expiresAt })))
  return devices.length
}

/** What happened to a subscription after a send: remembered on the row (a code, never the endpoint), or the row removed. */
async function recordOutcome(db: DbOrTx, subscriptionId: string, o: PushOutcome, now: Date) {
  if (o.result === 'gone') await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, subscriptionId))
  else if (o.result === 'sent') await db.update(pushSubscriptions).set({ lastSuccessAt: now, lastError: null, updatedAt: now }).where(eq(pushSubscriptions.id, subscriptionId))
  else await db.update(pushSubscriptions).set({ lastError: o.code, updatedAt: now }).where(eq(pushSubscriptions.id, subscriptionId))
}

/** A device as stored: where to send, and whose unread count goes on the icon. */
type Device = PushTarget & { id: string, userId: string }

/**
 * One notice to one device, now: the payload with the person's unread count, the request, and what the answer means
 * for the device (remembered on its row; removed when the push service says it is gone). The queue and «Envia una
 * prova» both deliver through here.
 */
export async function deliverPush(db: DbOrTx, device: Device, notice: { title: string, path: string, tag: string }, opts: { ttlSeconds: number, locale: string, now?: Date }): Promise<PushOutcome> {
  const o = await sendPush(device, {
    payload: pushPayload(notice, opts.locale, await countUnread(db, device.userId)),
    ttlSeconds: opts.ttlSeconds,
    topic: pushTopic(notice.tag),
  })
  await recordOutcome(db, device.id, o, opts.now ?? new Date())
  return o
}

/** `Retry-After` (seconds or a date) when the service gave one, else 2, 4, 8… minutes; never more than an hour. */
function nextAttempt(attempts: number, retryAfter: string | null, now: Date) {
  const seconds = retryAfter && /^\d+$/.test(retryAfter.trim()) ? Number(retryAfter) : retryAfter ? (Date.parse(retryAfter) - now.getTime()) / 1000 : NaN
  const wait = Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 2 ** attempts * 60_000
  return new Date(now.getTime() + Math.min(wait, HOUR))
}

export interface PushRun { sent: number, gone: number, retried: number, failed: number, skipped: number }

/**
 * One pass of the queue. Rows are claimed with SKIP LOCKED and leased for 10 minutes, so several replicas never send
 * twice and no transaction stays open during a request. Tests call it directly.
 */
export async function processPushOutbox(now = new Date(), limit = 20): Promise<PushRun> {
  const run: PushRun = { sent: 0, gone: 0, retried: 0, failed: 0, skipped: 0 }
  if (!vapidConfig()) return run
  const db = getDb()
  const claimed = await db.transaction(async (tx) => {
    const rows = await tx.select().from(pushOutbox).where(and(eq(pushOutbox.status, 'pending'), lte(pushOutbox.nextAttemptAt, now)))
      .orderBy(asc(pushOutbox.nextAttemptAt)).limit(limit).for('update', { skipLocked: true })
    if (rows.length) await tx.update(pushOutbox).set({ nextAttemptAt: new Date(now.getTime() + 10 * 60_000) }).where(inArray(pushOutbox.id, rows.map(r => r.id)))
    return rows
  })
  const { locale } = await getSettings(db)
  for (const row of claimed) {
    const close = (status: 'sent' | 'failed', attempts: number, code: string | null) =>
      db.update(pushOutbox).set({ status, attempts, lastError: code, sentAt: status === 'sent' ? now : null, updatedAt: now }).where(eq(pushOutbox.id, row.id))
    const [d] = await db.select({
      sub: pushSubscriptions, n: notifications, sessionExpiresAt: session.expiresAt, banned: user.banned, kind: user.kind, role: user.role,
      chosen: notificationPreferences.push,
    }).from(pushSubscriptions)
      .innerJoin(session, eq(session.id, pushSubscriptions.sessionId))
      .innerJoin(user, eq(user.id, pushSubscriptions.userId))
      .innerJoin(notifications, eq(notifications.id, row.notificationId))
      .leftJoin(notificationPreferences, and(eq(notificationPreferences.userId, pushSubscriptions.userId), eq(notificationPreferences.kind, notifications.kind)))
      .where(eq(pushSubscriptions.id, row.subscriptionId))
    if (!d) continue // the device or the notice was removed meanwhile (the row went with it)
    // A device only receives while the session that registered it lives and its person is an active team member.
    if (d.sessionExpiresAt <= now || d.banned || d.kind !== 'person' || d.role === 'client') {
      await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, d.sub.id))
      run.gone++
      continue
    }
    // Not to be sent any more: already read in the app, older than its lifetime, or the person has turned this kind's
    // push off since it was queued (a retry can come much later than the notice).
    const stale = d.n.readAt ? 'already_read' : row.expiresAt <= now ? 'expired' : !pushOn(d.n.kind, d.chosen) ? 'push_off' : null
    if (stale) {
      await close('failed', row.attempts, stale)
      run.skipped++
      continue
    }
    const notice = { title: notificationHeadline(d.n.kind, d.n.title), path: d.n.path, tag: `${d.n.kind}:${d.n.resourceType}:${d.n.resourceId}` }
    const o = await deliverPush(db, d.sub, notice, { ttlSeconds: (row.expiresAt.getTime() - now.getTime()) / 1000, locale, now })
    const attempts = row.attempts + 1
    if (o.result === 'sent') { await close('sent', attempts, null); run.sent++ }
    else if (o.result === 'gone') run.gone++ // the row went with the subscription
    else {
      const next = o.result === 'retry' && attempts < MAX_ATTEMPTS ? nextAttempt(attempts, o.retryAfter, now) : null
      if (next && next < row.expiresAt) {
        await db.update(pushOutbox).set({ attempts, lastError: o.code, nextAttemptAt: next, updatedAt: now }).where(eq(pushOutbox.id, row.id))
        run.retried++
      }
      else {
        await close('failed', attempts, o.code)
        run.failed++
        console.error('[push] send failed', { id: row.id, kind: d.n.kind, attempts, code: o.code })
      }
    }
  }
  return run
}

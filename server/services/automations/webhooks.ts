// Signed webhooks (automatitzacions 01, 06). Standard Webhooks on node:crypto: `webhook-id` (stable across retries),
// `webhook-timestamp` (per attempt) and `webhook-signature: v1,<base64 HMAC-SHA256(id.timestamp.body)>` with a
// `whsec_` secret per destination, two signatures while a rotation lasts (7 days). Only admins manage destinations;
// project owners may only pick one by name in their rules. Outbound requests go through safeFetch (public https, address
// checked at connection time, no redirects, 15 s). Secrets live encrypted and are shown once; response bodies and
// headers are never stored.
import { createHmac, randomBytes } from 'node:crypto'
import { and, asc, desc, eq, inArray, lte, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../../database'
import { automationRules, user, webhookDeliveries, webhookDestinations } from '../../database/schema'
import { requireAdmin, type Actor } from '../access/actor'
import { audit } from '../audit'
import { decryptSecret, encryptionAvailable, encryptSecret } from '../calendar-sync/crypto'
import { fail, notFound } from '../errors'
import { assertPublicHttps, safeFetch, UnsafeUrlError } from '../net'
import { notify, recipient } from '../notifications'
import type { Envelope } from './evaluate'

type Destination = typeof webhookDestinations.$inferSelect
const ROTATION_MS = 7 * 86_400_000
const FAILING_DISABLE_MS = 3 * 86_400_000
export const MAX_ATTEMPTS = 10
/** Seconds to wait after attempt n (1-based) fails: ~3 days in total, with ±10 % jitter (Standard Webhooks example). */
const BACKOFF_S = [5, 300, 1800, 7200, 18_000, 36_000, 50_400, 72_000, 86_400]
/** Headers a destination cannot set (they belong to HTTP or to the signature). `Authorization` is allowed (n8n). */
const RESERVED_HEADERS = /^(host|content-type|content-length|user-agent|connection|transfer-encoding|cookie|webhook-.*)$/i

export const webhooksAvailable = () => encryptionAvailable(undefined, 'webhooks')
export const newSecret = () => `whsec_${randomBytes(32).toString('base64')}`

/** One `v1,` signature per secret (the current one first). */
export function signatures(secrets: string[], id: string, timestamp: number, body: string) {
  return secrets.map(s => `v1,${createHmac('sha256', Buffer.from(s.replace(/^whsec_/, ''), 'base64')).update(`${id}.${timestamp}.${body}`).digest('base64')}`).join(' ')
}

// ---- transport (replaceable in tests)
export interface WebhookResponse { status: number, retryAfter: string | null }
export type WebhookTransport = (url: string, init: { headers: Record<string, string>, body: string }) => Promise<WebhookResponse>
const httpTransport: WebhookTransport = async (url, init) => {
  const res = await safeFetch(url, { method: 'POST', headers: init.headers, body: init.body }, { maxRedirects: 0, timeoutMs: 15_000 })
  await res.body?.cancel().catch(() => undefined) // never read or keep what the receiver answers
  return { status: res.status, retryAfter: res.headers.get('retry-after') }
}
let transport: WebhookTransport = httpTransport
export function setWebhookTransport(t: WebhookTransport | null) { transport = t ?? httpTransport }

function errorCodeOf(err: unknown) {
  if (err instanceof UnsafeUrlError) return err.message === 'too_many_redirects' ? 'redirect' : 'webhook_invalid_url'
  const name = (err as Error)?.name
  if (name === 'TimeoutError' || name === 'AbortError') return 'timeout'
  return 'network'
}

async function send(d: Destination, id: string, body: string, now = new Date()) {
  const secrets = [decryptSecret(d.secretEnc, 'webhooks')]
  if (d.previousSecretEnc && d.previousSecretExpiresAt && d.previousSecretExpiresAt > now) secrets.push(decryptSecret(d.previousSecretEnc, 'webhooks'))
  const timestamp = Math.floor(now.getTime() / 1000)
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'user-agent': 'Whitespring-Webhooks/1',
    'webhook-id': id,
    'webhook-timestamp': String(timestamp),
    'webhook-signature': signatures(secrets, id, timestamp, body),
  }
  if (d.headerName && d.headerValueEnc) headers[d.headerName] = decryptSecret(d.headerValueEnc, 'webhooks')
  const started = Date.now()
  try {
    const r = await transport(d.url, { headers, body })
    return { ok: r.status >= 200 && r.status < 300, status: r.status, code: r.status >= 200 && r.status < 300 ? null : `http_${r.status}`, retryAfter: r.retryAfter, durationMs: Date.now() - started }
  }
  catch (err) {
    return { ok: false, status: null, code: errorCodeOf(err), retryAfter: null, durationMs: Date.now() - started }
  }
}

// ---- destinations (admin)

const view = (d: Destination & { createdByName?: string }) => ({
  id: d.id, name: d.name, url: d.url, status: d.status, disabledReason: d.disabledReason,
  headerName: d.headerName, rotating: !!(d.previousSecretExpiresAt && d.previousSecretExpiresAt > new Date()),
  failingSince: d.failingSince, version: d.version, createdAt: d.createdAt, updatedAt: d.updatedAt,
})

async function requireDestination(id: string, db: DbOrTx = getDb()) {
  const [d] = await db.select().from(webhookDestinations).where(eq(webhookDestinations.id, id))
  return d ?? notFound()
}

/** Admins see everything but secrets; other people only the names of enabled destinations (to pick one in a rule). */
export async function listWebhooks(actor: Actor) {
  if (actor.role === 'client') fail(403, 'forbidden')
  const rows = await getDb().select().from(webhookDestinations).where(sql`${webhookDestinations.status} <> 'archived'`).orderBy(asc(webhookDestinations.name))
  if (actor.role === 'admin' && actor.kind === 'person') return rows.map(view)
  return rows.filter(r => r.status === 'enabled').map(r => ({ id: r.id, name: r.name, status: r.status }))
}

async function checkUrl(url: string) {
  await assertPublicHttps(url).catch(() => fail(400, 'webhook_invalid_url'))
}
function checkHeader(name: string | null | undefined) {
  if (name && (!/^[A-Za-z0-9-]{1,64}$/.test(name) || RESERVED_HEADERS.test(name))) fail(400, 'validation_error', { issues: [{ path: 'headerName', code: 'invalid_value' }] })
}
const requireAvailable = () => { if (!webhooksAvailable()) fail(503, 'webhooks_unavailable') }

export interface WebhookInput { name: string, url: string, headerName?: string | null, headerValue?: string | null }

export async function createWebhook(actor: Actor, input: WebhookInput) {
  requireAdmin(actor)
  requireAvailable()
  await checkUrl(input.url)
  checkHeader(input.headerName)
  if (!!input.headerName !== !!input.headerValue) fail(400, 'validation_error', { issues: [{ path: 'headerValue', code: 'required' }] })
  const secret = newSecret()
  const d = await getDb().transaction(async (tx) => {
    const [row] = await tx.insert(webhookDestinations).values({
      name: input.name, url: input.url, secretEnc: encryptSecret(secret, 'webhooks').value,
      headerName: input.headerName || null, headerValueEnc: input.headerValue ? encryptSecret(input.headerValue, 'webhooks').value : null,
      createdBy: actor.userId,
    }).returning()
    await audit(tx, actor, 'webhook.create', 'webhook_destination', row!.id, { name: input.name, host: new URL(input.url).host, header: !!input.headerName })
    return row!
  })
  return { destination: view(d), secret }
}

export async function updateWebhook(actor: Actor, id: string, input: Partial<WebhookInput> & { version: number }) {
  requireAdmin(actor)
  const d = await requireDestination(id)
  if (d.status === 'archived') fail(409, 'webhook_archived')
  if (input.url !== undefined) await checkUrl(input.url)
  checkHeader(input.headerName)
  if (input.headerValue !== undefined || input.headerName !== undefined) requireAvailable()
  const headerName = input.headerName !== undefined ? input.headerName || null : d.headerName
  const headerValueEnc = input.headerName === null ? null : input.headerValue ? encryptSecret(input.headerValue, 'webhooks').value : d.headerValueEnc
  if (!!headerName !== !!headerValueEnc) fail(400, 'validation_error', { issues: [{ path: 'headerValue', code: 'required' }] })
  return getDb().transaction(async (tx) => {
    const [row] = await tx.update(webhookDestinations).set({
      ...(input.name !== undefined ? { name: input.name } : {}), ...(input.url !== undefined ? { url: input.url } : {}),
      headerName, headerValueEnc, version: sql`${webhookDestinations.version} + 1`, updatedAt: new Date(),
    }).where(and(eq(webhookDestinations.id, id), eq(webhookDestinations.version, input.version))).returning()
    if (!row) fail(409, 'stale')
    await audit(tx, actor, 'webhook.update', 'webhook_destination', id, { fields: Object.keys(input).filter(k => k !== 'version' && k !== 'headerValue'), header: input.headerValue !== undefined ? 'changed' : undefined })
    return view(row!)
  })
}

/** A new secret, shown once; the previous one keeps signing for 7 days so receivers can switch without losing messages. */
export async function rotateWebhookSecret(actor: Actor, id: string, input: { version: number }) {
  requireAdmin(actor)
  requireAvailable()
  const d = await requireDestination(id)
  if (d.status === 'archived') fail(409, 'webhook_archived')
  const secret = newSecret()
  const row = await getDb().transaction(async (tx) => {
    const [r] = await tx.update(webhookDestinations).set({
      secretEnc: encryptSecret(secret, 'webhooks').value, previousSecretEnc: d.secretEnc, previousSecretExpiresAt: new Date(Date.now() + ROTATION_MS),
      version: sql`${webhookDestinations.version} + 1`, updatedAt: new Date(),
    }).where(and(eq(webhookDestinations.id, id), eq(webhookDestinations.version, input.version))).returning()
    if (!r) fail(409, 'stale')
    await audit(tx, actor, 'webhook.rotate_secret', 'webhook_destination', id)
    return r!
  })
  return { destination: view(row), secret }
}

export async function setWebhookStatus(actor: Actor, id: string, input: { version: number }, to: 'enabled' | 'disabled' | 'archived') {
  requireAdmin(actor)
  const d = await requireDestination(id)
  if (d.status === 'archived') fail(409, 'webhook_archived')
  return getDb().transaction(async (tx) => {
    const [r] = await tx.update(webhookDestinations).set({
      status: to, disabledReason: to === 'disabled' ? 'manual' : null, failingSince: to === 'enabled' ? null : d.failingSince,
      version: sql`${webhookDestinations.version} + 1`, updatedAt: new Date(),
    }).where(and(eq(webhookDestinations.id, id), eq(webhookDestinations.version, input.version))).returning()
    if (!r) fail(409, 'stale')
    await audit(tx, actor, `webhook.${to === 'enabled' ? 'enable' : to === 'disabled' ? 'disable' : 'archive'}`, 'webhook_destination', id)
    return view(r!)
  })
}

/** A signed `webhook.test` message right now, no retries: the admin sees the HTTP status and the time. */
export async function testWebhook(actor: Actor, id: string) {
  requireAdmin(actor)
  requireAvailable()
  const d = await requireDestination(id)
  if (d.status === 'archived') fail(409, 'webhook_archived')
  const msgId = crypto.randomUUID()
  const body = JSON.stringify({ type: 'webhook.test', timestamp: new Date().toISOString(), data: { destination: d.name } })
  const r = await send(d, msgId, body)
  await audit(getDb(), actor, 'webhook.test', 'webhook_destination', id, { status: r.status, code: r.code })
  return { ok: r.ok, status: r.status, errorCode: r.code, durationMs: r.durationMs }
}

export async function listDeliveries(actor: Actor, id: string, f: { limit?: number } = {}) {
  requireAdmin(actor)
  await requireDestination(id)
  return getDb().select({
    id: webhookDeliveries.id, type: webhookDeliveries.type, eventId: webhookDeliveries.eventId, ruleId: webhookDeliveries.ruleId, ruleName: automationRules.name,
    status: webhookDeliveries.status, attempts: webhookDeliveries.attempts, nextAttemptAt: webhookDeliveries.nextAttemptAt,
    lastStatusCode: webhookDeliveries.lastStatusCode, lastErrorCode: webhookDeliveries.lastErrorCode, lastDurationMs: webhookDeliveries.lastDurationMs,
    deliveredAt: webhookDeliveries.deliveredAt, createdAt: webhookDeliveries.createdAt,
  }).from(webhookDeliveries).leftJoin(automationRules, eq(automationRules.id, webhookDeliveries.ruleId))
    .where(eq(webhookDeliveries.destinationId, id)).orderBy(desc(webhookDeliveries.createdAt)).limit(Math.min(f.limit ?? 50, 200))
}

// ---- the action and the delivery queue

/** The `webhook` action (04): queue the event for the destination. The message is the catalogue envelope only. */
export async function enqueueWebhook(db: DbOrTx, destinationId: string, env: Envelope, rule: { id: string, name: string }) {
  if (!webhooksAvailable()) fail(503, 'webhooks_unavailable')
  const [d] = await db.select({ status: webhookDestinations.status }).from(webhookDestinations).where(eq(webhookDestinations.id, destinationId))
  if (!d || d.status !== 'enabled') fail(409, 'webhook_destination_disabled')
  const payload = JSON.stringify({ type: env.type, timestamp: env.occurredAt, data: { ...env, rule } })
  // The queue compares with the app's clock: set it from the same clock (the database's may run a few ms ahead).
  const [row] = await db.insert(webhookDeliveries).values({ destinationId, eventId: env.id, ruleId: rule.id, type: env.type, payload, nextAttemptAt: new Date() }).returning({ id: webhookDeliveries.id })
  return row!.id
}

async function disableDestination(db: DbOrTx, d: Destination, reason: 'gone' | 'failing') {
  const [r] = await db.update(webhookDestinations).set({ status: 'disabled', disabledReason: reason, updatedAt: new Date(), version: sql`${webhookDestinations.version} + 1` })
    .where(and(eq(webhookDestinations.id, d.id), eq(webhookDestinations.status, 'enabled'))).returning({ id: webhookDestinations.id })
  if (!r) return
  await audit(db, null, 'webhook.disable', 'webhook_destination', d.id, { reason })
  const admins = await db.select({ id: user.id }).from(user).where(and(eq(user.role, 'admin'), eq(user.kind, 'person'), sql`coalesce(${user.banned}, false) = false`))
  for (const a of admins) {
    if (!(await recipient(a.id))) continue
    await notify(db, { userId: a.id, kind: 'webhook_disabled', title: d.name, resourceType: 'webhook_destination', resourceId: d.id, path: '/settings?tab=webhooks', dedupeKey: `webhook:${d.id}:${Date.now()}` })
  }
}

function nextDelay(attempts: number, retryAfter: string | null, now: Date) {
  const base = BACKOFF_S[Math.min(attempts, BACKOFF_S.length) - 1]! * 1000
  let ms = base * (0.9 + Math.random() * 0.2)
  if (retryAfter) {
    const secs = Number(retryAfter)
    const asked = Number.isFinite(secs) ? secs * 1000 : new Date(retryAfter).getTime() - now.getTime()
    if (Number.isFinite(asked) && asked > ms) ms = Math.min(asked, 86_400_000)
  }
  return new Date(now.getTime() + ms)
}

/** One pass of the delivery queue (SKIP LOCKED; a claimed row is leased for 10 minutes). Tests call it directly. */
export async function processWebhookDeliveries(now = new Date()) {
  const db = getDb()
  const claimed = await db.transaction(async (tx) => {
    const rows = await tx.select().from(webhookDeliveries).where(and(eq(webhookDeliveries.status, 'pending'), lte(webhookDeliveries.nextAttemptAt, now)))
      .orderBy(asc(webhookDeliveries.nextAttemptAt)).limit(20).for('update', { skipLocked: true })
    if (rows.length) await tx.update(webhookDeliveries).set({ nextAttemptAt: new Date(now.getTime() + 10 * 60_000) }).where(inArray(webhookDeliveries.id, rows.map(r => r.id)))
    return rows
  })
  for (const del of claimed) {
    const d = await requireDestination(del.destinationId)
    if (d.status !== 'enabled' || !webhooksAvailable()) {
      await db.update(webhookDeliveries).set({ status: 'failed', lastErrorCode: d.status !== 'enabled' ? 'webhook_destination_disabled' : 'webhooks_unavailable' }).where(eq(webhookDeliveries.id, del.id))
      continue
    }
    const r = await send(d, del.id, del.payload, now)
    const attempts = del.attempts + 1
    if (r.ok) {
      await db.update(webhookDeliveries).set({ status: 'delivered', attempts, lastStatusCode: r.status, lastErrorCode: null, lastDurationMs: r.durationMs, deliveredAt: now }).where(eq(webhookDeliveries.id, del.id))
      if (d.failingSince) await db.update(webhookDestinations).set({ failingSince: null }).where(eq(webhookDestinations.id, d.id))
      continue
    }
    const gone = r.status === 410
    const last = gone || attempts >= MAX_ATTEMPTS
    await db.update(webhookDeliveries).set({
      status: last ? 'failed' : 'pending', attempts, lastStatusCode: r.status, lastErrorCode: r.code, lastDurationMs: r.durationMs,
      nextAttemptAt: last ? now : nextDelay(attempts, r.retryAfter, now),
    }).where(eq(webhookDeliveries.id, del.id))
    const failingSince = d.failingSince ?? now
    if (!d.failingSince) await db.update(webhookDestinations).set({ failingSince: now }).where(eq(webhookDestinations.id, d.id))
    if (gone) await disableDestination(db, d, 'gone')
    else if (now.getTime() - failingSince.getTime() >= FAILING_DISABLE_MS) await disableDestination(db, d, 'failing')
  }
  return claimed.length
}

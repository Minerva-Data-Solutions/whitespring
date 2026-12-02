// installable-app OR-5: the push queue on the server (decisions 03 and 06). No request ever leaves the test run: the
// transport is replaced, and the one test that keeps the real one makes DNS answer a private address.
import { createDecipheriv, createECDH, hkdfSync, randomBytes, randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getDb } from '../server/database'
import { notifications, pushOutbox, pushSubscriptions, session } from '../server/database/schema'
import { resolver } from '../server/services/net'
import { notify, setNotificationPreference } from '../server/services/notifications'
import { allowedPushEndpoint } from '../server/services/push/hosts'
import { MAX_ATTEMPTS, processPushOutbox } from '../server/services/push/outbox'
import { sendPush, setPushTransport, type PushResponse } from '../server/services/push/send'
import { generateVapidKeys, publicPushConfig } from '../server/services/push/vapid'
import { makeUser, resetDb } from './helpers'

const HOUR = 3600_000
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/SECRET-ENDPOINT-TOKEN'

/** A browser: its key pair and secret, and the decryption a push service's client does (RFC 8291). */
function browser() {
  const ecdh = createECDH('prime256v1')
  ecdh.generateKeys()
  const auth = randomBytes(16)
  const keys = { p256dh: ecdh.getPublicKey().toString('base64url'), auth: auth.toString('base64url') }
  const decrypt = (body: Buffer) => {
    const salt = body.subarray(0, 16)
    const sender = body.subarray(21, 21 + body[20]!)
    const hk = (ikm: Buffer, s: Buffer, info: Buffer, n: number) => Buffer.from(hkdfSync('sha256', ikm, s, info, n))
    const ikm = hk(ecdh.computeSecret(sender), auth, Buffer.concat([Buffer.from('WebPush: info\0'), ecdh.getPublicKey(), sender]), 32)
    const d = createDecipheriv('aes-128-gcm', hk(ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16), hk(ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12))
    const record = body.subarray(21 + body[20]!)
    d.setAuthTag(record.subarray(record.length - 16))
    const plain = Buffer.concat([d.update(record.subarray(0, record.length - 16)), d.final()])
    return JSON.parse(plain.subarray(0, plain.lastIndexOf(2)).toString())
  }
  return { keys, decrypt }
}

interface Sent { endpoint: string, headers: Record<string, string>, body: Buffer }
let sent: Sent[]
let answer: (req: Sent) => PushResponse
let logs: ReturnType<typeof vi.spyOn>[]

function withKeys() {
  const k = generateVapidKeys()
  process.env.VAPID_PUBLIC_KEY = k.publicKey
  process.env.VAPID_PRIVATE_KEY = k.privateKey
  return k
}

beforeEach(async () => {
  await resetDb()
  sent = []
  answer = () => ({ status: 201, retryAfter: null })
  setPushTransport(async (endpoint, init) => { const r = { endpoint, ...init }; sent.push(r); return answer(r) })
  logs = (['log', 'info', 'warn', 'error'] as const).map(m => vi.spyOn(console, m).mockImplementation(() => undefined))
})
afterEach(() => {
  setPushTransport(null)
  delete process.env.VAPID_PUBLIC_KEY
  delete process.env.VAPID_PRIVATE_KEY
  delete process.env.VAPID_SUBJECT
  vi.restoreAllMocks()
})

/** A device of this person, tied to a session (alive for a week unless told otherwise). */
async function device(userId: string, o: { endpoint?: string, sessionExpiresAt?: Date, keys?: { p256dh: string, auth: string } } = {}) {
  const b = browser()
  const sessionId = randomUUID()
  await getDb().insert(session).values({ id: sessionId, token: randomUUID(), userId, expiresAt: o.sessionExpiresAt ?? new Date(Date.now() + 7 * 24 * HOUR) })
  const [sub] = await getDb().insert(pushSubscriptions).values({ userId, sessionId, endpoint: o.endpoint ?? `${ENDPOINT}-${randomUUID()}`, ...(o.keys ?? b.keys) }).returning()
  return { ...b, sub: sub!, sessionId }
}

/** A bell notice for this person; `notify()` queues its pushes. `at` is the instant they were queued for. */
async function queue(userId: string, o: { kind?: 'task_assigned' | 'long_session', title?: string } = {}) {
  const resourceId = randomUUID()
  await notify(getDb(), { userId, kind: o.kind ?? 'task_assigned', title: o.title ?? 'Logo', resourceType: 'task', resourceId, path: `/tasks?task=${resourceId}` })
  const [n] = await getDb().select().from(notifications).where(eq(notifications.resourceId, resourceId))
  const [row] = await getDb().select().from(pushOutbox).where(eq(pushOutbox.notificationId, n!.id))
  return { ...n!, at: row?.nextAttemptAt ?? new Date() }
}
const outbox = () => getDb().select().from(pushOutbox)
const subscriptions = () => getDb().select().from(pushSubscriptions)

describe('OR-5 the closed list of push services', () => {
  it('accepts the five known services over https and nothing else', () => {
    for (const ok of [
      'https://fcm.googleapis.com/fcm/send/abc', 'https://jmt17.google.com/fcm/send/abc', 'https://updates.push.services.mozilla.com/wpush/v2/abc',
      'https://web.push.apple.com/QabC', 'https://api.push.apple.com/3/device/x', 'https://db5p.notify.windows.com/w/?token=abc',
    ]) expect(allowedPushEndpoint(ok), ok).toBe(true)
    for (const no of [
      'http://fcm.googleapis.com/fcm/send/abc', // not https
      'https://fcm.googleapis.com:8443/fcm/send/abc', // another port
      'https://user:pw@fcm.googleapis.com/fcm/send/abc', // credentials
      'https://fcm.googleapis.com.evil.test/fcm/send/abc', 'https://evil-push.apple.com/x', 'https://push.apple.com.evil.test/x',
      'https://push.apple.com/x', // the suffix alone is not a host of the list
      'https://internal.service/push', 'https://10.0.0.5/push', 'https://localhost/push', 'https://android.googleapis.com/gcm/send/x',
      'not a url', '', `https://fcm.googleapis.com/${'x'.repeat(2100)}`,
    ]) expect(allowedPushEndpoint(no), no).toBe(false)
  })
})

describe('OR-5 push is optional', () => {
  it('without VAPID keys nothing is queued and nothing leaves the server', async () => {
    const ana = await makeUser('member', 'Ana')
    const d = await device(ana.userId)
    await queue(ana.userId)
    expect(await outbox()).toEqual([])
    expect(await processPushOutbox()).toEqual({ sent: 0, gone: 0, retried: 0, failed: 0, skipped: 0 })
    expect(await sendPush({ endpoint: d.sub.endpoint, ...d.keys }, { payload: {}, ttlSeconds: 60 })).toEqual({ result: 'failed', code: 'push_not_configured' })
    expect(sent).toEqual([])
  })

  it('the configuration a browser reads says whether push is on and carries only the public key', () => {
    expect(publicPushConfig()).toEqual({ enabled: false, publicKey: null })
    const k = withKeys()
    expect(publicPushConfig()).toEqual({ enabled: true, publicKey: k.publicKey })
    expect(JSON.stringify(publicPushConfig())).not.toContain(k.privateKey)
  })

  it('keys removed later: what was queued stays unsent', async () => {
    withKeys()
    const ana = await makeUser('member', 'Ana')
    await device(ana.userId)
    await queue(ana.userId)
    delete process.env.VAPID_PRIVATE_KEY
    await processPushOutbox()
    expect(sent).toEqual([])
    expect((await outbox()).map(r => r.status)).toEqual(['pending'])
  })
})

describe('OR-5 sending', () => {
  it('sends one encrypted request per device: the bell\'s headline, the address to open and the unread count', async () => {
    const vapid = withKeys()
    const ana = await makeUser('member', 'Ana')
    const phone = await device(ana.userId)
    const laptop = await device(ana.userId, { endpoint: 'https://web.push.apple.com/QSECRET' })
    await makeUser('member', 'Other').then(o => device(o.userId)) // someone else's device gets nothing
    const n = await queue(ana.userId, { title: 'Logo' })
    const now = n.at
    expect(await processPushOutbox(now)).toMatchObject({ sent: 2, failed: 0 })
    expect(sent.map(s => s.endpoint).sort()).toEqual([phone.sub.endpoint, laptop.sub.endpoint].sort())
    const req = sent.find(s => s.endpoint === phone.sub.endpoint)!
    expect(req.headers).toMatchObject({ 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', 'TTL': '86400', 'Urgency': 'normal' })
    expect(req.headers.Topic).toMatch(/^[0-9a-f]{32}$/)
    expect(req.headers.Authorization).toMatch(new RegExp(`^vapid t=[\\w-]+\\.[\\w-]+\\.[\\w-]+, k=${vapid.publicKey}$`))
    const claims = JSON.parse(Buffer.from(req.headers.Authorization!.split('.')[1]!, 'base64url').toString())
    expect(claims).toMatchObject({ aud: 'https://fcm.googleapis.com', sub: 'http://localhost:3000' })
    // Only the device can read it; nothing of it is in the clear.
    expect(req.body.toString('latin1')).not.toContain('Logo')
    expect(phone.decrypt(req.body)).toEqual({
      web_push: 8030,
      notification: { title: 'T\'han assignat la tasca «Logo»', navigate: `http://localhost:3000/tasks?task=${n.resourceId}`, tag: `task_assigned:task:${n.resourceId}`, lang: 'ca', app_badge: '1' },
      app_badge: '1',
    })
    const rows = await outbox()
    expect(rows.map(r => [r.status, r.attempts, r.lastError])).toEqual([['sent', 1, null], ['sent', 1, null]])
    expect(rows.every(r => r.sentAt)).toBe(true)
    expect((await subscriptions()).filter(s => s.userId === ana.userId).every(s => s.lastSuccessAt && !s.lastError)).toBe(true)
    // A second pass sends nothing again.
    expect(await processPushOutbox(new Date(now.getTime() + HOUR))).toMatchObject({ sent: 0 })
    expect(sent).toHaveLength(2)
  })

  it('a second notice about the same thing shares the topic and the tag, so it replaces the first on the device', async () => {
    withKeys()
    const ana = await makeUser('member', 'Ana')
    const d = await device(ana.userId)
    const resourceId = randomUUID()
    await notify(getDb(), { userId: ana.userId, kind: 'client_comment', title: 'Logo', resourceType: 'deliverable', resourceId, path: '/x', dedupeKey: 'a' })
    await notify(getDb(), { userId: ana.userId, kind: 'client_comment', title: 'Logo', resourceType: 'deliverable', resourceId, path: '/x', dedupeKey: 'b' })
    await processPushOutbox()
    expect(sent).toHaveLength(2)
    expect(sent[0]!.headers.Topic).toBe(sent[1]!.headers.Topic)
    expect(sent[0]!.headers.Topic).not.toContain(resourceId.slice(0, 8))
    expect(d.decrypt(sent[1]!.body).app_badge).toBe('2')
  })

  it('a 404 or a 410 from the push service removes the device and never sends to it again', async () => {
    withKeys()
    const ana = await makeUser('member', 'Ana')
    const dead = await device(ana.userId)
    const gone = await device(ana.userId)
    const alive = await device(ana.userId)
    answer = req => ({ status: req.endpoint === dead.sub.endpoint ? 404 : req.endpoint === gone.sub.endpoint ? 410 : 201, retryAfter: null })
    await queue(ana.userId)
    expect(await processPushOutbox()).toMatchObject({ sent: 1, gone: 2 })
    expect((await subscriptions()).map(s => s.id)).toEqual([alive.sub.id])
    expect((await outbox()).map(r => r.status)).toEqual(['sent'])
    await queue(ana.userId)
    await processPushOutbox()
    expect(sent.filter(s => s.endpoint !== alive.sub.endpoint)).toHaveLength(2)
  })

  it('a busy or failing service is retried later, waiting what it asks; five attempts at most', async () => {
    withKeys()
    const ana = await makeUser('member', 'Ana')
    const d = await device(ana.userId)
    const t0 = (await queue(ana.userId)).at
    answer = () => ({ status: 429, retryAfter: '120' })
    expect(await processPushOutbox(t0)).toMatchObject({ retried: 1, sent: 0 })
    let [row] = await outbox()
    expect(row).toMatchObject({ status: 'pending', attempts: 1, lastError: 'http_429' })
    expect(row!.nextAttemptAt.getTime()).toBe(t0.getTime() + 120_000)
    expect(await processPushOutbox(new Date(t0.getTime() + 60_000))).toMatchObject({ retried: 0, sent: 0 }) // not yet
    expect(sent).toHaveLength(1)
    answer = () => ({ status: 503, retryAfter: null })
    let at = new Date(t0.getTime() + 120_000)
    for (let i = 2; i <= MAX_ATTEMPTS; i++) {
      await processPushOutbox(at)
      ;[row] = await outbox()
      expect(row!.attempts).toBe(i)
      at = new Date(row!.nextAttemptAt.getTime())
    }
    expect(row).toMatchObject({ status: 'failed', attempts: MAX_ATTEMPTS, lastError: 'http_503' })
    expect(sent).toHaveLength(MAX_ATTEMPTS)
    expect((await subscriptions())[0]).toMatchObject({ id: d.sub.id, lastError: 'http_503' }) // kept: the service failed, not the device
    await processPushOutbox(new Date(at.getTime() + HOUR))
    expect(sent).toHaveLength(MAX_ATTEMPTS)
  })

  it('a timeout or a network error is retried with backoff; a request the service refuses (400, 403, 413) is not', async () => {
    withKeys()
    const ana = await makeUser('member', 'Ana')
    await device(ana.userId)
    const t0 = (await queue(ana.userId)).at
    setPushTransport(async () => { throw Object.assign(new Error('boom'), { name: 'TimeoutError' }) })
    expect(await processPushOutbox(t0)).toMatchObject({ retried: 1 })
    let [row] = await outbox()
    expect(row).toMatchObject({ status: 'pending', attempts: 1, lastError: 'timeout' })
    expect(row!.nextAttemptAt.getTime()).toBe(t0.getTime() + 2 * 60_000)
    setPushTransport(async () => ({ status: 403, retryAfter: null }))
    expect(await processPushOutbox(row!.nextAttemptAt)).toMatchObject({ failed: 1, retried: 0 })
    ;[row] = await outbox()
    expect(row).toMatchObject({ status: 'failed', attempts: 2, lastError: 'http_403' })
    expect(await subscriptions()).toHaveLength(1)
  })

  it('a notice is not pushed once it is read, nor past its lifetime: a day, an hour for a long session', async () => {
    withKeys()
    const ana = await makeUser('member', 'Ana')
    await device(ana.userId)
    const read = await queue(ana.userId)
    await getDb().update(notifications).set({ readAt: new Date() }).where(eq(notifications.id, read.id))
    const session_ = await queue(ana.userId, { kind: 'long_session' })
    const old = await queue(ana.userId)
    const rows = await outbox()
    const expiry = (n: { id: string, at: Date }) => rows.find(r => r.notificationId === n.id)!.expiresAt.getTime() - n.at.getTime()
    expect([expiry(old), expiry(session_)]).toEqual([24 * HOUR, HOUR])
    // Two hours later the long-session notice is too old; the day-long one still goes, with what is left of its day.
    expect(await processPushOutbox(new Date(old.at.getTime() + 2 * HOUR))).toMatchObject({ sent: 1, skipped: 2 })
    expect(sent).toHaveLength(1)
    expect(sent[0]!.headers.TTL).toBe(String(22 * 3600))
    const after = await outbox()
    expect(Object.fromEntries(after.map(r => [r.notificationId, [r.status, r.lastError]]))).toEqual({
      [read.id]: ['failed', 'already_read'], [old.id]: ['sent', null], [session_.id]: ['failed', 'expired'],
    })
  })

  it('a kind turned off after its notice was queued is not pushed, at the first attempt or at a retry', async () => {
    withKeys()
    const ana = await makeUser('member', 'Ana')
    await device(ana.userId)
    // Turned off before the first attempt.
    const first = await queue(ana.userId)
    await setNotificationPreference(ana, 'task_assigned', { push: false })
    expect(await processPushOutbox(first.at)).toMatchObject({ sent: 0, skipped: 1 })
    expect(sent).toEqual([])
    expect((await outbox())[0]).toMatchObject({ status: 'failed', attempts: 0, lastError: 'push_off' })
    // Turned off while a failed attempt waits for its retry.
    await setNotificationPreference(ana, 'task_assigned', { push: null })
    const second = await queue(ana.userId, { title: 'Web' })
    answer = () => ({ status: 503, retryAfter: null })
    expect(await processPushOutbox(second.at)).toMatchObject({ retried: 1 })
    expect(sent).toHaveLength(1)
    await setNotificationPreference(ana, 'task_assigned', { push: false })
    const [waiting] = await getDb().select().from(pushOutbox).where(eq(pushOutbox.notificationId, second.id))
    expect(await processPushOutbox(waiting!.nextAttemptAt)).toMatchObject({ sent: 0, retried: 0, skipped: 1 })
    expect(sent).toHaveLength(1)
    expect((await getDb().select().from(pushOutbox).where(eq(pushOutbox.notificationId, second.id)))[0]).toMatchObject({ status: 'failed', attempts: 1, lastError: 'push_off' })
    // Still in the bell: only the push is the person's to turn off.
    expect(await getDb().select().from(notifications)).toHaveLength(2)
  })

  it('a retry never goes past the notice\'s lifetime', async () => {
    withKeys()
    const ana = await makeUser('member', 'Ana')
    await device(ana.userId)
    const t0 = (await queue(ana.userId, { kind: 'long_session' })).at
    answer = () => ({ status: 503, retryAfter: '7200' }) // «come back in two hours»: later than the hour it lives
    expect(await processPushOutbox(new Date(t0.getTime() + 30 * 60_000))).toMatchObject({ failed: 1, retried: 0 })
    expect((await outbox())[0]).toMatchObject({ status: 'failed', lastError: 'http_503' })
  })

  it('a device whose session has expired gets nothing and is removed', async () => {
    withKeys()
    const ana = await makeUser('member', 'Ana')
    const stale = await device(ana.userId, { sessionExpiresAt: new Date(Date.now() - 1000) })
    const live = await device(ana.userId)
    await queue(ana.userId)
    expect((await outbox()).map(r => r.subscriptionId)).toEqual([live.sub.id]) // not even queued
    // The session expires between queueing and sending.
    await getDb().update(session).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(session.id, live.sessionId))
    expect(await processPushOutbox()).toMatchObject({ sent: 0, gone: 1 })
    expect(sent).toEqual([])
    expect((await subscriptions()).map(s => s.id)).toEqual([stale.sub.id])
  })

  it('signing out (the session row goes) removes the device and what was queued for it', async () => {
    withKeys()
    const ana = await makeUser('member', 'Ana')
    const d = await device(ana.userId)
    await queue(ana.userId)
    await getDb().delete(session).where(eq(session.id, d.sessionId))
    expect(await subscriptions()).toEqual([])
    expect(await outbox()).toEqual([])
    expect(await processPushOutbox()).toMatchObject({ sent: 0 })
    expect(sent).toEqual([])
  })

  it('an endpoint outside the list is refused again before sending, whatever the database holds', async () => {
    withKeys()
    const ana = await makeUser('member', 'Ana')
    await device(ana.userId, { endpoint: 'https://internal.service/push/SECRET' })
    await queue(ana.userId)
    expect(await processPushOutbox()).toMatchObject({ failed: 1 })
    expect(sent).toEqual([])
    expect((await outbox())[0]).toMatchObject({ status: 'failed', lastError: 'push_endpoint_not_allowed' })
  })

  it('the real transport refuses a listed host that resolves to a private address, and does not retry', async () => {
    withKeys()
    setPushTransport(null)
    const lookup = resolver.lookup
    resolver.lookup = async () => [{ address: '10.0.0.7', family: 4 }]
    try {
      const b = browser()
      expect(await sendPush({ endpoint: ENDPOINT, ...b.keys }, { payload: { web_push: 8030 }, ttlSeconds: 60 })).toEqual({ result: 'failed', code: 'push_endpoint_not_allowed' })
    }
    finally { resolver.lookup = lookup }
  })

  it('broken subscription keys fail without a request', async () => {
    withKeys()
    expect(await sendPush({ endpoint: ENDPOINT, p256dh: 'AAAA', auth: 'AAAA' }, { payload: {}, ttlSeconds: 60 })).toEqual({ result: 'failed', code: 'invalid_subscription_keys' })
    expect(sent).toEqual([])
  })

  it('the endpoint, the keys, the token and the text never reach a log or a stored error', async () => {
    const vapid = withKeys()
    const ana = await makeUser('member', 'Ana')
    const d = await device(ana.userId)
    await device(ana.userId, { endpoint: 'https://internal.service/push/SECRET-ENDPOINT-TOKEN' })
    answer = () => ({ status: 400, retryAfter: null })
    await queue(ana.userId, { title: 'Pressupost confidencial' })
    expect(await processPushOutbox()).toMatchObject({ failed: 2 })
    const logged = JSON.stringify(logs.flatMap(l => l.mock.calls))
    expect(logs[3]!.mock.calls.length).toBe(2) // failures are logged (console.error)…
    for (const secret of ['SECRET-ENDPOINT-TOKEN', 'fcm.googleapis.com', 'internal.service', d.keys.p256dh, d.keys.auth, vapid.privateKey, 'vapid t=', 'Pressupost confidencial']) {
      expect(logged, secret).not.toContain(secret) // …with ids and codes only
      expect(JSON.stringify(await outbox()), secret).not.toContain(secret)
    }
    expect(logged).toContain('http_400')
    expect((await subscriptions()).map(s => s.lastError).sort()).toEqual(['http_400', 'push_endpoint_not_allowed'])
  })
})

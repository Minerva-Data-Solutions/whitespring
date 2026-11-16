// v0.9.0 OR-5 (automatitzacions): signed webhooks. The receiver here verifies signatures from the Standard Webhooks
// spec on its own (HMAC-SHA256 of `id.timestamp.body` with the base64-decoded `whsec_` secret, 5-minute tolerance),
// without sharing any code with the sender.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents, notifications, webhookDeliveries, webhookDestinations } from '../server/database/schema'
import type { Actor } from '../server/services/access/actor'
import { createArea, setAreaMember } from '../server/services/areas'
import { createRule, getRule, listRuns, setRuleStatus } from '../server/services/automations/rules'
import { runAutomations } from '../server/services/automations/runner'
import type { RuleInputT } from '../server/services/automations/schemas'
import { createWebhook, listDeliveries, listWebhooks, processWebhookDeliveries, rotateWebhookSecret, setWebhookStatus, setWebhookTransport, testWebhook, updateWebhook, type WebhookResponse } from '../server/services/automations/webhooks'
import { createProject } from '../server/services/projects'
import { createTask } from '../server/services/tasks'
import { expectFail, makeUser, resetDb } from './helpers'

const KEY = randomBytes(32).toString('base64')
const saved = { ENCRYPTION_KEY: process.env.ENCRYPTION_KEY, CALENDAR_ENCRYPTION_KEY: process.env.CALENDAR_ENCRYPTION_KEY }
beforeEach(async () => {
  await resetDb()
  process.env.ENCRYPTION_KEY = KEY
  delete process.env.CALENDAR_ENCRYPTION_KEY
})
afterEach(() => {
  setWebhookTransport(null)
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k]
    else process.env[k] = v
  }
})

interface Sent { url: string, headers: Record<string, string>, body: string }
function receiver(answers: (WebhookResponse | Error)[] = []) {
  const sent: Sent[] = []
  setWebhookTransport(async (url, init) => {
    sent.push({ url, ...init })
    const a = answers.shift() ?? { status: 204, retryAfter: null }
    if (a instanceof Error) throw a
    return a
  })
  return sent
}
/** Independent Standard Webhooks verification. */
function verify(secret: string, m: Sent, nowSeconds = Math.floor(Date.now() / 1000)) {
  const id = m.headers['webhook-id']!
  const ts = Number(m.headers['webhook-timestamp'])
  if (Math.abs(nowSeconds - ts) > 300) return false
  const expected = createHmac('sha256', Buffer.from(secret.slice('whsec_'.length), 'base64')).update(`${id}.${ts}.${m.body}`).digest()
  return m.headers['webhook-signature']!.split(' ').some((s) => {
    const [v, sig] = s.split(',')
    const got = Buffer.from(sig ?? '', 'base64')
    return v === 'v1' && got.length === expected.length && timingSafeEqual(got, expected)
  })
}

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  await setAreaMember(admin, area.id, ana.userId, true)
  const web = await createProject(admin, { areaId: area.id, name: 'Web', ownerId: ana.userId })
  return { admin, ana, web }
}
async function webhookRule(actor: Actor, projectId: string, destinationId: string) {
  const r = await createRule(actor, { name: 'A n8n', scope: 'project', projectId, trigger: { type: 'task.created', params: {} }, conditions: [], actions: [{ kind: 'webhook', destinationId }] } as RuleInputT)
  return setRuleStatus(actor, r.id, (await getRule(actor, r.id)).version, 'enabled')
}

describe('signed webhooks (automatitzacions OR-5)', () => {
  it('admins add destinations; the secret is shown once and only exists encrypted; others only see names', async () => {
    const { admin, ana } = await setup()
    await expectFail(createWebhook(ana, { name: 'x', url: 'https://hooks.example.com/a' }), 403)
    await expectFail(createWebhook(admin, { name: 'x', url: 'http://hooks.example.com/a' }), 400, 'webhook_invalid_url')
    await expectFail(createWebhook(admin, { name: 'x', url: 'https://localhost/a' }), 400, 'webhook_invalid_url')
    await expectFail(createWebhook(admin, { name: 'x', url: 'https://8.8.8.8/a', headerName: 'webhook-id', headerValue: 'x' }), 400, 'validation_error')
    const { destination, secret } = await createWebhook(admin, { name: 'n8n', url: 'https://8.8.8.8/hook', headerName: 'X-Api-Key', headerValue: 'clau-secreta' })
    expect(secret).toMatch(/^whsec_[A-Za-z0-9+/]{43}=$/)
    expect(destination).toMatchObject({ name: 'n8n', status: 'enabled', headerName: 'X-Api-Key', rotating: false })
    const stored = JSON.stringify(await getDb().select().from(webhookDestinations))
    expect(stored).not.toContain(secret.slice(6))
    expect(stored).not.toContain('clau-secreta')
    expect(JSON.stringify(await listWebhooks(admin))).not.toMatch(/whsec_|clau-secreta/)
    expect(await listWebhooks(ana)).toEqual([{ id: destination.id, name: 'n8n', status: 'enabled' }])
    const trail = await getDb().select().from(auditEvents).where(eq(auditEvents.resourceId, destination.id))
    expect(JSON.stringify(trail)).not.toMatch(/whsec_|clau-secreta/)
  })

  it('a rule sends the catalogue envelope, signed; the receiver verifies it independently and gets the extra header', async () => {
    const { admin, ana, web } = await setup()
    const { destination, secret } = await createWebhook(admin, { name: 'n8n', url: 'https://8.8.8.8/hook', headerName: 'X-Api-Key', headerValue: 'clau-secreta' })
    const rule = await webhookRule(ana, web.id, destination.id) // owners may pick a destination by name
    const sent = receiver()
    await createTask(ana, web.id, { title: 'Logo', description: 'Text privat' })
    await runAutomations()
    expect((await listRuns(ana, rule.id))[0]).toMatchObject({ status: 'succeeded', steps: [{ kind: 'webhook', status: 'done' }] })
    expect(await processWebhookDeliveries()).toBe(1)
    expect(sent).toHaveLength(1)
    const m = sent[0]!
    expect(m.url).toBe('https://8.8.8.8/hook')
    expect(m.headers).toMatchObject({ 'content-type': 'application/json', 'X-Api-Key': 'clau-secreta', 'user-agent': 'Whitespring-Webhooks/1' })
    expect(verify(secret, m)).toBe(true)
    expect(verify(`whsec_${randomBytes(32).toString('base64')}`, m)).toBe(false)
    expect(verify(secret, { ...m, body: m.body.replace('Logo', 'L0go') })).toBe(false)
    const body = JSON.parse(m.body)
    expect(body).toMatchObject({ type: 'task.created', data: { type: 'task.created', projectId: web.id, data: { title: 'Logo' }, rule: { id: rule.id, name: 'A n8n' } } })
    expect(m.body).not.toContain('Text privat')
    const [d] = await listDeliveries(admin, destination.id)
    expect(d).toMatchObject({ status: 'delivered', attempts: 1, lastStatusCode: 204, ruleName: 'A n8n' })
  })

  it('retries with backoff keep the same webhook-id and re-sign each attempt; success resets the failing streak', async () => {
    const { admin, ana, web } = await setup()
    const { destination, secret } = await createWebhook(admin, { name: 'srv', url: 'https://8.8.8.8/hook' })
    await webhookRule(ana, web.id, destination.id)
    const sent = receiver([{ status: 500, retryAfter: null }, new Error('socket hang up'), { status: 429, retryAfter: '600' }, { status: 200, retryAfter: null }])
    await createTask(ana, web.id, { title: 'Logo' })
    await runAutomations()
    let now = new Date()
    for (let i = 0; i < 4; i++) {
      await processWebhookDeliveries(now)
      const [d] = await getDb().select().from(webhookDeliveries)
      if (d!.status !== 'pending') break
      now = new Date(d!.nextAttemptAt.getTime() + 1000)
    }
    expect(sent).toHaveLength(4)
    expect(new Set(sent.map(s => s.headers['webhook-id'])).size).toBe(1)
    expect(new Set(sent.map(s => s.headers['webhook-timestamp'])).size).toBe(4)
    sent.forEach(m => expect(verify(secret, m, Number(m.headers['webhook-timestamp']))).toBe(true))
    const [d] = await listDeliveries(admin, destination.id)
    expect(d).toMatchObject({ status: 'delivered', attempts: 4 })
    const [row] = await getDb().select().from(webhookDestinations)
    expect(row!.failingSince).toBeNull()
    // The 429 asked for 10 minutes: the next attempt waited at least that.
    expect(Number(sent[3]!.headers['webhook-timestamp']) - Number(sent[2]!.headers['webhook-timestamp'])).toBeGreaterThanOrEqual(600)
  })

  it('410 Gone disables the destination at once and tells the admins; rules sending to it then fail', async () => {
    const { admin, ana, web } = await setup()
    const { destination } = await createWebhook(admin, { name: 'vell', url: 'https://8.8.8.8/hook' })
    const rule = await webhookRule(ana, web.id, destination.id)
    receiver([{ status: 410, retryAfter: null }])
    await createTask(ana, web.id, { title: 'A' })
    await runAutomations()
    await processWebhookDeliveries()
    expect((await listWebhooks(admin))[0]).toMatchObject({ status: 'disabled', disabledReason: 'gone' })
    expect((await getDb().select().from(notifications).where(and(eq(notifications.userId, admin.userId), eq(notifications.kind, 'webhook_disabled')))).map(n => n.title)).toEqual(['vell'])
    await createTask(ana, web.id, { title: 'B' })
    await runAutomations()
    expect((await listRuns(ana, rule.id))[0]).toMatchObject({ status: 'failed', errorCode: 'webhook_destination_disabled' })
  })

  it('failing for 3 days disables it; ten attempts at most', async () => {
    const { admin, ana, web } = await setup()
    const { destination } = await createWebhook(admin, { name: 'lent', url: 'https://8.8.8.8/hook' })
    await webhookRule(ana, web.id, destination.id)
    const sent = receiver(Array.from({ length: 20 }, () => ({ status: 503, retryAfter: null })))
    await createTask(ana, web.id, { title: 'A' })
    await runAutomations()
    const start = new Date()
    let now = start
    for (let i = 0; i < 15; i++) {
      await processWebhookDeliveries(now)
      const [d] = await getDb().select().from(webhookDeliveries)
      if (d!.status !== 'pending') break
      now = new Date(d!.nextAttemptAt.getTime() + 1000)
    }
    const [d] = await getDb().select().from(webhookDeliveries)
    expect(d!.status).toBe('failed')
    expect(d!.attempts).toBe(10)
    expect(sent).toHaveLength(10)
    // The ten attempts take ~68–83 h (jitter). A failure once the streak is 3 days old disables the destination.
    if ((await listWebhooks(admin))[0]!.status === 'enabled') {
      await createTask(ana, web.id, { title: 'B' })
      await runAutomations()
      await processWebhookDeliveries(new Date(start.getTime() + 73 * 3600_000))
    }
    expect((await listWebhooks(admin))[0]).toMatchObject({ status: 'disabled', disabledReason: 'failing' })
  })

  it('rotation: two signatures for 7 days (old and new both verify), then only the new one', async () => {
    const { admin } = await setup()
    const { destination, secret: old } = await createWebhook(admin, { name: 'srv', url: 'https://8.8.8.8/hook' })
    const { secret: fresh, destination: d2 } = await rotateWebhookSecret(admin, destination.id, { version: destination.version! })
    expect(d2.rotating).toBe(true)
    const sent = receiver()
    expect(await testWebhook(admin, destination.id)).toMatchObject({ ok: true, status: 204, errorCode: null })
    expect(sent[0]!.headers['webhook-signature']!.split(' ')).toHaveLength(2)
    expect(verify(old, sent[0]!)).toBe(true)
    expect(verify(fresh, sent[0]!)).toBe(true)
    expect(JSON.parse(sent[0]!.body).type).toBe('webhook.test')
    await getDb().update(webhookDestinations).set({ previousSecretExpiresAt: new Date(Date.now() - 1000) })
    await testWebhook(admin, destination.id)
    expect(verify(old, sent[1]!)).toBe(false)
    expect(verify(fresh, sent[1]!)).toBe(true)
  })

  it('header edits are write-only; disable, enable and archive; without a key webhooks are off and the rest works', async () => {
    const { admin, ana, web } = await setup()
    const { destination } = await createWebhook(admin, { name: 'srv', url: 'https://8.8.8.8/hook', headerName: 'Authorization', headerValue: 'Bearer x' })
    const noHeader = await updateWebhook(admin, destination.id, { version: destination.version!, headerName: null })
    expect(noHeader).toMatchObject({ headerName: null })
    const off = await setWebhookStatus(admin, destination.id, { version: noHeader.version! }, 'disabled')
    expect(off).toMatchObject({ status: 'disabled', disabledReason: 'manual' })
    const on = await setWebhookStatus(admin, destination.id, { version: off.version! }, 'enabled')
    await webhookRule(ana, web.id, destination.id)
    delete process.env.ENCRYPTION_KEY
    await expectFail(createWebhook(admin, { name: 'y', url: 'https://8.8.8.8/y' }), 503, 'webhooks_unavailable')
    await createTask(ana, web.id, { title: 'A' })
    await runAutomations()
    const rules = await getDb().select().from(webhookDeliveries)
    expect(rules).toEqual([])
    const archived = await setWebhookStatus(admin, destination.id, { version: on.version! }, 'archived')
    expect(archived.status).toBe('archived')
    expect(await listWebhooks(admin)).toEqual([])
  })
})

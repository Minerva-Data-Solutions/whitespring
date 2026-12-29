// installable-app OR-6: each person's devices and what they receive (decision 06). The push transport is replaced:
// no request leaves the test run.
import { createECDH, randomBytes, randomUUID } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { authorize } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, PUSH_DEFAULT_KINDS, pushOutbox, pushSubscriptions, session, TEAM_NOTIFICATION_KINDS } from '../server/database/schema'
import { actorFromBearer, type Actor } from '../server/services/access/actor'
import { createOwnToken } from '../server/services/access/tokens'
import { createArea, setAreaMember } from '../server/services/areas'
import { dataExport } from '../server/services/export-data'
import { getNotificationPreferences, listNotifications, setNotificationPreference } from '../server/services/notifications'
import { createProject } from '../server/services/projects'
import { processPushOutbox } from '../server/services/push/outbox'
import { setPushTransport, type PushResponse } from '../server/services/push/send'
import { deviceLabel, listDevices, MAX_DEVICES, registerDevice, removeDevice, testDevice } from '../server/services/push/subscriptions'
import { generateVapidKeys } from '../server/services/push/vapid'
import { createTask } from '../server/services/tasks'
import { updateUser } from '../server/services/users'
import { expectFail, makeUser, resetDb } from './helpers'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.4 Mobile/15E148 Safari/604.1'
const CHROME_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36'

let sent: { endpoint: string, headers: Record<string, string> }[]
let answer: (endpoint: string) => PushResponse

beforeEach(async () => {
  await resetDb()
  const k = generateVapidKeys()
  process.env.VAPID_PUBLIC_KEY = k.publicKey
  process.env.VAPID_PRIVATE_KEY = k.privateKey
  sent = []
  answer = () => ({ status: 201, retryAfter: null })
  setPushTransport(async (endpoint, init) => { sent.push({ endpoint, headers: init.headers }); return answer(endpoint) })
})
afterEach(() => {
  setPushTransport(null)
  delete process.env.VAPID_PUBLIC_KEY
  delete process.env.VAPID_PRIVATE_KEY
})

/** The same person in a browser: an actor with a live session, as `requireActor` builds it from the cookie. */
async function signedIn(actor: Actor, expiresAt = new Date(Date.now() + 7 * 24 * 3600_000)): Promise<Actor> {
  const sessionId = randomUUID()
  await getDb().insert(session).values({ id: sessionId, token: randomUUID(), userId: actor.userId, expiresAt })
  return { ...actor, sessionId }
}
/** What `PushSubscription.toJSON()` gives a page. */
function subscription(endpoint = `https://fcm.googleapis.com/fcm/send/SECRET-${randomUUID()}`) {
  const ecdh = createECDH('prime256v1')
  ecdh.generateKeys()
  return { endpoint, keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url') } }
}
const rows = () => getDb().select().from(pushSubscriptions)
const queued = () => getDb().select().from(pushOutbox)

async function team() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await signedIn(await makeUser('member', 'Ana'))
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  await setAreaMember(admin, area.id, admin.userId, true)
  await setAreaMember(admin, area.id, ana.userId, true)
  const project = await createProject(admin, { areaId: area.id, name: 'Web' })
  return { admin, ana, project }
}

describe('OR-6 registering a device', () => {
  it('a person turns push on in a browser: the device is theirs, named after the browser, and the API never shows its endpoint or keys', async () => {
    const ana = await signedIn(await makeUser('member', 'Ana'))
    const sub = subscription()
    const device = await registerDevice(ana, sub, IPHONE)
    expect(device).toEqual({ id: expect.any(String), label: 'Safari · iPhone', createdAt: expect.any(Date), lastSuccessAt: null, current: true })
    expect(await listDevices(ana)).toEqual([device])
    for (const out of [device, await listDevices(ana)]) {
      for (const secret of [sub.endpoint, 'fcm.googleapis.com', sub.keys.p256dh, sub.keys.auth]) expect(JSON.stringify(out)).not.toContain(secret)
    }
    // Audited, without the endpoint.
    const [event] = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'push_device.register'))
    expect(event).toMatchObject({ actorId: ana.userId, resourceType: 'push_subscription', resourceId: device.id, changes: { label: 'Safari · iPhone' } })
    expect(JSON.stringify(event)).not.toContain('SECRET-')
  })

  it('the name comes from the browser unless the person gives one', async () => {
    expect(deviceLabel(CHROME_MAC)).toBe('Chrome · Mac')
    expect(deviceLabel('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0')).toBe('Edge · Windows')
    expect(deviceLabel('Mozilla/5.0 (Android 15; Mobile; rv:145.0) Gecko/145.0 Firefox/145.0')).toBe('Firefox · Android')
    expect(deviceLabel(undefined)).toBeNull()
    expect(deviceLabel('curl/8.7.1')).toBeNull()
    const ana = await signedIn(await makeUser('member', 'Ana'))
    const sub = subscription()
    expect((await registerDevice(ana, { ...sub, label: '  El meu portàtil ' }, CHROME_MAC)).label).toBe('El meu portàtil')
    expect((await registerDevice(ana, sub, CHROME_MAC)).label).toBe('El meu portàtil') // a refresh keeps the given name
  })

  it('registering the same subscription again changes nothing but its keys (idempotent)', async () => {
    const ana = await signedIn(await makeUser('member', 'Ana'))
    const sub = subscription()
    const first = await registerDevice(ana, sub, CHROME_MAC)
    const renewed = subscription(sub.endpoint)
    const again = await registerDevice(ana, renewed, CHROME_MAC)
    expect(again).toEqual(first)
    expect((await rows()).map(r => [r.id, r.p256dh])).toEqual([[first.id, renewed.keys.p256dh]])
    expect(await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'push_device.register'))).toHaveLength(1)
  })

  it('a browser has one device: a renewed subscription from the same session replaces the old one', async () => {
    const ana = await signedIn(await makeUser('member', 'Ana'))
    const old = await registerDevice(ana, subscription(), CHROME_MAC)
    const fresh = await registerDevice(ana, subscription(), CHROME_MAC)
    expect((await listDevices(ana)).map(d => d.id)).toEqual([fresh.id])
    expect(fresh.id).not.toBe(old.id)
  })

  it('opening the app only refreshes a device the server still knows: new keys, same device, and it follows the person to a new session', async () => {
    const ana = await signedIn(await makeUser('member', 'Ana'))
    const sub = subscription()
    const device = await registerDevice(ana, { ...sub, label: 'El meu mòbil' }, IPHONE)
    const again = await signedIn(ana)
    const refreshed = await registerDevice(again, { ...subscription(sub.endpoint), refresh: true }, IPHONE)
    expect(refreshed).toMatchObject({ id: device.id, label: 'El meu mòbil', current: true })
    expect((await rows()).map(r => r.sessionId)).toEqual([again.sessionId])
    // The browser renewed the subscription (a new endpoint): the device of this session takes it.
    const renewed = subscription()
    expect(await registerDevice(again, { ...renewed, refresh: true }, IPHONE)).toMatchObject({ id: device.id, label: 'El meu mòbil', current: true })
    expect((await rows()).map(r => r.endpoint)).toEqual([renewed.endpoint])
  })

  it('a device removed from elsewhere does not come back when its browser opens the app again', async () => {
    const ana = await signedIn(await makeUser('member', 'Ana'))
    const sub = subscription()
    const device = await registerDevice(ana, sub, IPHONE)
    await removeDevice(await signedIn(ana), device.id)
    await expectFail(registerDevice(ana, { ...sub, refresh: true }, IPHONE), 409, 'push_device_unknown')
    expect(await rows()).toEqual([])
    // Nor after the session ended (the device went with it): the person turns push on again themself.
    const later = await signedIn(ana)
    await expectFail(registerDevice(later, { ...sub, refresh: true }, IPHONE), 409, 'push_device_unknown')
    expect(await rows()).toEqual([])
    expect(await registerDevice(later, sub, IPHONE)).toMatchObject({ current: true })
  })

  it('a refresh does not revive a device whose session has ended, even while its row is still there', async () => {
    const user = await makeUser('member', 'Ana')
    const old = await signedIn(user)
    const sub = subscription()
    await registerDevice(old, sub, IPHONE)
    // The session expired; nothing has cleaned its row or the device's yet.
    await getDb().update(session).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(session.id, old.sessionId!))
    const again = await signedIn(user)
    await expectFail(registerDevice(again, { ...subscription(sub.endpoint), refresh: true }, IPHONE), 409, 'push_device_unknown')
    expect(await rows()).toEqual([]) // the stale device is gone, not moved to the new session
    expect(await listDevices(again)).toEqual([])
    // Turning push on is the person's click, as after any ended session.
    expect(await registerDevice(again, sub, IPHONE)).toMatchObject({ current: true })
  })

  it('a refresh never takes over another person\'s device', async () => {
    const ana = await signedIn(await makeUser('member', 'Ana'))
    const bru = await signedIn(await makeUser('member', 'Bru'))
    const sub = subscription()
    await registerDevice(ana, sub, IPHONE)
    await expectFail(registerDevice(bru, { ...sub, refresh: true }, CHROME_MAC), 409, 'push_device_unknown')
    expect((await rows()).map(r => r.userId)).toEqual([ana.userId])
    // Not even when Bru has a device of their own in this session.
    await registerDevice(bru, subscription(), CHROME_MAC)
    await expectFail(registerDevice(bru, { ...sub, refresh: true }, CHROME_MAC), 409, 'push_device_unknown')
    expect((await rows()).filter(r => r.endpoint === sub.endpoint).map(r => r.userId)).toEqual([ana.userId])
    expect(await rows()).toHaveLength(2)
  })

  it('refuses when push is off, an endpoint outside the known services, broken keys, and an eleventh device', async () => {
    const ana = await signedIn(await makeUser('member', 'Ana'))
    await expectFail(registerDevice(ana, subscription('https://internal.service/push/x')), 400, 'push_endpoint_not_allowed')
    await expectFail(registerDevice(ana, subscription('http://fcm.googleapis.com/fcm/send/x')), 400, 'push_endpoint_not_allowed')
    await expectFail(registerDevice(ana, { ...subscription(), keys: { p256dh: 'AAAA', auth: 'AAAA' } }), 400, 'invalid_subscription_keys')
    for (let i = 0; i < MAX_DEVICES; i++) await registerDevice(await signedIn(ana), subscription())
    await expectFail(registerDevice(await signedIn(ana), subscription()), 409, 'too_many_push_devices')
    expect(await rows()).toHaveLength(MAX_DEVICES)
    delete process.env.VAPID_PRIVATE_KEY
    await expectFail(registerDevice(ana, subscription()), 409, 'push_not_configured')
  })

  it('the limit of devices holds when two browsers of the same person turn push on at the same moment', async () => {
    const user = await makeUser('member', 'Ana')
    for (let i = 0; i < MAX_DEVICES - 1; i++) await registerDevice(await signedIn(user), subscription())
    const [one, two, three] = [await signedIn(user), await signedIn(user), await signedIn(user)]
    // Three idle connections, so the three registrations really run side by side.
    await Promise.all([1, 2, 3].map(() => getDb().transaction(tx => tx.execute(sql`select pg_sleep(0.05)`))))
    const results = await Promise.allSettled([one, two, three].map(s => registerDevice(s, subscription())))
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
    for (const r of results) if (r.status === 'rejected') expect(r.reason).toMatchObject({ statusCode: 409, data: { code: 'too_many_push_devices' } })
    expect(await rows()).toHaveLength(MAX_DEVICES)
  })

  it('only a person with a browser session: never a token, an assistant, an agent or a client user', async () => {
    const admin = await signedIn(await makeUser('admin', 'Admin'))
    const contract = routes.createPushSubscription
    authorize(contract, admin)
    const token = await actorFromBearer(`Bearer ${(await createOwnToken(admin, { name: 'w', scope: 'write', expiresInDays: 90 })).token}`)
    expect(() => authorize(contract, token)).toThrow(expect.objectContaining({ data: { code: 'token_not_allowed' } }))
    expect(() => authorize(contract, { ...admin, oauth: { grantId: 'g', clientName: 'Claude' } })).toThrow(expect.objectContaining({ data: { code: 'assistant_not_allowed' } }))
    const agent: Actor = { ...(await makeUser('member', 'Bot')), kind: 'agent' }
    expect(() => authorize(contract, agent)).toThrow(expect.objectContaining({ data: { code: 'agent_not_allowed' } }))
    const client: Actor = { userId: 'c', role: 'client', kind: 'person', canViewFinance: false, canPublish: false, canEditOthersTime: false }
    for (const c of [contract, routes.listPushSubscriptions, routes.deletePushSubscription, routes.testPushSubscription, routes.pushConfig]) {
      expect(() => authorize(c, client)).toThrow(expect.objectContaining({ statusCode: 403 }))
    }
    // The service holds the same line by itself (a proposal run or an in-process call has no session either).
    await expectFail(registerDevice(token, subscription()), 403, 'token_not_allowed')
    await expectFail(registerDevice(agent, subscription()), 403, 'agent_not_allowed')
    await expectFail(registerDevice(client, subscription()), 403, 'forbidden')
    await expectFail(listDevices(client), 403, 'forbidden')
    // A session that is no longer alive registers nothing.
    await expectFail(registerDevice(await signedIn(admin, new Date(Date.now() - 1000)), subscription()), 401, 'unauthenticated')
    expect(await rows()).toEqual([])
  })

  it('removing a device is a destructive route the assistant must have confirmed', () => {
    expect(routes.deletePushSubscription.confirm).toBe('destructive')
  })
})

describe('OR-6 my devices', () => {
  it('everyone sees, tests and removes only their own devices; a token lists them too, none marked as current', async () => {
    const ana = await signedIn(await makeUser('member', 'Ana'))
    const pau = await signedIn(await makeUser('member', 'Pau'))
    const admin = await signedIn(await makeUser('admin', 'Admin'))
    const anaPhone = await registerDevice(ana, subscription(), IPHONE)
    const anaLaptop = await registerDevice(await signedIn(ana), subscription(), CHROME_MAC)
    const pauPhone = await registerDevice(pau, subscription(), IPHONE)
    expect((await listDevices(ana)).map(d => [d.id, d.current])).toEqual([[anaPhone.id, true], [anaLaptop.id, false]])
    expect((await listDevices(pau)).map(d => d.id)).toEqual([pauPhone.id])
    expect(await listDevices(admin)).toEqual([]) // not even the admin sees other people's devices
    await expectFail(removeDevice(admin, pauPhone.id), 404, 'not_found')
    await expectFail(testDevice(ana, pauPhone.id), 404, 'not_found')
    const viaToken = await actorFromBearer(`Bearer ${(await createOwnToken(ana, { name: 'w', scope: 'write', expiresInDays: 90 })).token}`)
    expect((await listDevices(viaToken)).map(d => [d.id, d.current])).toEqual([[anaPhone.id, false], [anaLaptop.id, false]])
    // A lost phone is removed from the laptop (or with a token).
    expect(await removeDevice(viaToken, anaPhone.id)).toEqual({ ok: true })
    expect((await listDevices(ana)).map(d => d.id)).toEqual([anaLaptop.id])
    const [event] = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'push_device.remove'))
    expect(event).toMatchObject({ actorId: ana.userId, tokenId: viaToken.tokenId, resourceId: anaPhone.id })
    expect(JSON.stringify(event)).not.toContain('SECRET-')
  })

  it('on a shared computer the device follows whoever is signed in, and nothing queued for the previous person reaches it', async () => {
    const { admin, ana, project } = await team()
    const pau = await signedIn(await makeUser('member', 'Pau'))
    const sub = subscription()
    await registerDevice(ana, sub, CHROME_MAC)
    await createTask(admin, project.id, { title: 'Only for Ana', assigneeId: ana.userId })
    expect(await queued()).toHaveLength(1)
    const pauDevice = await registerDevice(pau, sub, CHROME_MAC)
    expect((await rows()).map(r => [r.id, r.userId])).toEqual([[pauDevice.id, pau.userId]])
    expect(await listDevices(ana)).toEqual([])
    expect(await queued()).toEqual([])
    await processPushOutbox()
    expect(sent).toEqual([])
  })

  it('signing out, or an administrator deactivating the account, removes the devices', async () => {
    const { admin, ana } = await team()
    const phone = await registerDevice(ana, subscription(), IPHONE)
    const laptopSession = await signedIn(ana)
    await registerDevice(laptopSession, subscription(), CHROME_MAC)
    await getDb().delete(session).where(eq(session.id, laptopSession.sessionId!)) // what signing out does
    expect((await listDevices(ana)).map(d => d.id)).toEqual([phone.id])
    await updateUser(admin, ana.userId, { active: false })
    expect(await rows()).toEqual([])
  })

  it('a test notification goes out at once and says what the push service answered', async () => {
    const ana = await signedIn(await makeUser('member', 'Ana'))
    const sub = subscription()
    const d = await registerDevice(ana, sub, IPHONE)
    expect(await testDevice(ana, d.id)).toEqual({ status: 'sent', code: null })
    expect(sent).toEqual([{ endpoint: sub.endpoint, headers: expect.objectContaining({ TTL: '60', Topic: expect.stringMatching(/^[0-9a-f]{32}$/) }) }])
    expect((await listDevices(ana))[0]!.lastSuccessAt).toBeInstanceOf(Date)
    expect(await queued()).toEqual([]) // not through the queue, and no notice in the bell
    expect(await listNotifications(ana, {})).toEqual([])
    answer = () => ({ status: 403, retryAfter: null })
    expect(await testDevice(ana, d.id)).toEqual({ status: 'failed', code: 'http_403' })
    answer = () => ({ status: 503, retryAfter: '30' })
    expect(await testDevice(ana, d.id)).toEqual({ status: 'failed', code: 'http_503' })
    const events = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'push_device.test'))
    expect(events.map(e => e.changes)).toEqual([{ status: 'sent', code: null }, { status: 'failed', code: 'http_403' }, { status: 'failed', code: 'http_503' }])
    answer = () => ({ status: 410, retryAfter: null })
    expect(await testDevice(ana, d.id)).toEqual({ status: 'gone', code: 'http_410' })
    expect(await listDevices(ana)).toEqual([])
    const other = await registerDevice(ana, subscription(), IPHONE)
    delete process.env.VAPID_PRIVATE_KEY
    await expectFail(testDevice(ana, other.id), 409, 'push_not_configured')
    expect(sent).toHaveLength(4)
  })

  it('the data export holds nothing of a device', async () => {
    const admin = await signedIn(await makeUser('admin', 'Admin'))
    const sub = subscription()
    await registerDevice(admin, sub, IPHONE)
    const dump = JSON.stringify(await dataExport(admin))
    for (const secret of [sub.endpoint, 'fcm.googleapis.com', sub.keys.p256dh, sub.keys.auth]) expect(dump).not.toContain(secret)
  })
})

describe('OR-6 what is pushed', () => {
  it('until the person chooses, push is on for the kinds that ask for action and off for the rest', async () => {
    const ana = await makeUser('member', 'Ana')
    const prefs = await getNotificationPreferences(ana)
    expect(prefs.map(p => p.kind)).toEqual([...TEAM_NOTIFICATION_KINDS])
    expect(prefs.filter(p => p.push).map(p => p.kind).sort()).toEqual([...PUSH_DEFAULT_KINDS].sort())
    expect(PUSH_DEFAULT_KINDS).toHaveLength(14) // + project_health (v0.30.0), client_ask_answered (v0.48.0)
    expect(prefs.every(p => p.inApp)).toBe(true)
    expect(prefs.filter(p => !p.email).map(p => p.kind)).toEqual(['well_done_received']) // well-done (v0.49.0): a kindness is not mailed
  })

  it('an assigned task reaches every device of the assignee with the bell\'s headline; turning the kind off stops it, the bell goes on', async () => {
    const { admin, ana, project } = await team()
    await registerDevice(ana, subscription(), IPHONE)
    await registerDevice(await signedIn(ana), subscription(), CHROME_MAC)
    await registerDevice(await signedIn(admin), subscription(), CHROME_MAC) // the admin's own device: nothing for them here
    await createTask(admin, project.id, { title: 'Design the logo', assigneeId: ana.userId })
    expect(await queued()).toHaveLength(2)
    expect(await processPushOutbox()).toMatchObject({ sent: 2 })
    expect(sent).toHaveLength(2)

    const after = await setNotificationPreference(ana, 'task_assigned', { push: false })
    expect(after.find(p => p.kind === 'task_assigned')).toMatchObject({ push: false, email: true })
    await createTask(admin, project.id, { title: 'Another', assigneeId: ana.userId })
    expect((await listNotifications(ana, {})).map(n => n.title)).toEqual(['Another', 'Design the logo']) // still in the bell
    expect((await queued()).filter(r => r.status === 'pending')).toEqual([])
    await processPushOutbox()
    expect(sent).toHaveLength(2)

    // Back to the default of the kind (on for an assigned task).
    expect((await setNotificationPreference(ana, 'task_assigned', { push: null })).find(p => p.kind === 'task_assigned')!.push).toBe(true)
    await createTask(admin, project.id, { title: 'Third', assigneeId: ana.userId })
    expect((await queued()).filter(r => r.status === 'pending')).toHaveLength(2)
  })

  it('email and push are set independently; changing one leaves the other as it was', async () => {
    const ana = await makeUser('member', 'Ana')
    const pref = async (kind: string) => (await getNotificationPreferences(ana)).find(p => p.kind === kind)
    await setNotificationPreference(ana, 'due_soon', { push: true }) // off by default
    expect(await pref('due_soon')).toMatchObject({ email: true, push: true })
    await setNotificationPreference(ana, 'due_soon', { email: false }) // the body older clients send
    expect(await pref('due_soon')).toMatchObject({ email: false, push: true })
    await setNotificationPreference(ana, 'due_soon', { email: true, push: false })
    expect(await pref('due_soon')).toMatchObject({ email: true, push: false })
    await setNotificationPreference(ana, 'client_comment', { email: false })
    expect(await pref('client_comment')).toMatchObject({ email: false, push: true }) // the kind's default, untouched
    // The contract takes either or both, never neither.
    const body = routes.setNotificationPreference.body
    expect(body.safeParse({ email: false }).success).toBe(true)
    expect(body.safeParse({ push: null }).success).toBe(true)
    expect(body.safeParse({}).success).toBe(false)
    await expectFail(setNotificationPreference(ana, 'update_published', { push: true }), 400, 'invalid_kind')
  })

  it('client users have no push: their preferences do not carry it and cannot set it', async () => {
    const client = { userId: (await makeUser('member', 'Carla')).userId, role: 'client', kind: 'person', canViewFinance: false, canPublish: false, canEditOthersTime: false } as Actor
    const prefs = await setNotificationPreference(client, 'portal_published', { email: false, push: true })
    expect(prefs).toEqual([
      { kind: 'portal_published', inApp: true, email: false }, { kind: 'portal_reminder', inApp: true, email: true }, { kind: 'request_reply', inApp: true, email: true },
    ])
    expect(routes.portalSetNotificationPreference.body.safeParse({ email: true, push: true }).data).toEqual({ email: true })
  })

  it('without VAPID keys an assignment queues nothing, and the preferences still work', async () => {
    const { admin, ana, project } = await team()
    await registerDevice(ana, subscription(), IPHONE)
    delete process.env.VAPID_PRIVATE_KEY
    await createTask(admin, project.id, { title: 'Design the logo', assigneeId: ana.userId })
    expect(await queued()).toEqual([])
    expect((await setNotificationPreference(ana, 'task_assigned', { push: false })).find(p => p.kind === 'task_assigned')!.push).toBe(false)
    expect(sent).toEqual([])
  })
})

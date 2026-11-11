// v0.8.0 calendari-real OR-1: calendar connections and credentials (product/specs/calendari-real.md, behaviors 1, 7, 8).
import { randomBytes } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { authorize } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, calendarConnections } from '../server/database/schema'
import { createAgent } from '../server/services/agents'
import { loadActor, type Actor } from '../server/services/access/actor'
import {
  adminDisconnectCalendar, completeGoogle, connectCaldav, disconnectMyCalendar, getMyCalendar, listCalendarConnections,
  setCalendarProviders, setCalendarTargets, startGoogle,
} from '../server/services/calendar-sync/connections'
import { decryptSecret, encryptSecret } from '../server/services/calendar-sync/crypto'
import { ProviderError, type GoogleApi } from '../server/services/calendar-sync/google'
import type { CaldavApi } from '../server/services/calendar-sync/caldav'
import { updateUser } from '../server/services/users'
import { expectFail, makeUser, resetDb } from './helpers'

const KEY = randomBytes(32).toString('base64')
const calls: string[] = []
const fakeGoogle: GoogleApi = {
  authUrl: ({ state, codeChallenge, redirectUri }) => `https://accounts.example/auth?state=${encodeURIComponent(state)}&cc=${codeChallenge}&r=${encodeURIComponent(redirectUri)}`,
  exchangeCode: async ({ code }) => {
    calls.push(`exchange:${code}`)
    if (code === 'bad') throw new ProviderError('google_invalid_grant', 400, true)
    return { refreshToken: 'REFRESH-SECRET-1', accessToken: 'access', expiresIn: 3600 }
  },
  refresh: async () => ({ accessToken: 'access', expiresIn: 3600 }),
  createCalendar: async (_t, { name }) => { calls.push(`create:${name}`); return 'cal-whitespring@group.calendar.google.com' },
  calendarExists: async () => true,
  revoke: async (token) => { calls.push(`revoke:${token}`) },
}
const fakeCaldav: CaldavApi = {
  discover: async (c) => {
    if (c.password === 'wrong') throw new ProviderError('calendar_auth_failed', 401, true)
    if (c.serverUrl.includes('down')) throw new ProviderError('caldav_unreachable', 502)
    return { homeUrl: `${c.serverUrl}/123/calendars/`, calendars: [{ url: `${c.serverUrl}/123/calendars/home/`, name: 'Casa' }, { url: `${c.serverUrl}/123/calendars/work/`, name: 'Feina' }] }
  },
  makeCalendar: async (c, home) => {
    if (c.username === 'nomk@icloud.test') throw new ProviderError('caldav_mkcalendar_failed', 400)
    return `${home}whitespring-1/`
  },
}

beforeEach(async () => {
  await resetDb()
  process.env.CALENDAR_ENCRYPTION_KEY = KEY
  process.env.GOOGLE_CLIENT_ID = 'client-id'
  process.env.GOOGLE_CLIENT_SECRET = 'client-secret'
  calls.length = 0
  setCalendarProviders({ google: fakeGoogle, caldav: fakeCaldav })
})
afterEach(() => {
  delete process.env.CALENDAR_ENCRYPTION_KEY; delete process.env.GOOGLE_CLIENT_ID; delete process.env.GOOGLE_CLIENT_SECRET
  setCalendarProviders({ google: null, caldav: null })
})

async function googleConnect(actor: Actor, code = 'good') {
  const { url } = await startGoogle(actor)
  const state = new URL(url).searchParams.get('state')!
  return completeGoogle(actor, { code, state })
}

describe('calendar connections (calendari-real 04)', () => {
  it('credentials are only ever stored encrypted and never returned', async () => {
    const ana = await makeUser('member', 'Ana')
    const mine = await googleConnect(ana)
    expect(mine.connection).toMatchObject({ provider: 'google', calendarId: 'cal-whitespring@group.calendar.google.com', calendarReady: true, status: 'ok' })
    expect(calls).toEqual(['exchange:good', 'create:Whitespring'])
    expect(JSON.stringify(mine)).not.toContain('REFRESH-SECRET-1')
    const [row] = await getDb().select().from(calendarConnections).where(eq(calendarConnections.userId, ana.userId))
    expect(row!.secretEnc).not.toContain('REFRESH-SECRET-1')
    expect(row!.secretEnc.startsWith('v1:')).toBe(true)
    expect(decryptSecret(row!.secretEnc)).toBe('REFRESH-SECRET-1')
    const audits = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'calendar.connect'))
    expect(JSON.stringify(audits)).not.toContain('REFRESH-SECRET-1')
    // Another key cannot read it (rotated or lost key: reconnect).
    process.env.CALENDAR_ENCRYPTION_KEY = randomBytes(32).toString('base64')
    expect(() => decryptSecret(row!.secretEnc)).toThrow(expect.objectContaining({ data: expect.objectContaining({ code: 'calendar_auth_failed' }) }))
    // AES-GCM detects tampering.
    process.env.CALENDAR_ENCRYPTION_KEY = KEY
    const parts = encryptSecret('x').value.split(':')
    parts[3] = Buffer.from('y').toString('base64url')
    expect(() => decryptSecret(parts.join(':'))).toThrow()
  })

  it('the Google state is bound to the person, expires and cannot be forged', async () => {
    const ana = await makeUser('member', 'Ana')
    const pau = await makeUser('member', 'Pau')
    const { url } = await startGoogle(ana)
    const u = new URL(url)
    expect(u.searchParams.get('cc')).toMatch(/^[\w-]{43}$/) // PKCE S256
    expect(decodeURIComponent(u.searchParams.get('r')!)).toMatch(/\/calendar\/google\/callback$/)
    const state = u.searchParams.get('state')!
    await expectFail(completeGoogle(pau, { code: 'good', state }), 400, 'calendar_auth_failed') // someone else's state
    await expectFail(completeGoogle(ana, { code: 'good', state: 'forged' }), 400, 'calendar_auth_failed')
    await expectFail(completeGoogle(ana, { error: 'access_denied', state }), 400, 'calendar_auth_failed')
    const expired = encryptSecret(JSON.stringify({ u: ana.userId, v: 'v', exp: Date.now() - 1 })).value
    await expectFail(completeGoogle(ana, { code: 'good', state: expired }), 400, 'calendar_auth_failed')
    await expectFail(completeGoogle(ana, { code: 'bad', state }), 400, 'calendar_auth_failed') // provider refuses
    expect(await getDb().select().from(calendarConnections)).toEqual([])
  })

  it('CalDAV: tested before saving, own calendar or a chosen one, busy calendars', async () => {
    const ana = await makeUser('member', 'Ana')
    await expectFail(connectCaldav(ana, { username: 'ana@icloud.test', appPassword: 'wrong' }), 400, 'calendar_auth_failed')
    await expectFail(connectCaldav(ana, { serverUrl: 'https://down.example', username: 'a', appPassword: 'p' }), 502, 'caldav_unreachable')
    const ok = await connectCaldav(ana, { username: 'ana@icloud.test', appPassword: 'abcd-efgh-ijkl-mnop' })
    expect(ok.connection).toMatchObject({ provider: 'caldav', serverUrl: 'https://caldav.icloud.com', username: 'ana@icloud.test', calendarReady: true })
    expect(ok.connection!.calendars.map(c => c.name)).toEqual(['Casa', 'Feina', 'Whitespring'])
    expect(JSON.stringify(ok)).not.toContain('abcd-efgh')
    const busy = await setCalendarTargets(ana, { busyCalendars: [ok.connection!.calendars[1]!.url] })
    expect(busy.connection!.busyCalendars).toEqual(['https://caldav.icloud.com/123/calendars/work/'])
    await expectFail(setCalendarTargets(ana, { calendarId: 'https://elsewhere.example/x/' }), 400, 'validation_error')

    // The server refuses to create a calendar: the person picks one.
    const pau = await makeUser('member', 'Pau')
    const nomk = await connectCaldav(pau, { username: 'nomk@icloud.test', appPassword: 'p' })
    expect(nomk.connection).toMatchObject({ calendarId: null, calendarReady: false })
    const picked = await setCalendarTargets(pau, { calendarId: nomk.connection!.calendars[1]!.url })
    expect(picked.connection!.calendarReady).toBe(true)
  })

  it('one connection per person; reconnecting the same provider replaces it', async () => {
    const ana = await makeUser('member', 'Ana')
    await googleConnect(ana)
    await expectFail(connectCaldav(ana, { username: 'a', appPassword: 'p' }), 409, 'calendar_already_connected')
    await googleConnect(ana) // e.g. after a revoked token
    expect(await getDb().select().from(calendarConnections)).toHaveLength(1)
  })

  it('only people connect; agents and tokens cannot; clients never', async () => {
    const admin = await makeUser('admin', 'Admin')
    const bot = await createAgent(admin, { name: 'Bot', scope: 'write', expiresInDays: null })
    const agent = { ...(await loadActor(bot.agent.id)), tokenId: bot.id, scope: 'write' as const }
    await expectFail(startGoogle(agent), 403, 'agent_not_allowed')
    await expectFail(connectCaldav(agent, { username: 'a', appPassword: 'p' }), 403, 'agent_not_allowed')
    for (const r of [routes.startGoogleCalendar, routes.connectCaldav, routes.disconnectMyCalendar, routes.setCalendarTargets])
      expect(() => authorize(r, { ...admin, tokenId: 't', scope: 'write' })).toThrow() // session only
    expect((await getMyCalendar(agent)).connection).toBeNull()
  })

  it('without the key (or without the Google client) the integration is off and says so', async () => {
    const ana = await makeUser('member', 'Ana')
    delete process.env.GOOGLE_CLIENT_ID
    expect((await getMyCalendar(ana)).available).toEqual({ google: false, caldav: true })
    await expectFail(startGoogle(ana), 503, 'calendar_unavailable')
    delete process.env.CALENDAR_ENCRYPTION_KEY
    expect((await getMyCalendar(ana)).available).toEqual({ google: false, caldav: false })
    await expectFail(connectCaldav(ana, { username: 'a', appPassword: 'p' }), 503, 'calendar_unavailable')
    process.env.CALENDAR_ENCRYPTION_KEY = Buffer.alloc(16).toString('base64') // wrong length
    expect((await getMyCalendar(ana)).available.caldav).toBe(false)
  })

  it('disconnecting deletes credentials (Google revoked); the admin sees only who and the state; deactivation disconnects', async () => {
    const admin = await makeUser('admin', 'Admin')
    const ana = await makeUser('member', 'Ana')
    const pau = await makeUser('member', 'Pau')
    await googleConnect(ana)
    await connectCaldav(pau, { username: 'pau@icloud.test', appPassword: 'p' })
    const list = await listCalendarConnections(admin)
    expect(list.map(c => [c.name, c.provider, c.status])).toEqual([['Ana', 'google', 'ok'], ['Pau', 'caldav', 'ok']])
    expect(Object.keys(list[0]!).sort()).toEqual(['createdAt', 'lastErrorCode', 'lastSyncedAt', 'name', 'provider', 'status', 'userId'])
    await expectFail(listCalendarConnections(ana), 403)
    await disconnectMyCalendar(ana)
    expect(calls).toContain('revoke:REFRESH-SECRET-1')
    await expectFail(disconnectMyCalendar(ana), 404)
    await adminDisconnectCalendar(admin, pau.userId)
    await googleConnect(ana)
    await updateUser(admin, ana.userId, { active: false })
    expect(await getDb().select().from(calendarConnections)).toEqual([])
    expect((await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'calendar.disconnect'))).map(e => (e.changes as { reason: string }).reason))
      .toEqual(['person', 'admin', 'deactivated'])
  })
})

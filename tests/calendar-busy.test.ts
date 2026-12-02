// v0.8.0 calendari-real OR-2: busy time from connected calendars (product/specs/calendari-real.md, behaviors 2, 7).
import { randomBytes } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { calendarBusy, calendarConnections, calendarJobs, notifications } from '../server/database/schema'
import { createAgent } from '../server/services/agents'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createArea, setAreaMember } from '../server/services/areas'
import { planWeek } from '../server/services/assist/plan-week'
import { nextTask } from '../server/services/assist/next-task'
import { listBusy } from '../server/services/calendar-sync/busy'
import type { CaldavApi } from '../server/services/calendar-sync/caldav'
import { connectCaldav, completeGoogle, setCalendarProviders, startGoogle, syncMyCalendar } from '../server/services/calendar-sync/connections'
import { ProviderError, type GoogleApi } from '../server/services/calendar-sync/google'
import { busyFromIcs, parseDuration } from '../server/services/calendar-sync/ics'
import { processCalendarJobs, scheduleBusyRefreshes } from '../server/services/calendar-sync/sync'
import { createBlock } from '../server/services/planning'
import { createProject } from '../server/services/projects'
import { createTask } from '../server/services/tasks'
import { addDays, fromZoned, mondayOf, toZoned } from '../shared/utils/tz'
import { expectFail, makeUser, resetDb } from './helpers'

const TZ = 'Europe/Andorra'
const at = (date: string, hm: string) => fromZoned(date, Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3)), TZ)
// Busy time is read from 14 days back to 56 days ahead of now, so what goes through a refresh lives in the current
// week: `day(0)` is this week's Monday, `day(3)` its Thursday. Fixed dates would leave the window as time passes.
const day = (n: number) => addDays(mondayOf(toZoned(new Date(), TZ).date), n)
const icsDay = (n: number) => day(n).replaceAll('-', '')
const ics = (...events: string[]) => ['BEGIN:VCALENDAR', 'VERSION:2.0', ...events.map(e => `BEGIN:VEVENT\r\n${e}\r\nEND:VEVENT`), 'END:VCALENDAR'].join('\r\n')

let googleBusy: { start: Date, end: Date }[] = []
let googleFails: ProviderError | null = null
let caldavEvents: Record<string, string[]> = {}
const google: GoogleApi = {
  authUrl: ({ state }) => `https://accounts.example/auth?state=${encodeURIComponent(state)}`,
  exchangeCode: async () => ({ refreshToken: 'r', accessToken: 'a', expiresIn: 3600 }),
  refresh: async () => { if (googleFails) throw googleFails; return { accessToken: 'a', expiresIn: 3600 } },
  createCalendar: async () => 'ws-cal', calendarExists: async () => true, revoke: async () => undefined,
  freeBusy: async () => googleBusy,
}
const caldav: CaldavApi = {
  discover: async c => ({ homeUrl: `${c.serverUrl}/h/`, calendars: [{ url: `${c.serverUrl}/h/home/`, name: 'Casa' }, { url: `${c.serverUrl}/h/work/`, name: 'Feina' }] }),
  makeCalendar: async (_c, home) => `${home}ws/`,
  eventsIn: async (_c, url) => caldavEvents[url] ?? [],
}

beforeEach(async () => {
  await resetDb()
  process.env.CALENDAR_ENCRYPTION_KEY = randomBytes(32).toString('base64')
  process.env.GOOGLE_CLIENT_ID = 'id'; process.env.GOOGLE_CLIENT_SECRET = 'secret'
  googleBusy = []; googleFails = null; caldavEvents = {}
  setCalendarProviders({ google, caldav })
})
afterEach(() => {
  delete process.env.CALENDAR_ENCRYPTION_KEY; delete process.env.GOOGLE_CLIENT_ID; delete process.env.GOOGLE_CLIENT_SECRET
  setCalendarProviders({ google: null, caldav: null })
})

async function connectGoogle(a: Actor) {
  const state = new URL((await startGoogle(a)).url).searchParams.get('state')!
  await completeGoogle(a, { code: 'c', state })
  const [c] = await getDb().select().from(calendarConnections).where(eq(calendarConnections.userId, a.userId))
  return c!
}

describe('iCalendar reader (calendari-real 01)', () => {
  it('keeps only busy intervals: UTC, TZID, floating, durations, all-day, free, cancelled, tentative', () => {
    const out = busyFromIcs(ics(
      'UID:a\r\nSUMMARY:Secret meeting\r\nDTSTART:20261111T090000Z\r\nDTEND:20261111T100000Z',
      'UID:b\r\nDTSTART;TZID=America/New_York:20261111T090000\r\nDURATION:PT1H30M',
      'UID:c\r\nDTSTART:20261111T150000\r\nDTEND:20261111T160000', // floating: installation zone
      'UID:d\r\nDTSTART;VALUE=DATE:20261112\r\nDTEND;VALUE=DATE:20261113', // all-day, not marked busy
      'UID:e\r\nDTSTART;VALUE=DATE:20261113\r\nTRANSP:OPAQUE', // all-day marked busy
      'UID:f\r\nDTSTART:20261111T110000Z\r\nDTEND:20261111T120000Z\r\nTRANSP:TRANSPARENT',
      'UID:g\r\nDTSTART:20261111T110000Z\r\nDTEND:20261111T120000Z\r\nSTATUS:CANCELLED',
      'UID:h\r\nDTSTART:20261111T130000Z\r\nDTEND:20261111T140000Z\r\nSTATUS:TENTATIVE',
      'UID:i\r\nDTSTART:20261111T130000Z', // no end, not all-day: nothing
    ), TZ)
    expect(out.map(b => [b.uid, b.start.toISOString(), b.end.toISOString(), b.tentative])).toEqual([
      ['a', '2026-11-11T09:00:00.000Z', '2026-11-11T10:00:00.000Z', false],
      ['b', '2026-11-11T14:00:00.000Z', '2026-11-11T15:30:00.000Z', false],
      ['c', '2026-11-11T14:00:00.000Z', '2026-11-11T15:00:00.000Z', false],
      ['e', at('2026-11-13', '00:00').toISOString(), at('2026-11-14', '00:00').toISOString(), false],
      ['h', '2026-11-11T13:00:00.000Z', '2026-11-11T14:00:00.000Z', true],
    ])
    expect(JSON.stringify(out)).not.toContain('Secret')
    expect(parseDuration('P1W')).toBe(7 * 86_400_000)
    expect(parseDuration('nope')).toBeNull()
    // Folded lines.
    expect(busyFromIcs('BEGIN:VEVENT\r\nUID:x\r\nDTSTART:20261111T09\r\n 0000Z\r\nDTEND:20261111T100000Z\r\nEND:VEVENT', TZ)).toHaveLength(1)
  })
})

describe('busy time (calendari-real 02)', () => {
  it('Google free/busy and CalDAV calendars are read into busy intervals, without any text; our calendar never counts', async () => {
    const ana = await makeUser('member', 'Ana')
    const pau = await makeUser('member', 'Pau')
    googleBusy = [{ start: at(day(3), '10:00'), end: at(day(3), '11:00') }]
    await connectGoogle(ana)
    await connectCaldav(pau, { username: 'pau@icloud.test', appPassword: 'p' })
    caldavEvents = {
      'https://caldav.icloud.com/h/home/': [ics(`UID:x\r\nSUMMARY:Dentista\r\nDTSTART:${icsDay(3)}T080000Z\r\nDTEND:${icsDay(3)}T090000Z`)],
      'https://caldav.icloud.com/h/ws/': [ics(`UID:block-1@whitespring\r\nDTSTART:${icsDay(3)}T120000Z\r\nDTEND:${icsDay(3)}T130000Z`)], // ours
    }
    expect(await processCalendarJobs()).toBe(5) // busy refresh + first publication each, and Google's push channel (no-op here)
    const win = { from: at(day(0), '00:00'), to: at(day(7), '00:00') }
    expect((await listBusy(ana, win)).map(b => [b.startsAt.toISOString(), b.tentative])).toEqual([[at(day(3), '10:00').toISOString(), false]])
    expect((await listBusy(ana, { ...win, userId: pau.userId })).map(b => b.startsAt.toISOString())).toEqual([`${day(3)}T08:00:00.000Z`])
    expect(JSON.stringify(await getDb().select().from(calendarBusy))).not.toContain('Dentista')
    const [c] = await getDb().select().from(calendarConnections).where(eq(calendarConnections.userId, pau.userId))
    expect(c).toMatchObject({ status: 'ok', lastErrorCode: null })
    expect(c!.lastSyncedAt).not.toBeNull()
    // Only the chosen calendars count.
    caldavEvents['https://caldav.icloud.com/h/work/'] = [ics(`UID:w\r\nDTSTART:${icsDay(4)}T080000Z\r\nDTEND:${icsDay(4)}T090000Z`)]
    await getDb().update(calendarConnections).set({ busyCalendars: ['https://caldav.icloud.com/h/work/'] }).where(eq(calendarConnections.id, c!.id))
    await syncMyCalendar(pau)
    await processCalendarJobs()
    expect((await listBusy(pau, win)).map(b => b.startsAt.toISOString())).toEqual([`${day(4)}T08:00:00.000Z`])
  })

  it('who sees it: any internal actor planning that person, never clients; ranges are bounded', async () => {
    const ana = await makeUser('member', 'Ana')
    const admin = await makeUser('admin', 'Admin')
    const bot = await createAgent(admin, { name: 'Bot', scope: 'read', expiresInDays: null })
    googleBusy = [{ start: at(day(3), '10:00'), end: at(day(3), '11:00') }]
    await connectGoogle(ana)
    await processCalendarJobs()
    const win = { from: at(day(0), '00:00'), to: at(day(7), '00:00'), userId: ana.userId }
    expect(await listBusy({ ...(await loadActor(bot.agent.id)), tokenId: bot.id, scope: 'read' }, win)).toHaveLength(1)
    expect(await listBusy(admin, win)).toHaveLength(1)
    await expectFail(listBusy({ ...ana, role: 'client' }, win), 403)
    await expectFail(listBusy(ana, { ...win, to: new Date(win.from.getTime() + 43 * 86_400_000) }), 400, 'invalid_interval')
    await expectFail(listBusy(ana, { ...win, userId: bot.agent.id }), 400, 'invalid_user') // agents have no calendar
    expect(await listBusy(admin, { ...win, userId: admin.userId })).toEqual([]) // not connected
  })

  it('credentials gone → "reconnect" once, notified, no endless retries; other errors are retried later', async () => {
    const ana = await makeUser('member', 'Ana')
    const c = await connectGoogle(ana)
    googleFails = new ProviderError('google_invalid_grant', 400, true)
    await processCalendarJobs()
    const [after] = await getDb().select().from(calendarConnections).where(eq(calendarConnections.id, c.id))
    expect(after).toMatchObject({ status: 'reauth', lastErrorCode: 'calendar_auth_failed' })
    expect((await getDb().select().from(notifications).where(eq(notifications.userId, ana.userId))).map(n => n.kind)).toEqual(['calendar_reauth'])
    expect((await getDb().select().from(calendarJobs).where(eq(calendarJobs.connectionId, c.id))).every(j => j.doneAt)).toBe(true) // nothing left retrying
    expect(await scheduleBusyRefreshes()).toBe(0) // waits for the person

    const pau = await makeUser('member', 'Pau')
    await connectCaldav(pau, { username: 'p', appPassword: 'p' })
    caldav.eventsIn = async () => { throw new ProviderError('caldav_unreachable', 502) }
    const now = new Date()
    await processCalendarJobs(20, now)
    const [p] = await getDb().select().from(calendarConnections).where(eq(calendarConnections.userId, pau.userId))
    expect(p).toMatchObject({ status: 'error', lastErrorCode: 'caldav_unreachable' })
    const [job] = (await getDb().select().from(calendarJobs).where(eq(calendarJobs.connectionId, p!.id))).filter(j => j.kind === 'refresh_busy')
    expect(job!.doneAt).toBeNull()
    expect(job!.runAfter.getTime()).toBeGreaterThan(now.getTime()) // backoff
    caldav.eventsIn = async (_c, url) => caldavEvents[url] ?? []
  })

  it('refreshes are queued when due, once, and concurrent workers never run the same job twice', async () => {
    const ana = await makeUser('member', 'Ana')
    const c = await connectGoogle(ana)
    let reads = 0
    google.freeBusy = async () => { reads++; return [] }
    await Promise.all([processCalendarJobs(), processCalendarJobs(), processCalendarJobs()])
    expect(reads).toBe(1)
    expect(await scheduleBusyRefreshes()).toBe(0) // just synced
    expect(await scheduleBusyRefreshes(new Date(Date.now() + 16 * 60_000))).toBe(1) // Google: every 15 min
    expect(await scheduleBusyRefreshes(new Date(Date.now() + 16 * 60_000))).toBe(1) // already queued: still one of each
    expect((await getDb().select().from(calendarJobs).where(eq(calendarJobs.connectionId, c.id))).filter(j => !j.doneAt).map(j => j.kind).sort()).toEqual(['pull_changes', 'refresh_busy'])
    google.freeBusy = async () => googleBusy
  })

  it('planning warns on busy time; the week plan avoids meetings; "planned now" is not on top of a meeting', async () => {
    const admin = await makeUser('admin', 'Admin')
    const ana = await makeUser('member', 'Ana')
    const area = await createArea(admin, { name: 'Estudi', visibility: 'all_internal' })
    await setAreaMember(admin, area.id, ana.userId, true)
    const p = await createProject(admin, { areaId: area.id, name: 'Web' })
    const task = await createTask(admin, p.id, { title: 'Maqueta', assigneeId: ana.userId, estimateMinutes: 120, dueDate: '2030-03-08' })
    googleBusy = [{ start: at('2030-03-04', '09:00'), end: at('2030-03-04', '12:00') }]
    const now = new Date()
    const c = await connectGoogle(ana)
    await processCalendarJobs()
    // Busy time far ahead: read the window around the test week directly.
    await getDb().insert(calendarBusy).values({ connectionId: c.id, startsAt: at('2030-03-04', '09:00'), endsAt: at('2030-03-04', '12:00'), tentative: false })
    const onMeeting = await createBlock(ana, { taskId: task.id, startsAt: at('2030-03-04', '10:00'), endsAt: at('2030-03-04', '11:00') })
    expect(onMeeting.overlapsBusy).toBe(true)
    const free = await createBlock(ana, { taskId: task.id, startsAt: at('2030-03-04', '14:00'), endsAt: at('2030-03-04', '15:00') })
    expect(free.overlapsBusy).toBe(false)
    const plan = await planWeek(ana, { week: '2030-W10' }, new Date('2030-01-01T00:00:00Z'))
    for (const s of plan.suggestions) expect(s.endsAt <= at('2030-03-04', '09:00') || s.startsAt >= at('2030-03-04', '12:00')).toBe(true)
    // The meeting does not count toward the 8 h of planned work: Monday can still take work after 12:00.
    expect(plan.suggestions.some(s => s.startsAt >= at('2030-03-04', '12:00') && s.startsAt < at('2030-03-05', '00:00'))).toBe(false) // estimate already planned by the two blocks
    // Now: a block planned right now under a meeting is not "planned now".
    await getDb().insert(calendarBusy).values({ connectionId: c.id, startsAt: new Date(now.getTime() - 60_000), endsAt: new Date(now.getTime() + 3600_000), tentative: false })
    const t2 = await createTask(admin, p.id, { title: 'Ara', assigneeId: ana.userId })
    await createBlock(ana, { taskId: t2.id, startsAt: new Date(now.getTime() - 60_000), endsAt: new Date(now.getTime() + 3600_000) })
    expect((await nextTask(ana, {}, now)).task?.reasons ?? []).not.toContain('planned_now')
  })
})

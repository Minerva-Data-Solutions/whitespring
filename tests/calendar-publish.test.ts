// v0.8.0 calendari-real OR-3: blocks published to the person's calendar (product/specs/calendari-real.md, behaviors 1, 3, 5).
import { randomBytes } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { calendarConnections, calendarEventLinks, timeEntries } from '../server/database/schema'
import type { Actor } from '../server/services/access/actor'
import { createArea, setAreaMember } from '../server/services/areas'
import type { CaldavApi } from '../server/services/calendar-sync/caldav'
import { completeGoogle, connectCaldav, disconnectMyCalendar, setCalendarProviders, startGoogle } from '../server/services/calendar-sync/connections'
import { googleEventId, type CalendarEventInput, type GoogleApi } from '../server/services/calendar-sync/google'
import { toIcsEvent } from '../server/services/calendar-sync/ics'
import { processCalendarJobs } from '../server/services/calendar-sync/sync'
import { copyBlock, createBlock, deleteBlock, updateBlock } from '../server/services/planning'
import { createProject, updateProject } from '../server/services/projects'
import { createTask, updateTask } from '../server/services/tasks'
import { makeUser, resetDb } from './helpers'

/** A fake calendar per provider: event id/url → what was written. */
const google = new Map<string, CalendarEventInput>()
const caldav = new Map<string, string>()
const removed: string[] = []
const fakeGoogle: GoogleApi = {
  authUrl: ({ state }) => `https://accounts.example/auth?state=${encodeURIComponent(state)}`,
  exchangeCode: async () => ({ refreshToken: 'r', accessToken: 'a', expiresIn: 3600 }),
  refresh: async () => ({ accessToken: 'a', expiresIn: 3600 }),
  createCalendar: async () => 'ws-cal', calendarExists: async () => true, revoke: async () => undefined,
  freeBusy: async () => [],
  putEvent: async (_t, cal, e) => { google.set(`${cal}/${googleEventId(e.id)}`, e); return { etag: `"${e.sequence}"`, updated: new Date() } },
  deleteEvent: async (_t, cal, id) => { google.delete(`${cal}/${id}`); removed.push(`google:${id}`) },
  deleteCalendar: async (_t, cal) => { removed.push(`calendar:${cal}`); for (const k of [...google.keys()]) if (k.startsWith(`${cal}/`)) google.delete(k) },
}
const fakeCaldav: CaldavApi = {
  discover: async c => ({ homeUrl: `${c.serverUrl}/h/`, calendars: [{ url: `${c.serverUrl}/h/home/`, name: 'Casa' }] }),
  makeCalendar: async (_c, home) => `${home}whitespring-1/`,
  eventsIn: async () => [],
  putEvent: async (_c, cal, e) => { const url = `${cal}block-${e.id}.ics`; caldav.set(url, toIcsEvent(e)); return { url, etag: `"e${e.sequence}"` } },
  deleteEvent: async (_c, url) => { caldav.delete(url); removed.push(`caldav:${url}`) },
  deleteCollection: async (_c, url) => { removed.push(`collection:${url}`) },
}

beforeEach(async () => {
  await resetDb()
  process.env.CALENDAR_ENCRYPTION_KEY = randomBytes(32).toString('base64')
  process.env.GOOGLE_CLIENT_ID = 'id'; process.env.GOOGLE_CLIENT_SECRET = 'secret'
  google.clear(); caldav.clear(); removed.length = 0
  setCalendarProviders({ google: fakeGoogle, caldav: fakeCaldav })
})
afterEach(() => {
  delete process.env.CALENDAR_ENCRYPTION_KEY; delete process.env.GOOGLE_CLIENT_ID; delete process.env.GOOGLE_CLIENT_SECRET
  setCalendarProviders({ google: null, caldav: null })
})

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const area = await createArea(admin, { name: 'Estudi', visibility: 'all_internal' })
  await setAreaMember(admin, area.id, ana.userId, true)
  const web = await createProject(admin, { areaId: area.id, name: 'Web Acme', agreedAmount: '9999.00' })
  const task = await createTask(admin, web.id, { title: 'Maqueta', assigneeId: ana.userId })
  return { admin, ana, web, task }
}
async function connectGoogle(a: Actor) {
  const state = new URL((await startGoogle(a)).url).searchParams.get('state')!
  await completeGoogle(a, { code: 'c', state })
}
const soon = (h: number) => new Date(Date.now() + h * 3600_000)

describe('publishing blocks (calendari-real 02/04)', () => {
  it('existing blocks are published when connecting; new, moved, copied and deleted blocks follow', async () => {
    const { admin, ana, task } = await setup()
    const before = await createBlock(ana, { taskId: task.id, startsAt: soon(2), endsAt: soon(3), note: 'NOTA-INTERNA' })
    await createBlock(ana, { taskId: task.id, startsAt: soon(-72), endsAt: soon(-71) }) // past: not published
    await connectGoogle(ana)
    await processCalendarJobs(); await processCalendarJobs()
    expect([...google.keys()]).toEqual([`ws-cal/${googleEventId(before.id)}`])
    const e = google.get(`ws-cal/${googleEventId(before.id)}`)!
    expect(e).toMatchObject({ summary: 'Maqueta · Web Acme', start: before.startsAt, end: before.endsAt })
    expect(e.description).toMatch(/^Whitespring: http.*\/planning\?week=\d{4}-\d{2}-\d{2}$/)
    expect(JSON.stringify(e)).not.toMatch(/NOTA-INTERNA|9999/) // never notes or amounts

    // Planned by someone else for her: published too.
    const byAdmin = await createBlock(admin, { taskId: task.id, userId: ana.userId, startsAt: soon(5), endsAt: soon(6) })
    const moved = await updateBlock(ana, before.id, before.version, { startsAt: soon(4), endsAt: soon(5) })
    const copies = await copyBlock(ana, before.id, [1])
    await processCalendarJobs()
    expect(google.size).toBe(3)
    expect(google.get(`ws-cal/${googleEventId(before.id)}`)).toMatchObject({ start: moved.startsAt, sequence: moved.version })
    expect(google.has(`ws-cal/${googleEventId(copies[0]!.id)}`)).toBe(true)
    const [link] = await getDb().select().from(calendarEventLinks).where(eq(calendarEventLinks.blockId, before.id))
    expect(link).toMatchObject({ eventRef: googleEventId(before.id), etag: `"${moved.version}"`, publishedVersion: moved.version })

    await deleteBlock(admin, byAdmin.id)
    await processCalendarJobs()
    expect(google.has(`ws-cal/${googleEventId(byAdmin.id)}`)).toBe(false)
    expect(removed).toEqual([`google:${googleEventId(byAdmin.id)}`])
    // Nothing else changes: no time entries appear from planning.
    expect(await getDb().select().from(timeEntries)).toEqual([])
  })

  it('renaming the task or project updates the published title; a block moved to another person changes calendar', async () => {
    const { admin, ana, web, task } = await setup()
    const pau = await makeUser('member', 'Pau')
    await connectGoogle(ana)
    await connectCaldav(pau, { username: 'pau@icloud.test', appPassword: 'p' })
    const b = await createBlock(ana, { taskId: task.id, startsAt: soon(2), endsAt: soon(3) })
    await processCalendarJobs()
    await updateTask(admin, task.id, task.version, { title: 'Maqueta v2' })
    await updateProject(admin, web.id, 1, { name: 'Web Acme 2027' })
    await processCalendarJobs()
    expect(google.get(`ws-cal/${googleEventId(b.id)}`)!.summary).toBe('Maqueta v2 · Web Acme 2027')

    await updateBlock(admin, b.id, b.version, { userId: pau.userId })
    await processCalendarJobs()
    expect(google.has(`ws-cal/${googleEventId(b.id)}`)).toBe(false)
    const ics = caldav.get(`https://caldav.icloud.com/h/whitespring-1/block-${b.id}.ics`)!
    expect(ics).toContain(`UID:block-${b.id}@whitespring`)
    expect(ics).toContain('SUMMARY:Maqueta v2 · Web Acme 2027')
    expect(ics).toMatch(/DTSTART:\d{8}T\d{6}Z/)
  })

  it('no connection or no target calendar: nothing is queued or written', async () => {
    const { ana, task } = await setup()
    await createBlock(ana, { taskId: task.id, startsAt: soon(2), endsAt: soon(3) })
    expect(await processCalendarJobs()).toBe(0)
    // CalDAV without a calendar of ours yet (the person must choose one): blocks wait.
    fakeCaldav.makeCalendar = async () => { throw new Error('no') }
    await connectCaldav(ana, { username: 'a', appPassword: 'p' })
    await processCalendarJobs()
    expect(caldav.size).toBe(0)
    fakeCaldav.makeCalendar = async (_c, home) => `${home}whitespring-1/`
  })

  it('disconnecting removes what we published: the Google calendar, or our CalDAV collection; blocks stay', async () => {
    const { ana, task } = await setup()
    const pau = await makeUser('member', 'Pau')
    await connectGoogle(ana)
    await connectCaldav(pau, { username: 'pau@icloud.test', appPassword: 'p' })
    await createBlock(ana, { taskId: task.id, startsAt: soon(2), endsAt: soon(3) })
    await processCalendarJobs()
    await disconnectMyCalendar(ana)
    await disconnectMyCalendar(pau)
    expect(removed).toEqual(['calendar:ws-cal', 'collection:https://caldav.icloud.com/h/whitespring-1/'])
    expect(await getDb().select().from(calendarConnections)).toEqual([])
    expect(await getDb().select().from(calendarEventLinks)).toEqual([])
  })

  it('iCalendar output: escaped text, folded long lines, UTC times', () => {
    const out = toIcsEvent({ id: '00000000-0000-4000-8000-000000000001', summary: 'Textos, legals; i \\ més — '.repeat(4), description: 'Línia 1\nLínia 2', url: 'https://x.example/planning?week=2026-11-11', start: new Date('2026-11-11T09:00:00Z'), end: new Date('2026-11-11T10:00:00Z'), timeZone: 'Europe/Andorra', sequence: 3 }, new Date('2026-11-11T08:00:00Z'))
    expect(out).toContain('DTSTART:20261111T090000Z')
    expect(out).toContain('DESCRIPTION:Línia 1\\nLínia 2')
    expect(out).toContain('SUMMARY:Textos\\, legals\\; i \\\\ més')
    for (const line of out.split('\r\n')) expect(Buffer.byteLength(line, 'utf8')).toBeLessThanOrEqual(75)
  })
})

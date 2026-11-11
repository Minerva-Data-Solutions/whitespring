// v0.8.0 calendari-real OR-4: changes made in the calendar come back (product/specs/calendari-real.md, behaviors 3–6).
import { randomBytes } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents, calendarConnections, calendarJobs, notifications, plannedBlocks, tasks, timeEntries } from '../server/database/schema'
import type { Actor } from '../server/services/access/actor'
import { createArea, setAreaMember } from '../server/services/areas'
import type { CaldavApi } from '../server/services/calendar-sync/caldav'
import { completeGoogle, connectCaldav, setCalendarProviders, startGoogle } from '../server/services/calendar-sync/connections'
import { googleEventId, type CalendarEventInput, type GoogleApi, type RemoteEvent } from '../server/services/calendar-sync/google'
import { toIcsEvent } from '../server/services/calendar-sync/ics'
import { handleGoogleNotice, pullChanges, renewChannel } from '../server/services/calendar-sync/pull'
import { processCalendarJobs } from '../server/services/calendar-sync/sync'
import { createBlock, updateBlock } from '../server/services/planning'
import { createProject } from '../server/services/projects'
import { createTask } from '../server/services/tasks'
import { hashToken } from '../server/services/tokens'
import { makeUser, resetDb } from './helpers'

// ---- a fake Google calendar with a change feed
let gEvents = new Map<string, RemoteEvent>()
let gChanged: string[] = []
let gTick = 1
let watches: { id: string, token: string, address: string }[] = []
const gEtag = () => `"g${gTick++}"`
function gPut(e: CalendarEventInput) {
  const ref = googleEventId(e.id)
  const ev: RemoteEvent = { ref, blockId: e.id, deleted: false, start: e.start, end: e.end, allDay: false, recurring: false, updated: new Date(), etag: gEtag(), summary: e.summary }
  gEvents.set(ref, ev)
  gChanged.push(ref)
  return ev
}
/** The person edits the event in Google. */
function gEdit(ref: string, patch: Partial<RemoteEvent>) {
  const ev = { ...gEvents.get(ref)!, ...patch, etag: gEtag(), updated: patch.updated ?? new Date() }
  gEvents.set(ref, ev)
  gChanged.push(ref)
}
const google: GoogleApi = {
  authUrl: ({ state }) => `https://accounts.example/auth?state=${encodeURIComponent(state)}`,
  exchangeCode: async () => ({ refreshToken: 'r', accessToken: 'a', expiresIn: 3600 }),
  refresh: async () => ({ accessToken: 'a', expiresIn: 3600 }),
  createCalendar: async () => 'ws-cal', calendarExists: async () => true, revoke: async () => undefined, freeBusy: async () => [],
  putEvent: async (_t, _c, e) => { const ev = gPut(e); return { etag: ev.etag, updated: ev.updated } },
  deleteEvent: async (_t, _c, id) => { const ev = gEvents.get(id); if (ev) { gEvents.set(id, { ...ev, deleted: true, etag: gEtag() }); gChanged.push(id) } },
  deleteCalendar: async () => undefined,
  listChanges: async (_t, _c, syncToken) => {
    if (syncToken === 'expired') throw Object.assign(new (await import('../server/services/calendar-sync/google')).ProviderError('google_sync_expired', 410))
    const refs = syncToken ? [...new Set(gChanged)] : [...gEvents.keys()]
    gChanged = []
    return { events: refs.map(r => gEvents.get(r)!).filter(e => syncToken || !e.deleted), nextSyncToken: `t${gTick}` }
  },
  watch: async (_t, _c, p) => { watches.push(p); return { resourceId: 'res-1', expiration: new Date(Date.now() + 7 * 86_400_000) } },
  stopChannel: async () => undefined,
}
// ---- a fake CalDAV calendar
let dav = new Map<string, { etag: string, data: string }>()
let davTick = 1
const caldav: CaldavApi = {
  discover: async c => ({ homeUrl: `${c.serverUrl}/h/`, calendars: [] }),
  makeCalendar: async (_c, home) => `${home}whitespring-1/`,
  eventsIn: async () => [],
  putEvent: async (_c, cal, e) => { const url = `${cal}block-${e.id}.ics`; const etag = `"d${davTick++}"`; dav.set(url, { etag, data: toIcsEvent(e) }); return { url, etag } },
  deleteEvent: async (_c, url) => { dav.delete(url) },
  deleteCollection: async () => undefined,
  listObjects: async () => [...dav.entries()].map(([url, o]) => ({ url, etag: o.etag, data: o.data })),
}

beforeEach(async () => {
  await resetDb()
  process.env.CALENDAR_ENCRYPTION_KEY = randomBytes(32).toString('base64')
  process.env.GOOGLE_CLIENT_ID = 'id'; process.env.GOOGLE_CLIENT_SECRET = 'secret'
  gEvents = new Map(); gChanged = []; watches = []; dav = new Map()
  setCalendarProviders({ google, caldav })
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
  const p = await createProject(admin, { areaId: area.id, name: 'Web' })
  const task = await createTask(admin, p.id, { title: 'Maqueta', assigneeId: ana.userId, dueDate: '2030-01-31' })
  return { admin, ana, task }
}
async function connectGoogle(a: Actor) {
  const state = new URL((await startGoogle(a)).url).searchParams.get('state')!
  await completeGoogle(a, { code: 'c', state })
  const [c] = await getDb().select().from(calendarConnections).where(eq(calendarConnections.userId, a.userId))
  return c!
}
const h = (n: number) => new Date(Date.UTC(2030, 0, 10, n))
const blockRow = async (id: string) => (await getDb().select().from(plannedBlocks).where(eq(plannedBlocks.id, id)))[0]

describe('changes from the calendar (calendari-real 03)', () => {
  it('moving the event moves the block; our own writes are not echoed; due dates and time entries never change', async () => {
    const { ana, task } = await setup()
    const c = await connectGoogle(ana)
    const b = await createBlock(ana, { taskId: task.id, startsAt: h(9), endsAt: h(10) })
    await processCalendarJobs()
    expect((await pullChanges(c.id))).toEqual({ moved: 0, deleted: 0, rejected: 0 }) // first full read: nothing new
    gEdit(googleEventId(b.id), { start: h(14), end: h(16) })
    expect(await pullChanges(c.id)).toEqual({ moved: 1, deleted: 0, rejected: 0 })
    expect(await blockRow(b.id)).toMatchObject({ startsAt: h(14), endsAt: h(16), version: b.version + 1 })
    // Not written back (no echo) and nothing else touched.
    expect((await getDb().select().from(calendarJobs).where(eq(calendarJobs.kind, 'publish_block'))).filter(j => !j.doneAt)).toEqual([])
    expect((await pullChanges(c.id)).moved).toBe(0)
    expect((await getDb().select().from(tasks).where(eq(tasks.id, task.id)))[0]!.dueDate).toBe('2030-01-31')
    expect(await getDb().select().from(timeEntries)).toEqual([])
    const ev = (await getDb().select().from(auditEvents).where(eq(auditEvents.resourceId, b.id))).find(a => a.action === 'block.update')
    expect(ev).toMatchObject({ actorId: ana.userId, changes: expect.objectContaining({ via: 'calendar' }) })
  })

  it('deleting the event deletes the block (audited); a block deleted in Whitespring deletes the event', async () => {
    const { admin, ana, task } = await setup()
    const c = await connectGoogle(ana)
    const b1 = await createBlock(ana, { taskId: task.id, startsAt: h(9), endsAt: h(10) })
    const b2 = await createBlock(admin, { taskId: task.id, userId: ana.userId, startsAt: h(11), endsAt: h(12) })
    await processCalendarJobs()
    await pullChanges(c.id)
    gEdit(googleEventId(b1.id), { deleted: true })
    expect((await pullChanges(c.id)).deleted).toBe(1)
    expect(await blockRow(b1.id)).toBeUndefined()
    expect((await getDb().select().from(auditEvents).where(eq(auditEvents.resourceId, b1.id))).map(a => a.action)).toContain('block.delete')
    expect(await blockRow(b2.id)).toBeDefined()
    // Expired sync token: a full read; an event missing from it is a deletion too.
    gEvents.delete(googleEventId(b2.id))
    await getDb().update(calendarConnections).set({ syncCursor: 'expired' }).where(eq(calendarConnections.id, c.id))
    expect((await pullChanges(c.id)).deleted).toBe(1)
    expect(await blockRow(b2.id)).toBeUndefined()
  })

  it('a move into a shape no block can take is undone and the person is told', async () => {
    const { ana, task } = await setup()
    const c = await connectGoogle(ana)
    const b = await createBlock(ana, { taskId: task.id, startsAt: h(9), endsAt: h(10) })
    await processCalendarJobs()
    await pullChanges(c.id)
    for (const patch of [{ allDay: true }, { recurring: true }, { start: h(0), end: new Date(h(0).getTime() + 30 * 3600_000) }]) {
      gEdit(googleEventId(b.id), patch)
      expect((await pullChanges(c.id)).rejected).toBe(1)
      await processCalendarJobs() // written back
      expect(gEvents.get(googleEventId(b.id))).toMatchObject({ start: h(9), end: h(10) })
      gEvents.set(googleEventId(b.id), { ...gEvents.get(googleEventId(b.id))!, allDay: false, recurring: false })
    }
    expect(await blockRow(b.id)).toMatchObject({ startsAt: h(9), endsAt: h(10) })
    expect((await getDb().select().from(notifications).where(eq(notifications.userId, ana.userId))).map(n => n.kind)).toContain('calendar_rejected_move')
  })

  it('the title belongs to Whitespring: edited in the calendar, it is written again', async () => {
    const { ana, task } = await setup()
    const c = await connectGoogle(ana)
    const b = await createBlock(ana, { taskId: task.id, startsAt: h(9), endsAt: h(10) })
    await processCalendarJobs()
    await pullChanges(c.id)
    gEdit(googleEventId(b.id), { summary: 'Un altre títol' })
    await pullChanges(c.id)
    await processCalendarJobs()
    expect(gEvents.get(googleEventId(b.id))!.summary).toBe('Maqueta · Web')
  })

  it('conflict: moved on both sides since the last sync, the most recent change wins (audited)', async () => {
    const { ana, task } = await setup()
    const c = await connectGoogle(ana)
    const b = await createBlock(ana, { taskId: task.id, startsAt: h(9), endsAt: h(10) })
    await processCalendarJobs()
    await pullChanges(c.id)
    // Calendar first (older), then Whitespring (newer, not published yet): Whitespring wins.
    gEdit(googleEventId(b.id), { start: h(13), end: h(14), updated: new Date(Date.now() - 60_000) })
    const local = await updateBlock(ana, b.id, b.version, { startsAt: h(15), endsAt: h(16) })
    await pullChanges(c.id)
    expect(await blockRow(b.id)).toMatchObject({ startsAt: h(15), version: local.version })
    await processCalendarJobs()
    expect(gEvents.get(googleEventId(b.id))).toMatchObject({ start: h(15), end: h(16) })
    // Whitespring first, then the calendar (newer): the calendar wins.
    const local2 = await updateBlock(ana, b.id, local.version, { startsAt: h(17), endsAt: h(18) })
    await getDb().update(plannedBlocks).set({ updatedAt: new Date(Date.now() - 60_000) }).where(eq(plannedBlocks.id, b.id))
    gEdit(googleEventId(b.id), { start: h(19), end: h(20), updated: new Date() })
    await pullChanges(c.id)
    expect(await blockRow(b.id)).toMatchObject({ startsAt: h(19), version: local2.version + 1 })
    expect((await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'calendar.conflict'))).map(a => (a.changes as { winner: string }).winner)).toEqual(['whitespring', 'calendar'])
  })

  it('CalDAV: moves read from our calendar, deletions are objects that disappeared', async () => {
    const { ana, task } = await setup()
    await connectCaldav(ana, { username: 'ana@icloud.test', appPassword: 'p' })
    const [c] = await getDb().select().from(calendarConnections).where(eq(calendarConnections.userId, ana.userId))
    const b1 = await createBlock(ana, { taskId: task.id, startsAt: h(9), endsAt: h(10) })
    const b2 = await createBlock(ana, { taskId: task.id, startsAt: h(11), endsAt: h(12) })
    await processCalendarJobs()
    expect(await pullChanges(c!.id)).toEqual({ moved: 0, deleted: 0, rejected: 0 })
    const url1 = `https://caldav.icloud.com/h/whitespring-1/block-${b1.id}.ics`
    // Moved in Apple Calendar: new times, new etag.
    dav.set(url1, { etag: '"moved"', data: dav.get(url1)!.data.replace(/DTSTART:\d{8}T\d{6}Z/, 'DTSTART:20300110T150000Z').replace(/DTEND:\d{8}T\d{6}Z/, 'DTEND:20300110T153000Z') })
    dav.delete(`https://caldav.icloud.com/h/whitespring-1/block-${b2.id}.ics`)
    expect(await pullChanges(c!.id)).toEqual({ moved: 1, deleted: 1, rejected: 0 })
    expect(await blockRow(b1.id)).toMatchObject({ startsAt: h(15), endsAt: new Date(Date.UTC(2030, 0, 10, 15, 30)) })
    expect(await blockRow(b2.id)).toBeUndefined()
  })

  it('Google push: a channel per connection; a notice with the right token queues a pull, anything else is ignored', async () => {
    const { ana } = await setup()
    const c = await connectGoogle(ana)
    const prevUrl = process.env.APP_URL
    process.env.APP_URL = 'https://ops.example.com'
    try {
      await renewChannel(c.id)
      expect(watches).toEqual([{ id: expect.any(String), token: expect.any(String), address: 'https://ops.example.com/calendar/google/notify' }])
      const [row] = await getDb().select().from(calendarConnections).where(eq(calendarConnections.id, c.id))
      expect(row!.channelTokenHash).toBe(hashToken(watches[0]!.token)) // only the hash is kept
      expect(await handleGoogleNotice({ channelId: row!.channelId!, token: 'wrong', state: 'exists' })).toBe(false)
      expect(await handleGoogleNotice({ channelId: 'unknown', token: watches[0]!.token })).toBe(false)
      expect(await handleGoogleNotice({ channelId: row!.channelId!, token: watches[0]!.token, state: 'sync' })).toBe(true)
      const before = (await getDb().select().from(calendarJobs).where(eq(calendarJobs.kind, 'pull_changes'))).length
      expect(await handleGoogleNotice({ channelId: row!.channelId!, token: watches[0]!.token, state: 'exists' })).toBe(true)
      expect((await getDb().select().from(calendarJobs).where(eq(calendarJobs.kind, 'pull_changes'))).length).toBe(before + 1)
    }
    finally { process.env.APP_URL = prevUrl }
    // Without a public HTTPS address no channel is opened (the 15-minute check covers it).
    watches = []
    await renewChannel(c.id)
    expect(watches).toEqual([])
  })
})

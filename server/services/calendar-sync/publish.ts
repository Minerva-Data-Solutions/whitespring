// Publishing blocks (calendari-real 02/04): every planned block of a connected person goes to their "Whitespring"
// calendar as «Task · Project» with a link back; never hours, amounts or notes. Changes in Whitespring are queued and
// written within seconds; the link table remembers the event and the block version written (no echo, OR-4).
import { and, eq, gte, inArray } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../../database'
import { calendarConnections, calendarEventLinks, plannedBlocks, projects, tasks } from '../../database/schema'
import { fromZoned, toZoned } from '../../../shared/utils/tz'
import { getSettings } from '../settings'
import { providers } from './connections'
import { decryptSecret } from './crypto'
import { googleEventId } from './google'
import { caldavCreds, enqueue, googleToken } from './sync'

const appUrl = () => (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, '')

async function connectionOf(db: DbOrTx, userId: string) {
  const [c] = await db.select().from(calendarConnections).where(eq(calendarConnections.userId, userId))
  return c && c.status !== 'reauth' ? c : null
}

/** Queue the publication of blocks (after create, move, copy, rename of their task or project). */
export async function queuePublish(db: DbOrTx, blockIds: string[]) {
  if (!blockIds.length) return
  const rows = await db.select({ id: plannedBlocks.id, connectionId: calendarConnections.id }).from(plannedBlocks)
    .innerJoin(calendarConnections, eq(calendarConnections.userId, plannedBlocks.userId))
    .where(inArray(plannedBlocks.id, blockIds))
  for (const r of rows) await enqueue(db, r.connectionId, 'publish_block', r.id)
}

/** Before a block is deleted (or moves to another person): queue its event's removal, keep nothing behind. */
export async function queueUnpublish(db: DbOrTx, blockId: string) {
  const [l] = await db.select().from(calendarEventLinks).where(eq(calendarEventLinks.blockId, blockId))
  if (!l) return
  await db.delete(calendarEventLinks).where(eq(calendarEventLinks.blockId, blockId))
  await enqueue(db, l.connectionId, 'delete_event', l.eventRef)
}

export const queuePublishForTask = async (db: DbOrTx, taskId: string) =>
  queuePublish(db, (await db.select({ id: plannedBlocks.id }).from(plannedBlocks).innerJoin(calendarEventLinks, eq(calendarEventLinks.blockId, plannedBlocks.id)).where(eq(plannedBlocks.taskId, taskId))).map(r => r.id))

export const queuePublishForProject = async (db: DbOrTx, projectId: string) =>
  queuePublish(db, (await db.select({ id: plannedBlocks.id }).from(plannedBlocks).innerJoin(calendarEventLinks, eq(calendarEventLinks.blockId, plannedBlocks.id))
    .innerJoin(tasks, eq(tasks.id, plannedBlocks.taskId)).where(eq(tasks.projectId, projectId))).map(r => r.id))

/** Write one block to its person's calendar (create or replace). */
export async function publishBlock(connectionId: string, blockId: string) {
  const db = getDb()
  const [c] = await db.select().from(calendarConnections).where(eq(calendarConnections.id, connectionId))
  if (!c || !c.calendarId) return
  const [b] = await db.select({ id: plannedBlocks.id, userId: plannedBlocks.userId, startsAt: plannedBlocks.startsAt, endsAt: plannedBlocks.endsAt, version: plannedBlocks.version, taskTitle: tasks.title, projectName: projects.name })
    .from(plannedBlocks).innerJoin(tasks, eq(tasks.id, plannedBlocks.taskId)).innerJoin(projects, eq(projects.id, tasks.projectId)).where(eq(plannedBlocks.id, blockId))
  if (!b || b.userId !== c.userId) return
  const { timezone } = await getSettings()
  const day = toZoned(b.startsAt, timezone).date
  const url = `${appUrl()}/planning?week=${day}`
  const event = { id: b.id, summary: `${b.taskTitle} · ${b.projectName}`, description: `Whitespring: ${url}`, url, start: b.startsAt, end: b.endsAt, timeZone: timezone, sequence: b.version }
  let ref: string
  let etag: string | null
  let updated: Date | null = null
  if (c.provider === 'google') {
    const r = await providers().google.putEvent(await googleToken(c), c.calendarId, event)
    ref = googleEventId(b.id); etag = r.etag; updated = r.updated
  }
  else {
    const r = await providers().caldav.putEvent(caldavCreds(c), c.calendarId, event)
    ref = r.url; etag = r.etag
  }
  const values = { connectionId: c.id, eventRef: ref, etag, publishedVersion: b.version, remoteUpdatedAt: updated, updatedAt: new Date() }
  await db.insert(calendarEventLinks).values({ blockId: b.id, ...values }).onConflictDoUpdate({ target: calendarEventLinks.blockId, set: values })
}

export async function deleteEvent(connectionId: string, eventRef: string) {
  const db = getDb()
  const [c] = await db.select().from(calendarConnections).where(eq(calendarConnections.id, connectionId))
  if (!c || !c.calendarId) return
  if (c.provider === 'google') await providers().google.deleteEvent(await googleToken(c), c.calendarId, eventRef)
  else await providers().caldav.deleteEvent(caldavCreds(c), eventRef)
}

/** Right after connecting: publish the person's blocks from today on. */
export async function initialPublish(connectionId: string) {
  const db = getDb()
  const [c] = await db.select().from(calendarConnections).where(eq(calendarConnections.id, connectionId))
  if (!c) return
  const { timezone } = await getSettings()
  const startOfToday = fromZoned(toZoned(new Date(), timezone).date, 0, timezone)
  const ids = await db.select({ id: plannedBlocks.id }).from(plannedBlocks)
    .where(and(eq(plannedBlocks.userId, c.userId), gte(plannedBlocks.endsAt, startOfToday)))
  for (const b of ids) await enqueue(db, c.id, 'publish_block', b.id)
}

/** Disconnecting: remove what we published (our calendar if we created it, else our events). Best effort. */
export async function retirePublished(c: typeof calendarConnections.$inferSelect, createdByUs: boolean) {
  if (!c.calendarId) return
  try {
    if (c.provider === 'google') {
      const token = await googleToken(c)
      if (c.channelId && c.channelResourceId) await providers().google.stopChannel(token, { id: c.channelId, resourceId: c.channelResourceId })
      return await providers().google.deleteCalendar(token, c.calendarId)
    }
    const creds = { serverUrl: c.serverUrl!, username: c.username!, password: decryptSecret(c.secretEnc) }
    if (createdByUs) return await providers().caldav.deleteCollection(creds, c.calendarId)
    const links = await getDb().select({ ref: calendarEventLinks.eventRef }).from(calendarEventLinks).where(eq(calendarEventLinks.connectionId, c.id))
    for (const l of links) await providers().caldav.deleteEvent(creds, l.ref).catch(() => undefined)
  }
  catch (err) { console.error('[calendar] retiring published events failed', (err as { code?: string }).code ?? (err as Error).name) }
}

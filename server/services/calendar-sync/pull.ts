// Changes made in the calendar come back (calendari-real 03): moving an event moves its block, deleting it deletes
// the block. Only start, end and deletion travel this way; the title belongs to Whitespring and is written again.
// Never touches due dates or time entries. Conflicts: the most recent change wins and the other one is audited.
import { randomBytes } from 'node:crypto'
import { and, eq, inArray } from 'drizzle-orm'
import { getDb } from '../../database'
import { calendarConnections, calendarEventLinks, plannedBlocks, projects, tasks } from '../../database/schema'
import { audit } from '../audit'
import { notify } from '../notifications'
import { getSettings } from '../settings'
import { hashToken } from '../tokens'
import { providers } from './connections'
import { ProviderError, type RemoteEvent } from './google'
import { readOwnEvent } from './ics'
import { caldavCreds, enqueue, googleToken } from './sync'

const MAX_BLOCK_MS = 24 * 3600_000
export const CHANNEL_TTL_MS = 7 * 86_400_000
type Connection = typeof calendarConnections.$inferSelect

async function remoteEvents(c: Connection): Promise<{ events: RemoteEvent[], full: boolean }> {
  if (c.provider === 'google') {
    const token = await googleToken(c)
    let r: Awaited<ReturnType<ReturnType<typeof providers>['google']['listChanges']>>
    let full = !c.syncCursor
    try { r = await providers().google.listChanges(token, c.calendarId!, c.syncCursor) }
    catch (err) {
      if (!(err instanceof ProviderError && err.code === 'google_sync_expired')) throw err
      // Expired sync token: read everything again.
      full = true
      r = await providers().google.listChanges(token, c.calendarId!, null)
    }
    await getDb().update(calendarConnections).set({ syncCursor: r.nextSyncToken, updatedAt: new Date() }).where(eq(calendarConnections.id, c.id))
    return { events: r.events, full }
  }
  const { timezone } = await getSettings()
  const objects = await providers().caldav.listObjects(caldavCreds(c), c.calendarId!)
  return {
    full: true,
    events: objects.map((o) => {
      const e = readOwnEvent(o.data, timezone)
      const m = e?.uid ? /^block-([0-9a-f-]{36})@whitespring$/.exec(e.uid) : null
      return { ref: o.url, blockId: m?.[1] ?? null, deleted: false, start: e?.start ?? null, end: e?.end ?? null, allDay: !!e?.allDay, recurring: !!e?.recurring, updated: e?.updated ?? null, etag: o.etag, summary: e?.summary ?? null }
    }),
  }
}

/** Read the calendar and apply what changed there to the blocks. */
export async function pullChanges(connectionId: string, now = new Date()) {
  const db = getDb()
  const [c] = await db.select().from(calendarConnections).where(eq(calendarConnections.id, connectionId))
  if (!c || !c.calendarId || c.status === 'reauth') return { moved: 0, deleted: 0, rejected: 0 }
  const { events, full } = await remoteEvents(c)
  const links = await db.select().from(calendarEventLinks).where(eq(calendarEventLinks.connectionId, c.id))
  const byRef = new Map(links.map(l => [l.eventRef, l]))
  const seen = new Set<string>()
  const result = { moved: 0, deleted: 0, rejected: 0 }

  const blockIds = links.map(l => l.blockId)
  const blocks = blockIds.length ? await db.select({ id: plannedBlocks.id, startsAt: plannedBlocks.startsAt, endsAt: plannedBlocks.endsAt, version: plannedBlocks.version, updatedAt: plannedBlocks.updatedAt, userId: plannedBlocks.userId, title: tasks.title, project: projects.name })
    .from(plannedBlocks).innerJoin(tasks, eq(tasks.id, plannedBlocks.taskId)).innerJoin(projects, eq(projects.id, tasks.projectId)).where(inArray(plannedBlocks.id, blockIds)) : []
  const blockOf = new Map(blocks.map(b => [b.id, b]))

  for (const e of events) {
    const link = byRef.get(e.ref)
    if (!link) continue // not one of ours (or already handled)
    seen.add(e.ref)
    const b = blockOf.get(link.blockId)
    if (!b) continue
    if (e.deleted) { await deleteFromCalendar(c, b.id, b.title); result.deleted++; continue }
    if (e.etag && e.etag === link.etag) continue // our own write coming back
    const expectedTitle = `${b.title} · ${b.project}`
    const invalid = e.allDay || e.recurring || !e.start || !e.end || e.end <= e.start || e.end.getTime() - e.start.getTime() > MAX_BLOCK_MS
    if (invalid) {
      // Not a shape a block can take: the event is written back as the block, and the person is told.
      await enqueue(db, c.id, 'publish_block', b.id)
      await notify(db, { userId: c.userId, kind: 'calendar_rejected_move', title: b.title, resourceType: 'planned_block', resourceId: b.id, path: '/planning', dedupeKey: `rejected:${b.id}:${e.etag ?? now.getTime()}` })
      result.rejected++
      continue
    }
    const sameTimes = e.start!.getTime() === b.startsAt.getTime() && e.end!.getTime() === b.endsAt.getTime()
    const localPending = b.version > link.publishedVersion
    if (!sameTimes) {
      // Both sides changed since the last sync: the most recent change wins.
      const remoteWins = !localPending || (e.updated ?? now) >= b.updatedAt
      if (localPending) await audit(db, c.userId, 'calendar.conflict', 'planned_block', b.id, { winner: remoteWins ? 'calendar' : 'whitespring' })
      if (remoteWins) {
        const [u] = await db.update(plannedBlocks).set({ startsAt: e.start!, endsAt: e.end!, version: b.version + 1, updatedAt: now })
          .where(and(eq(plannedBlocks.id, b.id), eq(plannedBlocks.version, b.version))).returning({ version: plannedBlocks.version })
        if (!u) { await enqueue(db, c.id, 'pull_changes'); continue } // changed meanwhile: look again later
        await audit(db, c.userId, 'block.update', 'planned_block', b.id, { via: 'calendar', startsAt: e.start, endsAt: e.end })
        // Already in the calendar: record it as published so it is not written back (no echo).
        await db.update(calendarEventLinks).set({ etag: e.etag, publishedVersion: u.version, remoteUpdatedAt: e.updated, updatedAt: now }).where(eq(calendarEventLinks.blockId, b.id))
        result.moved++
        if (e.summary !== null && e.summary !== expectedTitle) await enqueue(db, c.id, 'publish_block', b.id)
        continue
      }
      await enqueue(db, c.id, 'publish_block', b.id)
      continue
    }
    // Same times, other etag: e.g. the person edited the title, which belongs to Whitespring.
    if (e.summary !== null && e.summary !== expectedTitle) await enqueue(db, c.id, 'publish_block', b.id)
    else await db.update(calendarEventLinks).set({ etag: e.etag, remoteUpdatedAt: e.updated, updatedAt: now }).where(eq(calendarEventLinks.blockId, b.id))
  }

  // A full listing has every event: a linked one that is gone was deleted in the calendar.
  if (full) {
    for (const l of links) {
      if (seen.has(l.eventRef)) continue
      const b = blockOf.get(l.blockId)
      if (b) { await deleteFromCalendar(c, b.id, b.title); result.deleted++ }
    }
  }
  await db.update(calendarConnections).set({ lastSyncedAt: now, updatedAt: now }).where(eq(calendarConnections.id, c.id))
  return result
}

/** The person deleted the event: the planned block goes (never time entries or due dates), audited. */
async function deleteFromCalendar(c: Connection, blockId: string, title: string) {
  const db = getDb()
  await db.delete(calendarEventLinks).where(eq(calendarEventLinks.blockId, blockId))
  await db.delete(plannedBlocks).where(eq(plannedBlocks.id, blockId))
  await audit(db, c.userId, 'block.delete', 'planned_block', blockId, { via: 'calendar', task: title })
}

// ---- Google push notices

const notifyAddress = () => `${(process.env.APP_URL ?? '').replace(/\/$/, '')}/calendar/google/notify`
export const pushAvailable = () => /^https:\/\//.test(process.env.APP_URL ?? '') && !/^https:\/\/(localhost|127\.)/.test(process.env.APP_URL ?? '')

/** Open (or renew) the push channel for a Google connection; the old one is stopped. */
export async function renewChannel(connectionId: string) {
  const db = getDb()
  const [c] = await db.select().from(calendarConnections).where(eq(calendarConnections.id, connectionId))
  if (!c || c.provider !== 'google' || !c.calendarId || c.status === 'reauth' || !pushAvailable()) return
  const token = await googleToken(c)
  if (c.channelId && c.channelResourceId) await providers().google.stopChannel(token, { id: c.channelId, resourceId: c.channelResourceId })
  const id = crypto.randomUUID()
  const secret = randomBytes(32).toString('base64url')
  const r = await providers().google.watch(token, c.calendarId, { id, token: secret, address: notifyAddress() })
  await db.update(calendarConnections).set({ channelId: id, channelTokenHash: hashToken(secret), channelResourceId: r.resourceId, channelExpiresAt: r.expiration, updatedAt: new Date() })
    .where(eq(calendarConnections.id, c.id))
}

/** A notice from Google: only queues a pull. Unknown channel or wrong token → ignored (always 200). */
export async function handleGoogleNotice(h: { channelId?: string, token?: string, state?: string }) {
  if (!h.channelId || !h.token) return false
  const db = getDb()
  const [c] = await db.select({ id: calendarConnections.id, hash: calendarConnections.channelTokenHash }).from(calendarConnections).where(eq(calendarConnections.channelId, h.channelId))
  if (!c || !c.hash || c.hash !== hashToken(h.token)) return false
  if (h.state === 'sync') return true // the channel's first message
  await enqueue(db, c.id, 'pull_changes')
  return true
}

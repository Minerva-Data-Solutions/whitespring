// Calendar sync engine (calendari-real 03): a job queue on PostgreSQL (calendar_jobs), claimed with SKIP LOCKED so
// several replicas never run the same job, one connection at a time (advisory lock). Never blocks a user action:
// failures are retried with backoff; authentication failures stop and ask the person to reconnect.
import { and, eq, isNull, lt, or, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../../database'
import { calendarBusy, calendarConnections, calendarJobs, CALENDAR_JOB_KINDS } from '../../database/schema'
import { notify } from '../notifications'
import { getSettings } from '../settings'
import { providers } from './connections'
import { decryptSecret } from './crypto'
import { ProviderError } from './google'
import { busyFromIcs } from './ics'

type JobKind = typeof CALENDAR_JOB_KINDS[number]
type Connection = typeof calendarConnections.$inferSelect

/** Busy time is read for 2 weeks back to 8 weeks ahead. */
export const BUSY_BACK_DAYS = 14
export const BUSY_AHEAD_DAYS = 56
/** How often busy time is refreshed without any other signal (Google also gets push notices in OR-4). */
export const REFRESH_MS = { google: 15 * 60_000, caldav: 5 * 60_000 } as const
const MAX_ATTEMPTS = 8

/** Add a job unless the same one is already waiting. */
export async function enqueue(db: DbOrTx, connectionId: string, kind: JobKind, target: string | null = null, runAfter = new Date()) {
  const [pending] = await db.select({ id: calendarJobs.id }).from(calendarJobs).where(and(
    eq(calendarJobs.connectionId, connectionId), eq(calendarJobs.kind, kind), isNull(calendarJobs.doneAt),
    target === null ? isNull(calendarJobs.target) : eq(calendarJobs.target, target),
  ))
  if (pending) return pending.id
  const [j] = await db.insert(calendarJobs).values({ connectionId, kind, target, runAfter }).returning({ id: calendarJobs.id })
  return j!.id
}

// ---- provider access

const accessTokens = new Map<string, { token: string, exp: number }>()
export async function googleToken(c: Connection) {
  const hit = accessTokens.get(c.id)
  if (hit && hit.exp > Date.now() + 60_000) return hit.token
  const t = await providers().google.refresh(decryptSecret(c.secretEnc))
  accessTokens.set(c.id, { token: t.accessToken, exp: Date.now() + t.expiresIn * 1000 })
  return t.accessToken
}
export const caldavCreds = (c: Connection) => ({ serverUrl: c.serverUrl!, username: c.username!, password: decryptSecret(c.secretEnc) })

/** Busy intervals from the provider (no text kept). Whitespring's own calendar never counts. */
export async function readBusy(c: Connection, from: Date, to: Date) {
  if (c.provider === 'google') return (await providers().google.freeBusy(await googleToken(c), { from, to })).map(b => ({ ...b, tentative: false }))
  const { timezone } = await getSettings()
  const creds = caldavCreds(c)
  const urls = (c.busyCalendars ?? (c.calendars ?? []).map(k => k.url)).filter(u => u !== c.calendarId)
  const out: { start: Date, end: Date, tentative: boolean }[] = []
  for (const url of urls) {
    for (const ics of await providers().caldav.eventsIn(creds, url, { from, to })) {
      for (const b of busyFromIcs(ics, timezone)) {
        // Our own events, if one ended up in another calendar, are blocks, not busy time.
        if (b.uid?.startsWith('block-') && b.uid.endsWith('@whitespring')) continue
        if (b.end > from && b.start < to) out.push({ start: b.start, end: b.end, tentative: b.tentative })
      }
    }
  }
  return out
}

export async function refreshBusy(connectionId: string, now = new Date()) {
  const db = getDb()
  const [c] = await db.select().from(calendarConnections).where(eq(calendarConnections.id, connectionId))
  if (!c || c.status === 'reauth') return
  const from = new Date(now.getTime() - BUSY_BACK_DAYS * 86_400_000)
  const to = new Date(now.getTime() + BUSY_AHEAD_DAYS * 86_400_000)
  const busy = await readBusy(c, from, to)
  await db.transaction(async (tx) => {
    await tx.delete(calendarBusy).where(eq(calendarBusy.connectionId, c.id))
    if (busy.length) await tx.insert(calendarBusy).values(busy.map(b => ({ connectionId: c.id, startsAt: b.start, endsAt: b.end, tentative: b.tentative })))
    await tx.update(calendarConnections).set({ status: 'ok', lastErrorCode: null, lastSyncedAt: now, updatedAt: now }).where(eq(calendarConnections.id, c.id))
  })
}

/** A provider failure: credentials gone → ask to reconnect (once, notified); anything else → error state, retried. */
async function recordFailure(connectionId: string, err: unknown) {
  const db = getDb()
  const auth = err instanceof ProviderError ? err.auth : (err as { data?: { code?: string } }).data?.code === 'calendar_auth_failed'
  const code = err instanceof ProviderError ? err.code : (err as { data?: { code?: string } }).data?.code ?? 'calendar_provider_error'
  const [c] = await db.update(calendarConnections).set({ status: auth ? 'reauth' : 'error', lastErrorCode: auth ? 'calendar_auth_failed' : code.slice(0, 100), updatedAt: new Date() })
    .where(eq(calendarConnections.id, connectionId)).returning({ userId: calendarConnections.userId, provider: calendarConnections.provider })
  if (auth && c) {
    accessTokens.delete(connectionId)
    await notify(db, { userId: c.userId, kind: 'calendar_reauth', title: c.provider === 'google' ? 'Google Calendar' : 'CalDAV', resourceType: 'calendar_connection', resourceId: connectionId, path: '/settings?tab=calendar', dedupeKey: `reauth:${connectionId}` })
  }
  return auth
}

type Handler = (connectionId: string, target: string | null) => Promise<void>
/** Job kind → what runs it. Loaded on use: the publishing module depends on this one. */
async function handlerFor(kind: JobKind): Promise<Handler | undefined> {
  if (kind === 'refresh_busy') return id => refreshBusy(id)
  if (kind === 'pull_changes' || kind === 'renew_channel') {
    const pull = await import('./pull')
    return kind === 'pull_changes' ? async (id) => { await pull.pullChanges(id) } : id => pull.renewChannel(id)
  }
  const p = await import('./publish')
  const map: Partial<Record<JobKind, Handler>> = {
    publish_block: (id, t) => (t ? p.publishBlock(id, t) : Promise.resolve()),
    delete_event: (id, t) => (t ? p.deleteEvent(id, t) : Promise.resolve()),
    initial_publish: id => p.initialPublish(id),
  }
  return map[kind]
}

/** Run due jobs. Each is claimed (moved forward) under SKIP LOCKED, so concurrent workers never share one. */
export async function processCalendarJobs(limit = 20, now = new Date()) {
  const db = getDb()
  // `update … returning` gives rows in no set order: keep the due order (an `initial_publish` queued before a block's own
  // `publish_block` runs first and reuses it instead of queueing the same publication again).
  const claimed = await db.execute<{ id: string, connection_id: string, kind: JobKind, target: string | null, attempts: number, due: Date, created_at: Date }>(sql`
    with picked as (select id, run_after from ${calendarJobs} where done_at is null and run_after <= ${now} order by run_after, created_at limit ${limit} for update skip locked)
    update ${calendarJobs} j set run_after = ${new Date(now.getTime() + 10 * 60_000)}, attempts = j.attempts + 1
    from picked where j.id = picked.id
    returning j.id, j.connection_id, j.kind, j.target, j.attempts, picked.run_after as due, j.created_at`)
  const rows = claimed.rows.sort((a, b) => new Date(a.due).getTime() - new Date(b.due).getTime() || new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
  let done = 0
  for (const j of rows) {
    const run = await handlerFor(j.kind)
    try {
      if (!run) throw new Error('no_handler')
      // One job per connection at a time, across replicas.
      await db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`calendar:${j.connection_id}`}))`)
        await run(j.connection_id, j.target)
      })
      await db.update(calendarJobs).set({ doneAt: new Date(), lastErrorCode: null }).where(eq(calendarJobs.id, j.id))
      done++
    }
    catch (err) {
      const auth = await recordFailure(j.connection_id, err).catch(() => false)
      const code = err instanceof ProviderError ? err.code : (err as { data?: { code?: string } }).data?.code ?? 'error'
      const giveUp = auth || j.attempts >= MAX_ATTEMPTS
      await db.update(calendarJobs).set({
        lastErrorCode: code.slice(0, 100), ...(giveUp ? { doneAt: new Date() } : { runAfter: new Date(now.getTime() + Math.min(2 ** j.attempts, 60) * 60_000) }),
      }).where(eq(calendarJobs.id, j.id))
      console.error('[calendar] job failed', j.kind, code)
    }
  }
  return done
}

/** Queue a busy refresh for every connection that is due (and not waiting for the person to reconnect). */
export async function scheduleBusyRefreshes(now = new Date()) {
  const db = getDb()
  const due = await db.select({ id: calendarConnections.id }).from(calendarConnections).where(and(
    sql`${calendarConnections.status} <> 'reauth'`,
    or(isNull(calendarConnections.lastSyncedAt),
      and(eq(calendarConnections.provider, 'google'), lt(calendarConnections.lastSyncedAt, new Date(now.getTime() - REFRESH_MS.google))),
      and(eq(calendarConnections.provider, 'caldav'), lt(calendarConnections.lastSyncedAt, new Date(now.getTime() - REFRESH_MS.caldav)))),
  ))
  // Busy time and changes in our calendar travel together (Google also gets push notices, this is the safety net).
  for (const c of due) { await enqueue(db, c.id, 'refresh_busy'); await enqueue(db, c.id, 'pull_changes') }
  // Push channels last about a week: renew the ones expiring within a day.
  const expiring = await db.select({ id: calendarConnections.id }).from(calendarConnections).where(and(
    eq(calendarConnections.provider, 'google'), sql`${calendarConnections.status} <> 'reauth'`,
    or(isNull(calendarConnections.channelExpiresAt), lt(calendarConnections.channelExpiresAt, new Date(now.getTime() + 86_400_000))),
  ))
  const { pushAvailable } = await import('./pull')
  if (pushAvailable()) for (const c of expiring) await enqueue(db, c.id, 'renew_channel')
  return due.length
}

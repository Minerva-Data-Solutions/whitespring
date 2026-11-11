// Calendar connections (v0.8.0, calendari-real 04): each internal person connects their own Google Calendar (OAuth,
// client configured by the installation) or CalDAV account (app password). One connection per person. Credentials are
// encrypted at rest and never returned. The admin sees who is connected and the state, never credentials or events.
import { createHash, randomBytes } from 'node:crypto'
import { and, asc, eq } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../../database'
import { calendarConnections, user } from '../../database/schema'
import { requireAdmin, type Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { getSettings } from '../settings'
import { ICLOUD_URL, realCaldav, type CaldavApi } from './caldav'
import { decryptSecret, encryptionAvailable, encryptSecret } from './crypto'
import { googleConfig, ProviderError, realGoogle, type GoogleApi } from './google'
import { enqueue } from './sync'
import { retirePublished } from './publish'

export const CALENDAR_NAME = 'Whitespring'
const STATE_TTL_MS = 10 * 60_000

let google: GoogleApi = realGoogle
let caldav: CaldavApi = realCaldav
/** Tests replace the providers. */
export function setCalendarProviders(p: { google?: GoogleApi | null, caldav?: CaldavApi | null }) {
  if (p.google !== undefined) google = p.google ?? realGoogle
  if (p.caldav !== undefined) caldav = p.caldav ?? realCaldav
}
export const providers = () => ({ google, caldav })

const appUrl = () => (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, '')
export const googleRedirectUri = () => `${appUrl()}/calendar/google/callback`

export function calendarAvailability() {
  const key = encryptionAvailable()
  return { google: key && !!googleConfig(), caldav: key }
}

const requirePersonActor = (actor: Actor) => {
  if (actor.role === 'client') fail(403, 'forbidden')
  if (actor.kind !== 'person') fail(403, 'agent_not_allowed')
}

const publicColumns = {
  provider: calendarConnections.provider, serverUrl: calendarConnections.serverUrl, username: calendarConnections.username,
  calendarId: calendarConnections.calendarId, calendars: calendarConnections.calendars, busyCalendars: calendarConnections.busyCalendars,
  status: calendarConnections.status, lastErrorCode: calendarConnections.lastErrorCode, lastSyncedAt: calendarConnections.lastSyncedAt,
  createdAt: calendarConnections.createdAt,
}

/** My connection (never the secret) and which providers this installation offers. */
export async function getMyCalendar(actor: Actor) {
  if (actor.role === 'client') fail(403, 'forbidden')
  const [c] = await getDb().select(publicColumns).from(calendarConnections).where(eq(calendarConnections.userId, actor.userId))
  return {
    available: calendarAvailability(),
    connection: c ? { ...c, calendarReady: !!c.calendarId, calendars: c.calendars ?? [] } : null,
  }
}

async function requireNotConnected(userId: string, provider: 'google' | 'caldav') {
  const [c] = await getDb().select({ provider: calendarConnections.provider }).from(calendarConnections).where(eq(calendarConnections.userId, userId))
  // Reconnecting the same provider (e.g. after a revoked token) replaces it; another provider needs a disconnect first.
  if (c && c.provider !== provider) fail(409, 'calendar_already_connected')
}

function providerFail(err: unknown): never {
  if (err instanceof ProviderError) {
    if (err.code === 'invalid_calendar_server') fail(400, 'invalid_calendar_server')
    if (err.auth || err.code === 'calendar_auth_failed') fail(400, 'calendar_auth_failed')
    fail(502, err.code === 'caldav_unreachable' ? 'caldav_unreachable' : 'calendar_provider_error')
  }
  throw err
}

// ---- Google

/** Start the Google consent: an encrypted, short-lived state bound to this person carries the PKCE verifier. */
export async function startGoogle(actor: Actor) {
  requirePersonActor(actor)
  if (!calendarAvailability().google) fail(503, 'calendar_unavailable')
  await requireNotConnected(actor.userId, 'google')
  const verifier = randomBytes(32).toString('base64url')
  const state = encryptSecret(JSON.stringify({ u: actor.userId, v: verifier, exp: Date.now() + STATE_TTL_MS })).value
  const codeChallenge = createHash('sha256').update(verifier).digest('base64url')
  return { url: google.authUrl({ state, codeChallenge, redirectUri: googleRedirectUri() }) }
}

/** Google sent the person back: check the state, exchange the code, create the Whitespring calendar, store. */
export async function completeGoogle(actor: Actor, q: { code?: string, state?: string, error?: string }) {
  requirePersonActor(actor)
  if (q.error) fail(400, 'calendar_auth_failed')
  let st: { u: string, v: string, exp: number }
  try { st = JSON.parse(decryptSecret(q.state ?? '')) as typeof st }
  catch { return fail(400, 'calendar_auth_failed') }
  if (st.u !== actor.userId || st.exp < Date.now() || !q.code) fail(400, 'calendar_auth_failed')
  await requireNotConnected(actor.userId, 'google')
  try {
    const t = await google.exchangeCode({ code: q.code!, codeVerifier: st.v, redirectUri: googleRedirectUri() })
    const { timezone } = await getSettings()
    const calendarId = await google.createCalendar(t.accessToken, { name: CALENDAR_NAME, timeZone: timezone })
    await save(actor, { provider: 'google', serverUrl: null, username: null, secret: t.refreshToken, calendarId, calendars: null })
  }
  catch (err) { return providerFail(err) }
  return getMyCalendar(actor)
}

// ---- CalDAV

export async function connectCaldav(actor: Actor, input: { serverUrl?: string | null, username: string, appPassword: string }) {
  requirePersonActor(actor)
  if (!calendarAvailability().caldav) fail(503, 'calendar_unavailable')
  await requireNotConnected(actor.userId, 'caldav')
  const creds = { serverUrl: (input.serverUrl?.trim() || ICLOUD_URL).replace(/\/$/, ''), username: input.username.trim(), password: input.appPassword }
  try {
    const found = await caldav.discover(creds)
    // A calendar of our own; if the server refuses to create one, the person chooses an existing one.
    const calendarId = await caldav.makeCalendar(creds, found.homeUrl, CALENDAR_NAME).catch(() => null)
    const calendars = [...found.calendars, ...(calendarId && !found.calendars.some(c => c.url === calendarId) ? [{ url: calendarId, name: CALENDAR_NAME }] : [])]
    await save(actor, { provider: 'caldav', serverUrl: creds.serverUrl, username: creds.username, secret: creds.password, calendarId, calendars })
  }
  catch (err) { return providerFail(err) }
  return getMyCalendar(actor)
}

/** CalDAV: choose the calendar blocks go to (when we could not create ours) and which calendars count as busy. */
export async function setCalendarTargets(actor: Actor, input: { calendarId?: string, busyCalendars?: string[] | null }) {
  requirePersonActor(actor)
  const db = getDb()
  const [c] = await db.select().from(calendarConnections).where(eq(calendarConnections.userId, actor.userId))
  if (!c) fail(404, 'calendar_not_connected')
  if (c!.provider !== 'caldav') fail(400, 'validation_error', { issues: [{ path: 'provider', code: 'caldav_only' }] })
  const known = new Set((c!.calendars ?? []).map(k => k.url))
  if (input.calendarId !== undefined && !known.has(input.calendarId)) fail(400, 'validation_error', { issues: [{ path: 'calendarId', code: 'unknown_calendar' }] })
  if (input.busyCalendars?.some(u => !known.has(u))) fail(400, 'validation_error', { issues: [{ path: 'busyCalendars', code: 'unknown_calendar' }] })
  await db.update(calendarConnections).set({
    ...(input.calendarId !== undefined ? { calendarId: input.calendarId } : {}),
    ...(input.busyCalendars !== undefined ? { busyCalendars: input.busyCalendars } : {}),
    updatedAt: new Date(),
  }).where(eq(calendarConnections.id, c!.id))
  return getMyCalendar(actor)
}

async function save(actor: Actor, c: { provider: 'google' | 'caldav', serverUrl: string | null, username: string | null, secret: string, calendarId: string | null, calendars: { url: string, name: string }[] | null }) {
  const enc = encryptSecret(c.secret)
  const db = getDb()
  await db.transaction(async (tx) => {
    const values = {
      provider: c.provider, serverUrl: c.serverUrl, username: c.username, secretEnc: enc.value, secretKeyId: enc.keyId,
      calendarId: c.calendarId, calendars: c.calendars, status: 'ok' as const, lastErrorCode: null, syncCursor: null, updatedAt: new Date(),
    }
    const [row] = await tx.insert(calendarConnections).values({ userId: actor.userId, ...values })
      .onConflictDoUpdate({ target: calendarConnections.userId, set: values }).returning({ id: calendarConnections.id })
    // First read of busy time and first publication of the person's blocks, right away.
    await enqueue(tx, row!.id, 'refresh_busy')
    await enqueue(tx, row!.id, 'initial_publish')
    if (c.provider === 'google') await enqueue(tx, row!.id, 'renew_channel') // push notices, when the install is public
    await audit(tx, actor, 'calendar.connect', 'calendar_connection', actor.userId, { provider: c.provider, server: c.serverUrl ? new URL(c.serverUrl).host : null })
  })
}

// ---- disconnecting

/** Remove a connection and its credentials; best effort to revoke at Google. Blocks stay in Whitespring. */
export async function removeConnection(db: DbOrTx, userId: string, by: Actor | string | null, reason: string, opts: { revoke?: boolean } = {}) {
  const [c] = await db.select().from(calendarConnections).where(eq(calendarConnections.userId, userId))
  if (!c) return false
  // A person or admin disconnecting: take our calendar (or events) away from the provider first, best effort.
  if (opts.revoke !== false) await retirePublished(c, c.provider === 'google' || (c.calendarId ?? '').includes('/whitespring-'))
  await db.delete(calendarConnections).where(eq(calendarConnections.id, c.id))
  await audit(db, by, 'calendar.disconnect', 'calendar_connection', userId, { provider: c.provider, reason })
  if (c.provider === 'google' && opts.revoke !== false) {
    try { await google.revoke(decryptSecret(c.secretEnc)) }
    catch { /* key gone or provider down: the credentials are deleted anyway */ }
  }
  return true
}

export async function disconnectMyCalendar(actor: Actor) {
  requirePersonActor(actor)
  if (!(await removeConnection(getDb(), actor.userId, actor, 'person'))) notFound()
  return { ok: true as const }
}

// ---- admin

export async function listCalendarConnections(actor: Actor) {
  requireAdmin(actor)
  return getDb().select({
    userId: user.id, name: user.name, provider: calendarConnections.provider, status: calendarConnections.status,
    lastErrorCode: calendarConnections.lastErrorCode, lastSyncedAt: calendarConnections.lastSyncedAt, createdAt: calendarConnections.createdAt,
  }).from(calendarConnections).innerJoin(user, eq(user.id, calendarConnections.userId)).orderBy(asc(user.name))
}

export async function adminDisconnectCalendar(actor: Actor, userId: string) {
  requireAdmin(actor)
  if (!(await removeConnection(getDb(), userId, actor, 'admin'))) notFound()
  return { ok: true as const }
}

/** The person's credentials, decrypted, for the sync engine only. */
export async function connectionSecret(connectionId: string) {
  const [c] = await getDb().select({ secretEnc: calendarConnections.secretEnc }).from(calendarConnections).where(and(eq(calendarConnections.id, connectionId)))
  return c ? decryptSecret(c.secretEnc) : null
}

/** "Sync now": queue a refresh at once (the worker runs it within seconds). */
export async function syncMyCalendar(actor: Actor) {
  requirePersonActor(actor)
  const db = getDb()
  const [c] = await db.select({ id: calendarConnections.id }).from(calendarConnections).where(eq(calendarConnections.userId, actor.userId))
  if (!c) fail(404, 'calendar_not_connected')
  await enqueue(db, c!.id, 'refresh_busy')
  await enqueue(db, c!.id, 'pull_changes')
  return getMyCalendar(actor)
}

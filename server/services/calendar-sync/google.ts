// Google Calendar over plain REST (calendari-real 01): no googleapis dependency. OAuth web client configured per
// installation (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET). Scopes: a calendar the app creates and free/busy only.
export const GOOGLE_SCOPES = ['https://www.googleapis.com/auth/calendar.app.created', 'https://www.googleapis.com/auth/calendar.freebusy']
const AUTH = 'https://accounts.google.com/o/oauth2/v2/auth'
const TOKEN = 'https://oauth2.googleapis.com/token'
const REVOKE = 'https://oauth2.googleapis.com/revoke'
const API = 'https://www.googleapis.com/calendar/v3'

export const googleConfig = (env: Record<string, string | undefined> = process.env) =>
  env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } : null

/** Provider error with a stable code; `auth` = the credentials no longer work (reconnect). */
export class ProviderError extends Error {
  constructor(public code: string, public status = 0, public auth = false) { super(code) }
}

/** What Whitespring writes for a block: never hours, amounts or notes (calendari-real 02). */
export interface CalendarEventInput { id: string, summary: string, description: string, url: string, start: Date, end: Date, timeZone: string, sequence: number }

/** An event of our calendar as read back (only what sync needs; no text but the title, to restore it). */
export interface RemoteEvent {
  ref: string, blockId: string | null, deleted: boolean, start: Date | null, end: Date | null, allDay: boolean, recurring: boolean
  updated: Date | null, etag: string | null, summary: string | null
}

/** Google event ids use base32hex (0-9, a-v): a UUID's hex digits without dashes already are. */
export const googleEventId = (blockId: string) => blockId.replace(/-/g, '').toLowerCase()

export interface GoogleApi {
  authUrl(p: { state: string, codeChallenge: string, redirectUri: string }): string
  exchangeCode(p: { code: string, codeVerifier: string, redirectUri: string }): Promise<{ refreshToken: string, accessToken: string, expiresIn: number }>
  refresh(refreshToken: string): Promise<{ accessToken: string, expiresIn: number }>
  createCalendar(accessToken: string, p: { name: string, timeZone: string }): Promise<string>
  calendarExists(accessToken: string, calendarId: string): Promise<boolean>
  revoke(token: string): Promise<void>
  /** Create or replace our event (id derived from the block); returns its etag and update time. */
  putEvent(accessToken: string, calendarId: string, e: CalendarEventInput): Promise<{ etag: string | null, updated: Date | null }>
  /** Delete our event; gone already is fine. */
  deleteEvent(accessToken: string, calendarId: string, eventId: string): Promise<void>
  /** Delete the calendar the app created (on disconnect). */
  deleteCalendar(accessToken: string, calendarId: string): Promise<void>
  /** Changes in our calendar since `syncToken` (all events when null). 410 → ProviderError `google_sync_expired`. */
  listChanges(accessToken: string, calendarId: string, syncToken: string | null): Promise<{ events: RemoteEvent[], nextSyncToken: string | null }>
  /** Push notices for our calendar (needs a public HTTPS address). */
  watch(accessToken: string, calendarId: string, p: { id: string, token: string, address: string }): Promise<{ resourceId: string, expiration: Date }>
  stopChannel(accessToken: string, p: { id: string, resourceId: string }): Promise<void>
  /** Busy intervals of the person's primary calendar (no text: free/busy only). */
  freeBusy(accessToken: string, p: { from: Date, to: Date }): Promise<{ start: Date, end: Date }[]>
}

async function json<T>(res: Response): Promise<T> {
  const body = await res.text()
  if (res.ok) return (body ? JSON.parse(body) : {}) as T
  const err = (() => { try { return JSON.parse(body) as { error?: string | { status?: string } } } catch { return {} } })()
  const code = typeof err.error === 'string' ? err.error : err.error?.status ?? 'error'
  throw new ProviderError(`google_${code}`.toLowerCase(), res.status, res.status === 401 || code === 'invalid_grant')
}

const form = (data: Record<string, string>) => ({ method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(data).toString(), signal: AbortSignal.timeout(15_000) })

export const realGoogle: GoogleApi = {
  authUrl({ state, codeChallenge, redirectUri }) {
    const c = googleConfig()!
    const q = new URLSearchParams({
      client_id: c.clientId, redirect_uri: redirectUri, response_type: 'code', scope: GOOGLE_SCOPES.join(' '),
      access_type: 'offline', prompt: 'consent', include_granted_scopes: 'false', state, code_challenge: codeChallenge, code_challenge_method: 'S256',
    })
    return `${AUTH}?${q}`
  },
  async exchangeCode({ code, codeVerifier, redirectUri }) {
    const c = googleConfig()!
    const r = await json<{ access_token: string, refresh_token?: string, expires_in: number }>(await fetch(TOKEN, form({
      grant_type: 'authorization_code', code, code_verifier: codeVerifier, redirect_uri: redirectUri, client_id: c.clientId, client_secret: c.clientSecret,
    })))
    if (!r.refresh_token) throw new ProviderError('google_no_refresh_token', 400, true)
    return { refreshToken: r.refresh_token, accessToken: r.access_token, expiresIn: r.expires_in }
  },
  async refresh(refreshToken) {
    const c = googleConfig()!
    const r = await json<{ access_token: string, expires_in: number }>(await fetch(TOKEN, form({ grant_type: 'refresh_token', refresh_token: refreshToken, client_id: c.clientId, client_secret: c.clientSecret })))
    return { accessToken: r.access_token, expiresIn: r.expires_in }
  },
  async createCalendar(accessToken, { name, timeZone }) {
    const r = await json<{ id: string }>(await fetch(`${API}/calendars`, {
      method: 'POST', headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' }, body: JSON.stringify({ summary: name, timeZone }), signal: AbortSignal.timeout(15_000),
    }))
    return r.id
  },
  async calendarExists(accessToken, calendarId) {
    const res = await fetch(`${API}/calendars/${encodeURIComponent(calendarId)}`, { headers: { authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(15_000) })
    if (res.status === 404 || res.status === 410) return false
    await json(res)
    return true
  },
  async freeBusy(accessToken, { from, to }) {
    const r = await json<{ calendars?: Record<string, { busy?: { start: string, end: string }[], errors?: { reason: string }[] }> }>(await fetch(`${API}/freeBusy`, {
      method: 'POST', headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ timeMin: from.toISOString(), timeMax: to.toISOString(), items: [{ id: 'primary' }] }), signal: AbortSignal.timeout(15_000),
    }))
    const primary = r.calendars?.primary
    if (primary?.errors?.length) throw new ProviderError(`google_${primary.errors[0]!.reason}`.toLowerCase(), 400)
    return (primary?.busy ?? []).map(b => ({ start: new Date(b.start), end: new Date(b.end) }))
  },
  async putEvent(accessToken, calendarId, e) {
    const body = JSON.stringify({
      id: googleEventId(e.id), summary: e.summary, description: e.description, source: { title: 'Whitespring', url: e.url },
      start: { dateTime: e.start.toISOString(), timeZone: e.timeZone }, end: { dateTime: e.end.toISOString(), timeZone: e.timeZone },
      transparency: 'opaque', reminders: { useDefault: false }, sequence: e.sequence,
      extendedProperties: { private: { whitespringBlock: e.id } },
    })
    const headers = { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' }
    const base = `${API}/calendars/${encodeURIComponent(calendarId)}/events`
    // Update first (most writes are moves); a missing event is created with our id.
    let res = await fetch(`${base}/${googleEventId(e.id)}`, { method: 'PUT', headers, body, signal: AbortSignal.timeout(15_000) })
    if (res.status === 404 || res.status === 410) res = await fetch(base, { method: 'POST', headers, body, signal: AbortSignal.timeout(15_000) })
    const r = await json<{ etag?: string, updated?: string }>(res)
    return { etag: r.etag ?? null, updated: r.updated ? new Date(r.updated) : null }
  },
  async deleteEvent(accessToken, calendarId, eventId) {
    const res = await fetch(`${API}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`, { method: 'DELETE', headers: { authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(15_000) })
    if (res.status === 404 || res.status === 410) return
    await json(res)
  },
  async deleteCalendar(accessToken, calendarId) {
    const res = await fetch(`${API}/calendars/${encodeURIComponent(calendarId)}`, { method: 'DELETE', headers: { authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(15_000) })
    if (res.status === 404 || res.status === 410) return
    await json(res)
  },
  async listChanges(accessToken, calendarId, syncToken) {
    const events: RemoteEvent[] = []
    let pageToken: string | undefined
    let next: string | null = null
    do {
      const q = new URLSearchParams({ maxResults: '250', ...(syncToken ? { syncToken } : { showDeleted: 'false' }), ...(pageToken ? { pageToken } : {}) })
      const res = await fetch(`${API}/calendars/${encodeURIComponent(calendarId)}/events?${q}`, { headers: { authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(20_000) })
      if (res.status === 410) throw new ProviderError('google_sync_expired', 410)
      type G = { id: string, status?: string, etag?: string, updated?: string, summary?: string, recurrence?: string[], recurringEventId?: string, start?: { dateTime?: string, date?: string }, end?: { dateTime?: string, date?: string }, extendedProperties?: { private?: Record<string, string> } }
      const r = await json<{ items?: G[], nextPageToken?: string, nextSyncToken?: string }>(res)
      for (const e of r.items ?? []) {
        events.push({
          ref: e.id, blockId: e.extendedProperties?.private?.whitespringBlock ?? null, deleted: e.status === 'cancelled',
          start: e.start?.dateTime ? new Date(e.start.dateTime) : null, end: e.end?.dateTime ? new Date(e.end.dateTime) : null,
          allDay: !!e.start?.date, recurring: !!e.recurrence?.length || !!e.recurringEventId,
          updated: e.updated ? new Date(e.updated) : null, etag: e.etag ?? null, summary: e.summary ?? null,
        })
      }
      pageToken = r.nextPageToken
      next = r.nextSyncToken ?? next
    } while (pageToken)
    return { events, nextSyncToken: next }
  },
  async watch(accessToken, calendarId, { id, token, address }) {
    const r = await json<{ resourceId: string, expiration: string }>(await fetch(`${API}/calendars/${encodeURIComponent(calendarId)}/events/watch`, {
      method: 'POST', headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ id, type: 'web_hook', address, token }), signal: AbortSignal.timeout(15_000),
    }))
    return { resourceId: r.resourceId, expiration: new Date(Number(r.expiration)) }
  },
  async stopChannel(accessToken, { id, resourceId }) {
    await fetch(`${API}/channels/stop`, { method: 'POST', headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' }, body: JSON.stringify({ id, resourceId }), signal: AbortSignal.timeout(15_000) }).catch(() => undefined)
  },
  async revoke(token) {
    await fetch(REVOKE, form({ token })).catch(() => undefined)
  },
}

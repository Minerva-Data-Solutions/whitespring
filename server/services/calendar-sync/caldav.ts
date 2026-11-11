// CalDAV (iCloud and others) through tsdav (MIT), with our guarded fetch: HTTPS only, never inside the private network,
// redirects checked hop by hop (services/net.ts). App passwords only.
import { createAccount, fetchCalendarObjects, fetchCalendars, getBasicAuthHeaders, makeCalendar } from 'tsdav'
import { safeFetch, UnsafeUrlError } from '../net'
import { ProviderError, type CalendarEventInput } from './google'
import { toIcsEvent } from './ics'

export const ICLOUD_URL = 'https://caldav.icloud.com'

export interface CaldavCreds { serverUrl: string, username: string, password: string }
export interface CaldavApi {
  discover(c: CaldavCreds): Promise<{ homeUrl: string, calendars: { url: string, name: string }[] }>
  makeCalendar(c: CaldavCreds, homeUrl: string, name: string): Promise<string>
  /** Write our event at `<calendar>/block-<uuid>.ics`; returns the object URL and its etag. */
  putEvent(c: CaldavCreds, calendarUrl: string, e: CalendarEventInput): Promise<{ url: string, etag: string | null }>
  deleteEvent(c: CaldavCreds, objectUrl: string): Promise<void>
  /** Delete a whole collection (the calendar we created), on disconnect. */
  deleteCollection(c: CaldavCreds, url: string): Promise<void>
  /** Every object of our calendar (url, etag, data): small, so a full listing is the change feed. */
  listObjects(c: CaldavCreds, calendarUrl: string): Promise<{ url: string, etag: string | null, data: string }[]>
  /** Raw iCalendar data of the events in [from, to) of one calendar (recurrences expanded when the server can). */
  eventsIn(c: CaldavCreds, calendarUrl: string, p: { from: Date, to: Date }): Promise<string[]>
}

const auth = (c: CaldavCreds) => getBasicAuthHeaders({ username: c.username, password: c.password }) as Record<string, string>
const guarded = ((input: string | URL | Request, init?: RequestInit) => safeFetch(input, init)) as typeof fetch

function asProviderError(err: unknown): never {
  if (err instanceof ProviderError) throw err
  if (err instanceof UnsafeUrlError) throw new ProviderError('invalid_calendar_server', 400)
  const msg = String((err as Error)?.message ?? '')
  if (/401|unauthori[sz]ed|invalid credentials/i.test(msg)) throw new ProviderError('calendar_auth_failed', 401, true)
  throw new ProviderError('caldav_unreachable', 502)
}

export const realCaldav: CaldavApi = {
  async discover(c) {
    try {
      const headers = getBasicAuthHeaders({ username: c.username, password: c.password })
      const account = await createAccount({ account: { serverUrl: c.serverUrl, accountType: 'caldav', credentials: { username: c.username, password: c.password } }, headers, fetch: guarded })
      if (!account.homeUrl) throw new ProviderError('caldav_unreachable', 502)
      const calendars = await fetchCalendars({ account, headers, fetch: guarded })
      return {
        homeUrl: account.homeUrl,
        calendars: calendars.filter(k => !k.components || k.components.includes('VEVENT'))
          .map(k => ({ url: k.url, name: typeof k.displayName === 'string' ? k.displayName : new URL(k.url).pathname.split('/').filter(Boolean).pop() ?? k.url })),
      }
    }
    catch (err) { return asProviderError(err) }
  },
  async putEvent(c, calendarUrl, e) {
    const url = new URL(`block-${e.id}.ics`, calendarUrl.endsWith('/') ? calendarUrl : `${calendarUrl}/`).toString()
    const res = await safeFetch(url, { method: 'PUT', headers: { ...auth(c), 'content-type': 'text/calendar; charset=utf-8' }, body: toIcsEvent(e) })
    if (res.status === 401) throw new ProviderError('calendar_auth_failed', 401, true)
    if (!res.ok) throw new ProviderError(`caldav_put_${res.status}`, res.status)
    return { url, etag: res.headers.get('etag') }
  },
  async deleteEvent(c, objectUrl) {
    const res = await safeFetch(objectUrl, { method: 'DELETE', headers: auth(c) })
    if (res.status === 401) throw new ProviderError('calendar_auth_failed', 401, true)
    if (!res.ok && res.status !== 404 && res.status !== 410) throw new ProviderError(`caldav_delete_${res.status}`, res.status)
  },
  async deleteCollection(c, url) {
    const res = await safeFetch(url, { method: 'DELETE', headers: auth(c) })
    if (!res.ok && res.status !== 404) throw new ProviderError(`caldav_delete_${res.status}`, res.status)
  },
  async listObjects(c, calendarUrl) {
    try {
      const objects = await fetchCalendarObjects({ calendar: { url: calendarUrl }, headers: auth(c), fetch: guarded })
      return objects.map(o => ({ url: new URL(o.url, calendarUrl).toString(), etag: o.etag ?? null, data: typeof o.data === 'string' ? o.data : '' }))
    }
    catch (err) { return asProviderError(err) }
  },
  async eventsIn(c, calendarUrl, { from, to }) {
    try {
      const objects = await fetchCalendarObjects({
        calendar: { url: calendarUrl }, timeRange: { start: from.toISOString(), end: to.toISOString() }, expand: true,
        headers: getBasicAuthHeaders({ username: c.username, password: c.password }), fetch: guarded,
      })
      return objects.map(o => (typeof o.data === 'string' ? o.data : '')).filter(Boolean)
    }
    catch (err) { return asProviderError(err) }
  },
  async makeCalendar(c, homeUrl, name) {
    try {
      const url = new URL(`whitespring-${crypto.randomUUID().slice(0, 8)}/`, homeUrl).toString()
      const res = await makeCalendar({
        url, headers: getBasicAuthHeaders({ username: c.username, password: c.password }), fetch: guarded,
        props: { 'd:displayname': name, 'c:supported-calendar-component-set': { 'c:comp': { _attributes: { name: 'VEVENT' } } } },
      })
      if (res.some(r => r.status && r.status >= 400)) throw new ProviderError('caldav_mkcalendar_failed', 400)
      return url
    }
    catch (err) { return asProviderError(err) }
  },
}

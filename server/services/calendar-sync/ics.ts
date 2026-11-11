// Minimal iCalendar reader (calendari-real 01): only what busy time needs from VEVENTs — start, end, status and
// transparency. Never keeps summaries, descriptions, locations or attendees. Times with TZID are converted with the
// shared zone helpers; floating times use the installation zone; all-day events are civil dates.
import { addDays, fromZoned } from '../../../shared/utils/tz'
import type { CalendarEventInput } from './google'

export interface BusyInterval { start: Date, end: Date, tentative: boolean, uid: string | null }

/** RFC 5545 §3.1: a line starting with a space or tab continues the previous one. */
const unfold = (ics: string) => ics.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)

function parseLine(line: string) {
  const colon = line.indexOf(':')
  if (colon < 0) return null
  const [name, ...params] = line.slice(0, colon).split(';')
  const p: Record<string, string> = {}
  for (const kv of params) { const i = kv.indexOf('='); if (i > 0) p[kv.slice(0, i).toUpperCase()] = kv.slice(i + 1).replace(/^"|"$/g, '') }
  return { name: name!.toUpperCase(), params: p, value: line.slice(colon + 1) }
}

const validZone = (tz: string) => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true } catch { return false } }

/** A DTSTART/DTEND value → instant (and whether it was a civil date). */
export function parseIcsTime(value: string, params: Record<string, string>, defaultTz: string): { at: Date, date: string | null } | null {
  const d = /^(\d{4})(\d{2})(\d{2})$/.exec(value)
  if (d || params.VALUE === 'DATE') {
    const m = d ?? /^(\d{4})(\d{2})(\d{2})/.exec(value)
    if (!m) return null
    const date = `${m[1]}-${m[2]}-${m[3]}`
    return { at: fromZoned(date, 0, defaultTz), date }
  }
  const t = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/.exec(value)
  if (!t) return null
  const [, y, mo, da, h, mi, s, z] = t
  if (z) return { at: new Date(Date.UTC(+y!, +mo! - 1, +da!, +h!, +mi!, +s!)), date: null }
  const tz = params.TZID && validZone(params.TZID) ? params.TZID : defaultTz
  return { at: new Date(fromZoned(`${y}-${mo}-${da}`, +h! * 60 + +mi!, tz).getTime() + +s! * 1000), date: null }
}

/** ISO 8601 duration as used by iCalendar (P1D, PT1H30M, P1W) → milliseconds. */
export function parseDuration(v: string) {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(v)
  if (!m) return null
  const ms = (((+(m[2] ?? 0) * 7 + +(m[3] ?? 0)) * 24 + +(m[4] ?? 0)) * 60 + +(m[5] ?? 0)) * 60_000 + +(m[6] ?? 0) * 1000
  return m[1] === '-' ? -ms : ms
}

/**
 * Busy intervals of every VEVENT in `ics`. Skipped: cancelled, transparent (free), and all-day events unless they are
 * explicitly marked busy (TRANSP:OPAQUE). Tentative events count as busy, flagged tentative.
 */
export function busyFromIcs(ics: string, defaultTz: string): BusyInterval[] {
  const out: BusyInterval[] = []
  let ev: Record<string, { params: Record<string, string>, value: string }> | null = null
  for (const raw of unfold(ics)) {
    const line = parseLine(raw)
    if (!line) continue
    if (line.name === 'BEGIN' && line.value.toUpperCase() === 'VEVENT') { ev = {}; continue }
    if (line.name === 'END' && line.value.toUpperCase() === 'VEVENT' && ev) {
      const status = ev.STATUS?.value.toUpperCase()
      const transp = ev.TRANSP?.value.toUpperCase()
      const start = ev.DTSTART ? parseIcsTime(ev.DTSTART.value, ev.DTSTART.params, defaultTz) : null
      ev = (() => {
        if (!start || status === 'CANCELLED' || transp === 'TRANSPARENT') return null
        if (start.date && transp !== 'OPAQUE') return null
        let end: Date | null = null
        if (ev!.DTEND) end = parseIcsTime(ev!.DTEND.value, ev!.DTEND.params, defaultTz)?.at ?? null
        else if (ev!.DURATION) { const d = parseDuration(ev!.DURATION.value); end = d === null ? null : new Date(start.at.getTime() + d) }
        else if (start.date) end = fromZoned(addDays(start.date, 1), 0, defaultTz)
        if (end && end > start.at) out.push({ start: start.at, end, tentative: status === 'TENTATIVE', uid: ev!.UID?.value ?? null })
        return null
      })()
      continue
    }
    // Only the first value of each property; nested components (VALARM) do not override the event's own.
    if (ev && !(line.name in ev) && ['DTSTART', 'DTEND', 'DURATION', 'STATUS', 'TRANSP', 'UID'].includes(line.name)) ev[line.name] = line
  }
  return out
}

// ---- writing our own events

const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
const icsUtc = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
/** Fold at 75 octets (RFC 5545 §3.1). */
function fold(line: string) {
  const bytes = Buffer.from(line, 'utf8')
  if (bytes.length <= 75) return line
  const parts: string[] = []
  let start = 0
  while (start < bytes.length) {
    let end = Math.min(start + (start === 0 ? 75 : 74), bytes.length)
    while (end < bytes.length && (bytes[end]! & 0xC0) === 0x80) end-- // never split a UTF-8 character
    parts.push(bytes.subarray(start, end).toString('utf8'))
    start = end
  }
  return parts.join('\r\n ')
}

/** One VEVENT for a block, in UTC (no VTIMEZONE needed). UID `block-<uuid>@whitespring`. */
export function toIcsEvent(e: CalendarEventInput, now = new Date()) {
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Whitespring//Calendar//CA', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:block-${e.id}@whitespring`, `DTSTAMP:${icsUtc(now)}`, `DTSTART:${icsUtc(e.start)}`, `DTEND:${icsUtc(e.end)}`,
    `SEQUENCE:${e.sequence}`, `SUMMARY:${icsText(e.summary)}`, `DESCRIPTION:${icsText(e.description)}`, `URL:${e.url}`,
    'TRANSP:OPAQUE', `X-WHITESPRING-BLOCK:${e.id}`, 'END:VEVENT', 'END:VCALENDAR',
  ].map(fold).join('\r\n') + '\r\n'
}

/** Our own event read back from CalDAV: times, recurrence, last change and title (to restore it). */
export function readOwnEvent(ics: string, defaultTz: string) {
  const lines = unfold(ics).map(parseLine).filter(Boolean) as { name: string, params: Record<string, string>, value: string }[]
  const i = lines.findIndex(l => l.name === 'BEGIN' && l.value.toUpperCase() === 'VEVENT')
  if (i < 0) return null
  const ev: Record<string, { name: string, params: Record<string, string>, value: string }> = {}
  for (const l of lines.slice(i + 1)) {
    if (l.name === 'END' && l.value.toUpperCase() === 'VEVENT') break
    if (l.name === 'BEGIN') break // nested component (alarm): stop before it
    if (!(l.name in ev)) ev[l.name] = l
  }
  const start = ev.DTSTART ? parseIcsTime(ev.DTSTART.value, ev.DTSTART.params, defaultTz) : null
  let end = ev.DTEND ? parseIcsTime(ev.DTEND.value, ev.DTEND.params, defaultTz) : null
  if (!end && start && ev.DURATION) { const d = parseDuration(ev.DURATION.value); end = d === null ? null : { at: new Date(start.at.getTime() + d), date: null } }
  const modified = ev['LAST-MODIFIED'] ?? ev.DTSTAMP
  return {
    uid: ev.UID?.value ?? null, start: start?.at ?? null, end: end?.at ?? null, allDay: !!start?.date,
    recurring: 'RRULE' in ev || 'RDATE' in ev || 'RECURRENCE-ID' in ev,
    updated: modified ? parseIcsTime(modified.value, modified.params, 'UTC')?.at ?? null : null,
    summary: ev.SUMMARY ? ev.SUMMARY.value.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1') : null,
  }
}

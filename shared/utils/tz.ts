// Wall-clock ↔ instant conversion in an IANA zone with Intl only (DST-correct). Shared by the UI and the server.

const fmtCache = new Map<string, Intl.DateTimeFormat>()
function parts(d: Date, tz: string) {
  let f = fmtCache.get(tz)
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    fmtCache.set(tz, f)
  }
  const p = Object.fromEntries(f.formatToParts(d).map(x => [x.type, x.value]))
  return { y: +p.year!, m: +p.month!, d: +p.day!, h: +p.hour!, mi: +p.minute!, s: +p.second! }
}

/** Offset (ms) of `tz` at instant `d`. */
function offset(d: Date, tz: string) {
  const p = parts(d, tz)
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(d.getTime() / 1000) * 1000
}

/** Local date (YYYY-MM-DD) and minutes since local midnight of an instant. */
export function toZoned(d: Date | string, tz: string) {
  const p = parts(new Date(d), tz)
  return { date: `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`, minutes: p.h * 60 + p.mi }
}

/** Instant for local date + minutes in `tz`. */
export function fromZoned(date: string, minutes: number, tz: string) {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  const guess = Date.UTC(y, m - 1, d, 0, minutes)
  const first = guess - offset(new Date(guess), tz)
  return new Date(guess - offset(new Date(first), tz))
}

/**
 * Every instant whose wall-clock time in `tz` is `date` + `minutes`: none in a DST gap (spring forward),
 * two in a DST overlap (fall back, earlier first), one otherwise.
 */
export function zonedCandidates(date: string, minutes: number, tz: string): Date[] {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  const wall = Date.UTC(y, m - 1, d, 0, minutes)
  const offsets = new Set([offset(new Date(wall - 86_400_000), tz), offset(new Date(wall + 86_400_000), tz), offset(new Date(wall), tz)])
  const hits = [...offsets].map(o => wall - o).filter((t) => {
    const z = toZoned(new Date(t), tz)
    return z.date === date && z.minutes === minutes
  })
  return [...new Set(hits)].sort((a, b) => a - b).map(t => new Date(t))
}

export function addDays(date: string, n: number) {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

/** Monday of the week containing `date`. */
/** A civil month: `YYYY-MM`. */
export const isMonth = (s: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(s)

/** A civil month (`YYYY-MM`) moved by `n` months. */
export function addMonths(month: string, n: number) {
  const [y, m] = month.split('-').map(Number) as [number, number]
  const d = new Date(Date.UTC(y, m - 1 + n, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

export function mondayOf(date: string) {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  const dow = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7
  return addDays(date, -dow)
}

export const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
export const parseHhmm = (s: string) => {
  const [h, m] = s.split(':').map(Number)
  return (h ?? 0) * 60 + (m ?? 0)
}

/** "3 h 05 min" style duration from seconds. */
export function formatDuration(seconds: number | null | undefined) {
  if (seconds == null) return '—'
  const neg = seconds < 0
  const s = Math.abs(Math.round(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return `${neg ? '−' : ''}${h} h ${String(m).padStart(2, '0')} min`
}

export function formatClock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds))
  return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

/** Seconds per local day inside [fromDate, toDate), splitting sessions at local midnight. Open sessions are excluded. */
export function secondsByLocalDay(entries: { startedAt: string | Date, endedAt: string | Date | null }[], fromDate: string, toDate: string, tz: string) {
  const out = new Map<string, number>()
  for (const e of entries) {
    if (!e.endedAt) continue
    let cursor = new Date(e.startedAt).getTime()
    const end = new Date(e.endedAt).getTime()
    while (cursor < end) {
      const day = toZoned(new Date(cursor), tz).date
      const next = Math.min(end, fromZoned(addDays(day, 1), 0, tz).getTime())
      if (day >= fromDate && day < toDate) out.set(day, (out.get(day) ?? 0) + (next - cursor) / 1000)
      cursor = next
    }
  }
  return out
}

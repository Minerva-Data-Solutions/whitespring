// A due date typed in Catalan in the keyboard pickers (keyboard-first OR-3): «avui», «demà», a weekday («divendres»,
// «dv»: the next one, never today), `d/m` (the next time that day comes, this year or the next), `d/m/aaaa`, an ISO
// date, or «cap» to clear it. Relative to `today`, the civil date in the installation's time zone (the caller works it
// out): this never reads a clock. Returns the civil date to send (`YYYY-MM-DD`), `null` to clear it, or 'invalid'.
// Accents, case, a final dot and spaces around do not matter («Dema», «dv.»).

export type DueInput = string | null | 'invalid'

const WEEKDAYS: Record<string, number> = {
  // 0 = Monday … 6 = Sunday (ISO order; Catalan weeks start on Monday)
  dilluns: 0, dimarts: 1, dimecres: 2, dijous: 3, divendres: 4, dissabte: 5, diumenge: 6,
  dl: 0, dt: 1, dc: 2, dj: 3, dv: 4, ds: 5, dg: 6,
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('ca').trim().replace(/\.$/, '').trim()
const civil = (d: Date) => d.toISOString().slice(0, 10)
const parse = (date: string) => new Date(`${date}T00:00:00Z`)
const plus = (date: string, n: number) => { const d = parse(date); d.setUTCDate(d.getUTCDate() + n); return civil(d) }
/** 0 = Monday … 6 = Sunday. */
const weekday = (date: string) => (parse(date).getUTCDay() + 6) % 7

/** A real calendar day (no 31/2), as `YYYY-MM-DD`; null when it does not exist. */
function makeDate(y: number, m: number, d: number) {
  if (y < 1900 || y > 9999 || m < 1 || m > 12 || d < 1 || d > 31) return null
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? civil(dt) : null
}

/** What `text` means as a due date, `today` being `YYYY-MM-DD`. Empty text is 'invalid' (nothing to apply). */
export function parseDueInput(text: string, today: string): DueInput {
  const s = fold(text)
  if (!s) return 'invalid'
  if (s === 'cap') return null
  if (s === 'avui') return today
  if (s === 'dema') return plus(today, 1)
  if (s in WEEKDAYS) {
    const ahead = (WEEKDAYS[s]! - weekday(today) + 7) % 7
    return plus(today, ahead || 7)
  }
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s)
  if (iso) return makeDate(+iso[1]!, +iso[2]!, +iso[3]!) ?? 'invalid'
  const dmy = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}))?$/.exec(s)
  if (!dmy) return 'invalid'
  const d = +dmy[1]!
  const m = +dmy[2]!
  if (dmy[3]) return makeDate(+dmy[3], m, d) ?? 'invalid'
  // No year: the next time that day comes (today included). 29/2 waits for the next leap year.
  const year = +today.slice(0, 4)
  for (let y = year; y <= year + 8; y++) {
    const date = makeDate(y, m, d)
    if (date && date >= today) return date
  }
  return 'invalid'
}

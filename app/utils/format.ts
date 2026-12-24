// Presentation only: how dates and amounts read on screen. Values and rules come from the API.

const utc = (date: string) => new Date(`${date}T00:00:00Z`)
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Civil date (`YYYY-MM-DD`) as "dv., 20 nov." — with the year only when it is not `today`'s. */
export function formatDay(date: string, locale: string, today?: string, weekday = true) {
  const sameYear = !today || today.slice(0, 4) === date.slice(0, 4)
  return new Intl.DateTimeFormat(locale, { ...(weekday ? { weekday: 'short' } : {}), day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }), timeZone: 'UTC' }).format(utc(date))
}

/** Civil month (`YYYY-MM`) as "octubre del 2026" (inside a sentence) or "Octubre del 2026" (a heading). */
export const formatMonth = (month: string, locale: string, heading = false) => {
  const s = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(utc(`${month}-01`))
  return heading ? cap(s) : s
}

/** Two civil dates as "1 de gener – 31 de desembre del 2026", each with its year when they differ
 *  ("1 de novembre del 2025 – 31 de gener del 2026"): the period a list opened from a link shows (UI review round 6). */
export function formatLongDayRange(from: string, to: string, locale: string) {
  const f = (d: string, year: boolean) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' }).format(utc(d))
  if (from === to) return f(to, true)
  return `${f(from, from.slice(0, 4) !== to.slice(0, 4))} – ${f(to, true)}`
}

/** Civil date as "Dilluns, 16 de novembre". */
export const formatLongDay = (date: string, locale: string) => cap(new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(utc(date)))

/** Two civil dates as "16–22 de nov. de 2026". */
export const formatDayRange = (from: string, to: string, locale: string) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).formatRange(utc(from), utc(to))

/** Instant as "16 nov., 09:27" in the installation's time zone — with the year when it is not the current one. */
export function formatInstant(iso: string | Date, locale: string, timeZone: string, seconds = false) {
  const at = new Date(iso)
  const year = (d: Date) => new Intl.DateTimeFormat('en', { year: 'numeric', timeZone }).format(d)
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', ...(year(at) === year(new Date()) ? {} : { year: 'numeric' }), hour: '2-digit', minute: '2-digit', ...(seconds ? { second: '2-digit' } : {}), timeZone }).format(at)
}

/** A due date the way people say it — «Avui», «Demà», «Ahir», «dv., 20 nov.» — as `DueDate` shows it (and the name of
 *  a control that shows it must start with it). */
export function dueWords(date: string, today: string, locale: string, t: (key: string) => string) {
  const d = daysUntil(date, today)
  return d === 0 ? t('due.today') : d === 1 ? t('due.tomorrow') : d === -1 ? t('due.yesterday') : formatDay(date, locale, today)
}
/** Whole days from `today` to `date` (negative = past). Both civil dates. */
export const daysUntil = (date: string, today: string) => Math.round((utc(date).getTime() - utc(today).getTime()) / 86_400_000)

/**
 * API amount (decimal string) in the reader's notation: "4800.00" + EUR → "4.800,00 €". The string goes to Intl as is,
 * so no float is involved; anything Intl cannot format falls back to the raw "amount currency".
 */
export function formatMoney(amount: string | null | undefined, currency: string, locale: string) {
  if (amount == null || amount === '') return '—'
  try { return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount as Intl.StringNumericLiteral) }
  catch { return `${amount} ${currency}` }
}

/** Task statuses in workflow order (labels: `tasks.status.*`). */
export const TASK_STATUSES = ['pending', 'ready', 'in_progress', 'blocked', 'in_review', 'done', 'cancelled'] as const
/** Task priorities, lowest first (labels: `tasks.priorities.*`). */
export const TASK_PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const

/** Pattern for an amount typed by a person: digits and up to two decimals after a comma or a point. */
export const AMOUNT_PATTERN = String.raw`\d+([.,]\d{1,2})?`
/** A whole amount typed by a person, as the API takes it: up to 12 digits and two decimals after a comma or a point. */
export const AMOUNT_RE = /^\d{1,12}([.,]\d{1,2})?$/

/** API percentage (decimal string, e.g. "4.500") → "4,5 %". Presentation only. */
export function formatPercent(value: string, locale: string) {
  try { return new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(value as Intl.StringNumericLiteral) + ' %' }
  catch { return `${value} %` }
}

/** What was typed («4800,50») as the API's decimal string («4800.50»). Text only: no number is ever built. */
export const toApiAmount = (typed: string) => typed.trim().replace(',', '.')

/**
 * An amount typed by a person, strictly (visual-redesign 03): «48,50» and «48.50» are 48.50; a point followed by exactly
 * three digits («2.400») could be a thousands separator, so it is refused (null), as is anything else that is not
 * digits with up to two decimals. Text only.
 */
export function parseAmount(typed: string): string | null {
  const s = typed.trim()
  if (/^\d+\.\d{3}$/.test(s)) return null
  return AMOUNT_RE.test(s) ? s.replace(',', '.') : null
}

/** Minutes → "1 h 50 min", "45 min", "2 h". */
export function formatMinutes(total: number) {
  const h = Math.floor(total / 60)
  const m = total % 60
  return h && m ? `${h} h ${m} min` : h ? `${h} h` : `${m} min`
}
/** A task's hours: logged against the estimate («3 h / 5 h»), or just the logged ones without an estimate; null with neither. */
export const taskHours = (x: { estimateMinutes?: number | null, loggedMinutes?: number }) =>
  (x.estimateMinutes != null ? `${formatMinutes(x.loggedMinutes ?? 0)} / ${formatMinutes(x.estimateMinutes)}` : x.loggedMinutes ? formatMinutes(x.loggedMinutes) : null)

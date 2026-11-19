// Durations typed by people (task-hours-by-day 06): «2h», «2:30», «1.5», «1,5», «90m», «1h 30m», «45». Shared by the
// form and the tests; the server receives whole minutes.

/** Whole minutes for a typed duration, or null when it is not one. A bare number is hours («2» = 2 h, «1.5» = 1 h 30). */
export function parseDuration(input: string): number | null {
  const s = input.trim().toLowerCase().replace(',', '.').replace(/\s+/g, ' ')
  if (!s) return null
  let m: RegExpMatchArray | null
  if ((m = s.match(/^(\d{1,2}):([0-5]\d)$/))) return +m[1]! * 60 + +m[2]!
  if ((m = s.match(/^(\d+(?:\.\d+)?)$/))) return Math.round(+m[1]! * 60)
  if ((m = s.match(/^(?:(\d+(?:\.\d+)?) ?h)? ?(?:(\d+) ?(?:m|min))?$/)) && (m[1] || m[2])) return Math.round(+(m[1] ?? 0) * 60) + +(m[2] ?? 0)
  return null
}

/**
 * A total split evenly over `n` rows in steps of `step` minutes; what rounding leaves goes to the first row, so the
 * parts always add up to the total exactly.
 */
export function spreadMinutes(total: number, n: number, step = 15): number[] {
  if (n <= 0 || total <= 0) return []
  const each = Math.floor(total / n / step) * step
  const parts = Array.from({ length: n }, () => each)
  parts[0]! += total - each * n
  return parts
}

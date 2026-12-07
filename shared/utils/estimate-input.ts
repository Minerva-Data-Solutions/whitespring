// An estimate typed in the keyboard picker (keyboard-first OR-3): hours by default («2», «1,5», «1.5»), «1:30», «1 h 30»,
// «1h30m», «90 min», or «cap» to clear it. Returns whole minutes (what `estimateMinutes` takes, at most 100000), `null` to
// clear it, or 'invalid'. Never a float beyond the rounding to whole minutes.

export type EstimateInput = number | null | 'invalid'

const MAX_MINUTES = 100_000

export function parseEstimateInput(text: string): EstimateInput {
  const s = text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ')
  if (!s) return 'invalid'
  if (s === 'cap') return null
  let minutes: number | null = null
  const num = '(\\d+(?:[.,]\\d+)?)'
  const hours = new RegExp(`^${num} ?(?:h|hores|hora)?$`).exec(s)
  const clock = /^(\d+):([0-5]\d)$/.exec(s)
  const both = /^(\d+) ?h ?(\d+) ?(?:m|min)?$/.exec(s)
  const mins = new RegExp(`^${num} ?(?:m|min|minuts?)$`).exec(s)
  if (hours) minutes = Number(hours[1]!.replace(',', '.')) * 60
  else if (clock) minutes = Number(clock[1]) * 60 + Number(clock[2])
  else if (both) minutes = Number(both[1]) * 60 + Number(both[2])
  else if (mins) minutes = Number(mins[1]!.replace(',', '.'))
  if (minutes === null || !Number.isFinite(minutes)) return 'invalid'
  const whole = Math.round(minutes)
  return whole <= MAX_MINUTES ? whole : 'invalid'
}

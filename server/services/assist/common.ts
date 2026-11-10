// Shared helpers for the curated assistant tools (v0.7.0, agents-actius 04). Everything here is computed on the
// server from what the actor may see; nothing calls a model.
import { addDays, fromZoned, mondayOf, toZoned } from '../../../shared/utils/tz'
import { requireInternalUser, type Actor } from '../access/actor'
import { getDb } from '../../database'
import { fail } from '../errors'
import { getSettings } from '../settings'

export const PRIORITY_RANK = { urgent: 0, high: 1, normal: 2, low: 3 } as const

/** ISO week (`2026-W46`) of a civil date. */
export function isoWeekOf(date: string) {
  const monday = mondayOf(date)
  const thursday = addDays(monday, 3)
  const year = Number(thursday.slice(0, 4))
  const week1 = mondayOf(`${year}-01-04`)
  const n = Math.round((Date.parse(monday) - Date.parse(week1)) / (7 * 86_400_000)) + 1
  return `${year}-W${String(n).padStart(2, '0')}`
}

/** Monday (civil date) of an ISO week; `invalid_week` if it does not exist. */
export function mondayOfIsoWeek(week: string) {
  const m = /^(\d{4})-W(\d{2})$/.exec(week)
  if (!m) fail(400, 'invalid_week')
  const monday = addDays(mondayOf(`${m![1]}-01-04`), (Number(m![2]) - 1) * 7)
  if (Number(m![2]) < 1 || isoWeekOf(monday) !== week) fail(400, 'invalid_week')
  return monday
}

/** The week asked for (default: this week) as civil dates and instants in the installation time zone. */
export async function weekRange(week?: string) {
  const { timezone } = await getSettings()
  const today = toZoned(new Date(), timezone).date
  const monday = week ? mondayOfIsoWeek(week) : mondayOf(today)
  const next = addDays(monday, 7)
  return { week: isoWeekOf(monday), monday, sunday: addDays(monday, 6), today, timezone, from: fromZoned(monday, 0, timezone), to: fromZoned(next, 0, timezone) }
}

/** The person a tool is about: given, or the actor itself if a person. Agents must name someone. */
export async function targetPerson(actor: Actor, userId?: string) {
  const id = userId ?? (actor.kind === 'person' ? actor.userId : undefined)
  if (!id) fail(400, 'invalid_user')
  if (id !== actor.userId || actor.kind !== 'person') await requireInternalUser(getDb(), id!, { personOnly: true, allowInactive: false })
  return id!
}

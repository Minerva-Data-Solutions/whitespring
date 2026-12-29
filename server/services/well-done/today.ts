// «Coses ben fetes» on Today (well-done 01, v0.49.0): one card of mine each day, and on Fridays what I was sent this
// week. Quiet on purpose: nothing is counted and nothing is sent.
import { eq } from 'drizzle-orm'
import { addDays, fromZoned, mondayOf, toZoned } from '../../../shared/utils/tz'
import { getDb } from '../../database'
import { user } from '../../database/schema'
import { requireTeamPerson, type Actor } from '../access/actor'
import { getSettings } from '../settings'
import { listReceivedSince, markCardShown, nextCardToShow } from './cards'
import { markNoteShown, nextNoteToShow } from './private-notes'

/** What was kept a moment ago needs no reminder. */
const OLD_ENOUGH_DAYS = 7
const FRIDAY = 4

type Turn = { shownOn: string | null, since: Date }
/** Whose turn comes first: today's own, then the one never shown or shown longest ago. */
const comesFirst = (a: Turn, b: Turn, today: string) => {
  const order = ({ shownOn, since }: Turn) => `${shownOn === today ? 0 : 1} ${shownOn ?? '0000-00-00'} ${since.toISOString()}`
  return order(a) <= order(b)
}

/** The same one all day; all of them have their turn before one comes back. */
async function chooseDaily(actor: Actor, today: string, now: Date) {
  const keptBefore = new Date(now.getTime() - OLD_ENOUGH_DAYS * 86_400_000)
  const [nextCard, nextNote] = await Promise.all([nextCardToShow(actor, today, keptBefore), nextNoteToShow(actor, today, keptBefore)])
  if (nextCard && (!nextNote || comesFirst(nextCard, nextNote, today))) {
    if (nextCard.shownOn !== today) await markCardShown(actor, nextCard.card.id, today)
    return { card: nextCard.card, noteId: null }
  }
  if (!nextNote) return null
  if (nextNote.shownOn !== today) await markNoteShown(actor, nextNote.id, today)
  return { card: null, noteId: nextNote.id }
}

/** Null when I hid it in Settings. */
export async function getTodayWellDone(actor: Actor, { now, timezone }: { now: Date, timezone: string }) {
  const [mine] = await getDb().select({ isShown: user.showWellDone, weekClosed: user.wellDoneWeekClosed }).from(user).where(eq(user.id, actor.userId))
  if (!mine?.isShown) return null
  const today = toZoned(now, timezone).date, monday = mondayOf(today)
  const hasRecap = today === addDays(monday, FRIDAY) && mine.weekClosed !== monday
  const [daily, received] = await Promise.all([chooseDaily(actor, today, now), hasRecap ? listReceivedSince(actor, fromZoned(monday, 0, timezone)) : null])
  return { daily, week: received && { cards: received } }
}

/** The recap does not come back until next Friday. */
export async function closeWeek(actor: Actor, now = new Date()) {
  requireTeamPerson(actor)
  const { timezone } = await getSettings()
  await getDb().update(user).set({ wellDoneWeekClosed: mondayOf(toZoned(now, timezone).date) }).where(eq(user.id, actor.userId))
  return { ok: true as const }
}

// «Coses ben fetes» on Today (well-done 01, v0.49.0): one card of mine each day, and on Fridays what I was sent this
// week. Quiet on purpose: nothing is counted and nothing is sent.
import { and, eq, gt } from 'drizzle-orm'
import { addDays, fromZoned, mondayOf, toZoned } from '../../../shared/utils/tz'
import { getDb, type DbOrTx, type Tx } from '../../database'
import { privateNotes, privateVaults, user, wellDoneHangs as hangs } from '../../database/schema'
import { requireTeamPerson, type Actor } from '../access/actor'
import { getSettings } from '../settings'
import { listReceivedSince, markCardShown, nextCardToShow } from './cards'
import { markNoteShown, nextNoteToShow } from './private-notes'
import { comesFirst } from './turn'

/** What was kept a moment ago needs no reminder. */
const OLD_ENOUGH_DAYS = 7
const FRIDAY = 4

/** The same one all day; all of them have their turn before one comes back. */
async function findDaily(db: DbOrTx, actor: Actor, today: string, now: Date) {
  const keptBefore = new Date(now.getTime() - OLD_ENOUGH_DAYS * 86_400_000)
  const card = await nextCardToShow(db, actor, today, keptBefore), note = await nextNoteToShow(db, actor, today, keptBefore)
  if (card && (!note || comesFirst(card, note, today))) return { shownOn: card.shownOn, daily: { card: card.card, noteId: null } }
  return note && { shownOn: note.shownOn, daily: { card: null, noteId: note.id } }
}
async function hasShownAfter(tx: Tx, actor: Actor, today: string) {
  const [card] = await tx.select({ id: hangs.cardId }).from(hangs).where(and(eq(hangs.userId, actor.userId), gt(hangs.shownOn, today))).limit(1)
  if (card) return true
  const [note] = await tx.select({ id: privateNotes.id }).from(privateNotes).innerJoin(privateVaults, eq(privateVaults.id, privateNotes.vaultId))
    .where(and(eq(privateVaults.userId, actor.userId), gt(privateNotes.shownOn, today))).limit(1)
  return !!note
}
async function chooseDaily(actor: Actor, today: string, now: Date) {
  const chosen = await findDaily(getDb(), actor, today, now)
  if (!chosen || chosen.shownOn === today) return chosen?.daily ?? null
  // The first look of the day chooses it, one at a time: two tabs opened together must see the same one.
  return getDb().transaction(async (tx) => {
    await tx.select({ id: user.id }).from(user).where(eq(user.id, actor.userId)).for('no key update')
    const next = await findDaily(tx, actor, today, now)
    if (!next) return null
    // A look from before midnight that arrives late takes nobody's turn.
    if (!await hasShownAfter(tx, actor, today)) await (next.daily.card ? markCardShown(tx, actor, next.daily.card.id, today) : markNoteShown(tx, actor, next.daily.noteId, today))
    return next.daily
  })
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

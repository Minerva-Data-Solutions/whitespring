// v0.49.0 OR-5 (well-done 01): the card of the day, which waits its turn, and Friday's recap.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { privateNotes, privateVaults, wellDoneCards, wellDoneHangs } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createAgent } from '../server/services/agents'
import { updateMyPreferences } from '../server/services/users'
import { createCard, withdrawCard } from '../server/services/well-done/cards'
import { closeWeek, getTodayWellDone } from '../server/services/well-done/today'
import { decideCard, expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

const timezone = 'Europe/Andorra'
/** Midday there, whatever the season. */
const at = (date: string) => new Date(`${date}T11:00:00Z`)
const todayOf = (actor: Actor, date: string | Date) => getTodayWellDone(actor, { now: typeof date === 'string' ? at(date) : date, timezone })
/** What came out: the text of a card, or which note. */
const dailyOf = async (actor: Actor, date: string) => {
  const daily = (await todayOf(actor, date))?.daily
  return daily && (daily.card?.body ?? daily.noteId)
}

/** A card Bru has had since that day. */
async function kept(from: Actor, to: Actor, body: string, date: string, place: 'tree' | 'mine' = 'tree') {
  const card = await createCard(from, { body, recipientId: to.userId })
  await decideCard(to, card.id, place)
  await getDb().update(wellDoneCards).set({ createdAt: at(date) }).where(eq(wellDoneCards.id, card.id))
  await getDb().update(wellDoneHangs).set({ createdAt: at(date) }).where(eq(wellDoneHangs.cardId, card.id))
  return card
}
async function note(of: Actor, date: string) {
  const [vault] = await getDb().insert(privateVaults).values({ userId: of.userId, byPassword: { salt: '', iterations: 1, key: '' }, byRecovery: { salt: '', iterations: 1, key: '' } })
    .onConflictDoUpdate({ target: privateVaults.userId, set: { version: 1 } }).returning({ id: privateVaults.id })
  const id = crypto.randomUUID()
  await getDb().insert(privateNotes).values({ id, vaultId: vault!.id, ciphertext: 'c2VhbGVk', createdAt: at(date) })
  return id
}
const pair = async () => ({ ana: await makeUser('member', 'Ana'), bru: await makeUser('member', 'Bru') })

describe('the card of the day', () => {
  it('stays the same all day, and all of them come out before one is repeated', async () => {
    const { ana, bru } = await pair()
    await kept(ana, bru, 'primera', '2026-11-02')
    await kept(ana, bru, 'segona', '2026-11-03', 'mine')
    const third = await note(bru, '2026-11-04')
    expect([await dailyOf(bru, '2026-12-01'), await dailyOf(bru, '2026-12-01')]).toEqual(['primera', 'primera'])
    expect([await dailyOf(bru, '2026-12-02'), await dailyOf(bru, '2026-12-03'), await dailyOf(bru, '2026-12-04')]).toEqual(['segona', third, 'primera'])
  })

  it('one that gets old enough during the day does not take the place of today\'s', async () => {
    const { ana, bru } = await pair()
    await kept(ana, bru, 'primera', '2026-11-02')
    expect(await dailyOf(bru, '2026-12-01')).toBe('primera')
    await kept(ana, bru, 'segona', '2026-11-01')
    await note(bru, '2026-11-01')
    expect(await dailyOf(bru, '2026-12-01')).toBe('primera')
  })

  it('is one alone however many pages ask at once, and a look from before midnight that arrives late takes nothing back', async () => {
    const { ana, bru } = await pair()
    for (const day of ['02', '03', '04']) await kept(ana, bru, day, `2026-11-${day}`)
    const seen = await Promise.all(Array.from({ length: 6 }, () => dailyOf(bru, '2026-12-01')))
    expect(new Set(seen).size).toBe(1)
    const shownOn = async () => (await getDb().select({ day: wellDoneHangs.shownOn }).from(wellDoneHangs)).map(({ day }) => day).filter(Boolean).sort()
    expect(await shownOn()).toEqual(['2026-12-01'])
    for (const date of ['2026-12-02', '2026-12-03']) await dailyOf(bru, date)
    await getDb().update(wellDoneHangs).set({ shownOn: '2026-12-05' })
    await dailyOf(bru, '2026-12-04')
    expect(await shownOn()).toEqual(['2026-12-05', '2026-12-05', '2026-12-05'])
  })

  it('needs a week of age, and is never one that is waiting, taken back or let go', async () => {
    const { ana, bru } = await pair()
    expect(await todayOf(bru, '2026-12-01')).toEqual({ daily: null, week: null })
    await kept(ana, bru, 'massa nova', '2026-11-25')
    const waiting = await createCard(ana, { body: 'per llegir', recipientId: bru.userId })
    await getDb().update(wellDoneCards).set({ createdAt: at('2026-11-01') }).where(eq(wellDoneCards.id, waiting.id))
    const letGo = await kept(ana, bru, 'deixada', '2026-11-01')
    await decideCard(bru, letGo.id, 'none')
    expect(await dailyOf(bru, '2026-12-01')).toBeNull()
    expect(await dailyOf(bru, '2026-12-03')).toBe('massa nova')
    expect(await dailyOf(ana, '2026-12-03')).toBeNull()
  })
})

describe('the recap of the week', () => {
  it('comes on Fridays where the company is, with what I was sent since Monday, until I close it', async () => {
    const { ana, bru } = await pair()
    await kept(ana, bru, 'de diumenge', '2026-11-29')
    await kept(ana, bru, 'de dilluns', '2026-11-30')
    const waiting = await createCard(ana, { body: 'per llegir', recipientId: bru.userId })
    const takenBack = await createCard(ana, { body: 'retirada', recipientId: bru.userId })
    for (const { id } of [waiting, takenBack]) await getDb().update(wellDoneCards).set({ createdAt: at('2026-12-02') }).where(eq(wellDoneCards.id, id))
    await withdrawCard(ana, takenBack.id)

    expect((await todayOf(bru, '2026-12-03'))!.week).toBeNull()
    // 23:30 UTC on Thursday is already Friday there.
    expect((await todayOf(bru, new Date('2026-12-03T23:30:00Z')))!.week).not.toBeNull()
    expect((await todayOf(bru, '2026-12-04'))!.week!.cards.map(card => card.body)).toEqual(['per llegir', 'de dilluns'])
    expect((await todayOf(ana, '2026-12-04'))!.week).toEqual({ cards: [] })

    await closeWeek(bru, at('2026-12-04'))
    expect((await todayOf(bru, '2026-12-04'))!.week).toBeNull()
    expect((await todayOf(ana, '2026-12-04'))!.week).not.toBeNull()
    expect((await todayOf(bru, '2026-12-11'))!.week).not.toBeNull()
  })

  it('has every card of the week, not just a page of them', async () => {
    const { ana, bru } = await pair()
    await getDb().insert(wellDoneCards).values(Array.from({ length: 60 }, (_, i) => ({ authorId: ana.userId, recipientId: bru.userId, body: `carta ${i}`, createdAt: at('2026-12-02') })))
    expect((await todayOf(bru, '2026-12-04'))!.week!.cards).toHaveLength(60)
  })

  it('nothing at all comes out for whoever hid it, and an agent has none to close', async () => {
    const { ana, bru } = await pair(), admin = await makeUser('admin', 'Admin')
    await kept(ana, bru, 'primera', '2026-11-02')
    await updateMyPreferences(bru, { showWellDone: false })
    expect(await todayOf(bru, '2026-12-04')).toBeNull()
    const { agent } = await createAgent(admin, { name: 'Robot', scope: 'write', expiresInDays: null })
    await expectFail(closeWeek(await loadActor(agent.id)), 403)
  })
})

// v0.38.0 visual-redesign OR-11/OR-12: a client's «Activitat» (logged entries and what happened, from the audit trail)
// and «Desfés», which reverts an entry while its state still matches and retires it from the feed.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { clientActivities, clientNextSteps } from '../server/database/schema'
import { createArea } from '../server/services/areas'
import { saveClient } from '../server/services/clients'
import { createActivity } from '../server/services/pipeline/activities'
import { getCard, moveStage } from '../server/services/pipeline/board'
import { clientFeed, undoEvent } from '../server/services/pipeline/feed'
import { cancelStep, completeStep, createStep, getStep, listSteps } from '../server/services/pipeline/next-steps'
import { createPlanned, listPlanned, losePlanned, sendPlanned, winPlanned } from '../server/services/pipeline/planned-projects'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function setup() {
  const admin = await makeUser('admin', 'Laia')
  const ana = await makeUser('member', 'Ana')
  const forn = await saveClient(admin, { name: 'Forn Sant Pere', locale: 'ca', status: 'active', salesOwnerId: admin.userId } as never)
  return { admin, ana, forn }
}

describe('OR-12 the client feed', () => {
  it('mixes logged entries and events, newest first, with author; the note of a step done goes inside its entry', async () => {
    const { admin, ana, forn } = await setup()
    await createActivity(admin, forn.id, { kind: 'call', body: 'Vol començar al gener', occurredAt: new Date(Date.now() - 60_000) })
    await moveStage(ana, forn.id, { stage: 'talking', version: 1 })
    const s = await createStep(admin, forn.id, { title: 'Trucar al Pere', dueDate: '2026-12-14' })
    await completeStep(ana, s.id, { version: s.version, note: 'Ha dit que sí' })
    const feed = await clientFeed(admin, forn.id)
    expect(feed.total).toBe(3)
    expect(feed.items.map(i => (i.type === 'event' ? i.event.action : i.activity.kind))).toEqual(['step_done', 'stage', 'call'])
    expect(feed.items[0]).toMatchObject({ authorName: 'Ana', event: { title: 'Trucar al Pere', note: 'Ha dit que sí', undo: true } })
    expect(feed.items[1]).toMatchObject({ event: { from: 'prospect', to: 'talking', undo: true } })
    expect((await clientFeed(admin, forn.id, { limit: 1 })).items).toHaveLength(1)
    // A client user never reads it.
    await expectFail(clientFeed({ ...ana, role: 'client' }, forn.id), 403, 'forbidden')
  })

  it('«Desfés» a step done: open again, its note archived, the step created with it cancelled; both entries leave the feed', async () => {
    const { admin, forn } = await setup()
    const s = await createStep(admin, forn.id, { title: 'Trucar', dueDate: '2026-12-14', dueTime: '12:30' })
    const done = await completeStep(admin, s.id, { version: s.version, note: 'Fet', next: { title: 'Enviar calendari', dueDate: '2026-12-16' } })
    const [entry] = (await clientFeed(admin, forn.id)).items
    const after = await undoEvent(admin, forn.id, entry!.id)
    expect(after.total).toBe(0)
    expect(await getStep(admin, s.id)).toMatchObject({ status: 'open', dueTime: '12:30', activityId: null })
    expect(await getStep(admin, done.next!.id)).toMatchObject({ status: 'cancelled' })
    const [note] = await getDb().select().from(clientActivities).where(eq(clientActivities.clientId, forn.id))
    expect(note!.archivedAt).not.toBeNull()
    expect((await listSteps(admin, { clientId: forn.id })).map(x => x.title)).toEqual(['Trucar'])
    // Undoing it twice: the entry is gone.
    await expectFail(undoEvent(admin, forn.id, entry!.id), 404, 'not_found')
  })

  it('«Desfés» a cancel and a stage move (also into Lost); refused once something else happened', async () => {
    const { admin, forn } = await setup()
    const s = await createStep(admin, forn.id, { title: 'Trucar', dueDate: '2026-12-14' })
    await cancelStep(admin, s.id, { version: s.version, reason: 'Ja no cal' })
    await undoEvent(admin, forn.id, (await clientFeed(admin, forn.id)).items[0]!.id)
    expect((await getDb().select().from(clientNextSteps).where(eq(clientNextSteps.id, s.id)))[0]).toMatchObject({ status: 'open', cancelReason: null })

    await moveStage(admin, forn.id, { stage: 'lost', lostReason: 'price', lostNote: 'Massa car', version: 1 })
    const lost = (await clientFeed(admin, forn.id)).items[0]!
    expect(lost).toMatchObject({ event: { action: 'stage', to: 'lost', reason: 'price', note: 'Massa car', undo: true } })
    await undoEvent(admin, forn.id, lost.id)
    expect(await getCard(admin, forn.id)).toMatchObject({ stage: 'prospect', lostReason: null })
    expect((await clientFeed(admin, forn.id)).total).toBe(0)

    const m1 = await moveStage(admin, forn.id, { stage: 'talking', version: (await getCard(admin, forn.id)).version })
    const first = (await clientFeed(admin, forn.id)).items[0]!
    await moveStage(admin, forn.id, { stage: 'active', version: m1.version })
    const feed = await clientFeed(admin, forn.id)
    expect(feed.items.find(i => i.id === first.id)).toMatchObject({ event: { undo: false } }) // only the newest one
    await expectFail(undoEvent(admin, forn.id, first.id), 409, 'undo_stale')
  })

  it('«Desfés» an offer sent (back to idea) or lost (back to what it was); a won one stays won', async () => {
    const { admin, forn } = await setup()
    const area = await createArea(admin, { name: 'Studio', kind: 'business', visibility: 'all' } as never)
    const o = await createPlanned(admin, forn.id, { name: 'Formació' })
    const sent = await sendPlanned(admin, o.id, { version: o.version })
    expect((await clientFeed(admin, forn.id)).items[0]).toMatchObject({ event: { action: 'offer_sent', title: 'Formació', undo: true } })
    await losePlanned(admin, o.id, { version: sent.version, lostReason: 'timing', lostNote: 'Més endavant' })
    const lost = (await clientFeed(admin, forn.id)).items[0]!
    expect(lost).toMatchObject({ event: { action: 'offer_lost', reason: 'timing', note: 'Més endavant', undo: true } })
    await undoEvent(admin, forn.id, lost.id)
    expect((await listPlanned(admin, forn.id))[0]).toMatchObject({ status: 'sent', lostReason: null, lostNote: null })
    await undoEvent(admin, forn.id, (await clientFeed(admin, forn.id)).items[0]!.id)
    const back = (await listPlanned(admin, forn.id))[0]!
    expect(back).toMatchObject({ status: 'idea', sentOn: null })
    await winPlanned(admin, o.id, { version: back.version, areaId: area.id }, 'w-1')
    const won = (await clientFeed(admin, forn.id)).items.find(i => i.type === 'event' && i.event.action === 'offer_won')!
    expect(won).toMatchObject({ event: { undo: false } })
    await expectFail(undoEvent(admin, forn.id, won.id), 409, 'undo_stale')
  })
})

// v0.38.0 visual-redesign OR-11/OR-12: a client's «Activitat» (logged entries and what happened, from the audit trail)
// and «Desfés», which reverts an entry while its state still matches and retires it from the feed.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { clientAccounts, clientActivities, clientNextSteps } from '../server/database/schema'
import { createArea } from '../server/services/areas'
import { saveClient } from '../server/services/clients'
import { createActivity, updateActivity } from '../server/services/pipeline/activities'
import { getCard, moveStage } from '../server/services/pipeline/board'
import { clientFeed, undoEvent } from '../server/services/pipeline/feed'
import { cancelStep, completeStep, createStep, getStep, listSteps, updateStep } from '../server/services/pipeline/next-steps'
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

  it('«Desfés» a step done is refused once its note or the step created with it changed; nothing is reverted', async () => {
    const { admin, forn } = await setup()
    const a = await createStep(admin, forn.id, { title: 'Trucar', dueDate: '2026-12-14' })
    const done = await completeStep(admin, a.id, { version: a.version, note: 'Fet', next: { title: 'Enviar calendari', dueDate: '2026-12-16' } })
    await updateStep(admin, done.next!.id, { version: done.next!.version, dueDate: '2026-12-18' })
    const [entry] = (await clientFeed(admin, forn.id)).items
    expect(entry).toMatchObject({ event: { action: 'step_done', undo: false } })
    await expectFail(undoEvent(admin, forn.id, entry!.id), 409, 'undo_stale')
    expect(await getStep(admin, a.id)).toMatchObject({ status: 'done' })
    expect(await getStep(admin, done.next!.id)).toMatchObject({ status: 'open', dueDate: '2026-12-18' })

    const b = await createStep(admin, forn.id, { title: 'Visitar', dueDate: '2026-12-15' })
    const bDone = await completeStep(admin, b.id, { version: b.version, note: 'Primera versió' })
    const note = (await getDb().select().from(clientActivities).where(eq(clientActivities.id, bDone.step.activityId!)))[0]!
    await updateActivity(admin, note.id, { version: note.version, body: 'Corregida' })
    const bEntry = (await clientFeed(admin, forn.id)).items.find(i => i.type === 'event' && i.event.resourceId === b.id)!
    expect(bEntry).toMatchObject({ event: { undo: false } })
    await expectFail(undoEvent(admin, forn.id, bEntry.id), 409, 'undo_stale')
    expect((await getDb().select().from(clientActivities).where(eq(clientActivities.id, note.id)))[0]!.archivedAt).toBeNull()
  })

  it('«Desfés» a step done with someone else\'s note: only who may archive that note (its author or an admin)', async () => {
    const { admin, ana, forn } = await setup()
    const s = await createStep(admin, forn.id, { title: 'Trucar', dueDate: '2026-12-14' })
    await completeStep(admin, s.id, { version: s.version, note: 'La meva nota' })
    const [entry] = (await clientFeed(ana, forn.id)).items
    expect(entry).toMatchObject({ event: { action: 'step_done', undo: false } })
    await expectFail(undoEvent(ana, forn.id, entry!.id), 403, 'forbidden')
    expect(await getStep(admin, s.id)).toMatchObject({ status: 'done' })
    // Without a note there is nothing of anyone else's to archive.
    const t = await createStep(admin, forn.id, { title: 'Escriure', dueDate: '2026-12-14' })
    await completeStep(admin, t.id, { version: t.version })
    const plain = (await clientFeed(ana, forn.id)).items.find(i => i.type === 'event' && i.event.resourceId === t.id)!
    expect(plain).toMatchObject({ event: { undo: true } })
    await undoEvent(ana, forn.id, plain.id)
    expect(await getStep(admin, t.id)).toMatchObject({ status: 'open' })
  })

  it('«Desfés» an offer sent while someone marks it lost: never both', async () => {
    const { admin, ana, forn } = await setup()
    const o = await createPlanned(admin, forn.id, { name: 'Formació' })
    const sent = await sendPlanned(admin, o.id, { version: o.version })
    const [entry] = (await clientFeed(admin, forn.id)).items
    const [undo, lose] = await Promise.allSettled([
      undoEvent(admin, forn.id, entry!.id),
      losePlanned(ana, o.id, { version: sent.version, lostReason: 'price' }),
    ])
    expect([undo.status, lose.status].filter(x => x === 'fulfilled')).toHaveLength(1)
    const now = (await listPlanned(admin, forn.id))[0]!
    expect(now.status).toBe(undo.status === 'fulfilled' ? 'idea' : 'lost')
  })

  it('«Desfés» a move into Lost is refused once someone corrected the reason (same stage, not in the feed)', async () => {
    const { admin, ana, forn } = await setup()
    const lost = await moveStage(admin, forn.id, { stage: 'lost', lostReason: 'price', lostNote: 'Massa car', version: 1 })
    const [entry] = (await clientFeed(admin, forn.id)).items
    await moveStage(ana, forn.id, { stage: 'lost', lostReason: 'timing', lostNote: 'Ho tornaran a mirar al març', version: lost.version })
    expect((await clientFeed(admin, forn.id)).items.find(i => i.id === entry!.id)).toMatchObject({ event: { undo: false } })
    await expectFail(undoEvent(admin, forn.id, entry!.id), 409, 'undo_stale')
    expect(await getCard(admin, forn.id)).toMatchObject({ stage: 'lost', lostReason: 'timing' })
  })

  it('editing a step returns the version that edit wrote, so its «Desfés» never overwrites a later edit', async () => {
    const { admin, forn } = await setup()
    const s = await createStep(admin, forn.id, { title: 'Trucar', dueDate: '2026-12-14' })
    const edited = await updateStep(admin, s.id, { version: s.version, dueDate: '2026-12-15' })
    expect(edited).toMatchObject({ version: s.version + 1, dueDate: '2026-12-15' })
    await updateStep(admin, s.id, { version: edited.version, title: 'Trucar al Pere' })
    await expectFail(updateStep(admin, s.id, { version: edited.version, dueDate: '2026-12-14' }), 409, 'stale')
  })

  it('the note of a step done travels with its entry as an activity: its author can still correct or archive it', async () => {
    const { admin, ana, forn } = await setup()
    const s = await createStep(admin, forn.id, { title: 'Trucar', dueDate: '2026-12-14' })
    await completeStep(admin, s.id, { version: s.version, note: 'Ha dit que no' })
    const [entry] = (await clientFeed(admin, forn.id)).items
    expect(entry).toMatchObject({ event: { note: 'Ha dit que no', noteActivity: { kind: 'note', body: 'Ha dit que no', canEdit: true } } })
    expect((await clientFeed(ana, forn.id)).items[0]).toMatchObject({ event: { noteActivity: { canEdit: false } } })
    const a = (entry as { event: { noteActivity: { id: string, version: number } } }).event.noteActivity
    await updateActivity(admin, a.id, { version: a.version, body: 'Ha dit que sí' })
    expect((await clientFeed(admin, forn.id)).items[0]).toMatchObject({ event: { note: 'Ha dit que sí', undo: false } })
    expect((await getStep(admin, s.id)).status).toBe('done') // correcting the note keeps the step done
  })

  it('«Desfés» a stage move gives the stage back its own date: the days in it are not reset', async () => {
    const { admin, forn } = await setup()
    const since = new Date(Date.now() - 20 * 86_400_000)
    const m = await moveStage(admin, forn.id, { stage: 'talking', version: 1 })
    await getDb().update(clientAccounts).set({ stageChangedAt: since }).where(eq(clientAccounts.id, forn.id))
    await moveStage(admin, forn.id, { stage: 'active', version: m.version })
    const [entry] = (await clientFeed(admin, forn.id)).items
    await undoEvent(admin, forn.id, entry!.id)
    const [c] = await getDb().select().from(clientAccounts).where(eq(clientAccounts.id, forn.id))
    expect(c).toMatchObject({ stage: 'talking' })
    expect(c!.stageChangedAt.getTime()).toBe(since.getTime())
  })
})

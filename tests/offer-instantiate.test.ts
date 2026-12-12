// v0.37.0 offer-to-project OR-3: creating a project from a service with the structure edited in «Prepara el projecte»:
// the chain, phases with tones, the payment plan and payment waits (product/specs/offer-to-project.md, B3, B6, B8).
import { and, asc, eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { milestones, notifications, projectPayments, tasks } from '../server/database/schema'
import { createArea } from '../server/services/areas'
import { addHoliday, setSchedule } from '../server/services/capacity/availability'
import { createExampleTemplate, exampleTemplate } from '../server/services/templates/example'
import { instantiateTemplate } from '../server/services/templates/instantiate'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const laia = await makeUser('member', 'Laia')
  const area = await createArea(admin, { name: 'Formació', kind: 'business', visibility: 'all' } as never)
  await setSchedule(admin, { userId: null, validFrom: '2026-01-01', minutes: [480, 480, 480, 480, 480, 0, 0] } as never)
  await addHoliday(admin, { date: '2027-01-06', name: 'Reis' } as never)
  const tpl = await createExampleTemplate(admin)
  return { admin, laia, area, tpl }
}

describe('OR-3 a project from a service', () => {
  it('dates follow the chain in working days; phases, payments, waits and dependencies are copied', async () => {
    const { admin, laia, area, tpl } = await setup()
    const out = await instantiateTemplate(admin, tpl.id, { name: 'Formació Acme', areaId: area.id, startDate: '2027-01-04', roles: { Formació: laia.userId } })
    const p = out.project!
    const ts = await getDb().select().from(tasks).where(eq(tasks.projectId, p.id))
    const by = Object.fromEntries(ts.map(t => [t.title, t]))
    // index: start + 3 days = Thu 7 (Wed 6 is a holiday but 7 is the plain offset); syllabus: 5 working days later = Thu 14.
    expect(by['Validació de l\'índex']).toMatchObject({ dueDate: '2027-01-07', afterTaskId: null, assigneeId: laia.userId })
    expect(by['Elaboració del temari']).toMatchObject({ dueDate: '2027-01-14', afterTaskId: by['Validació de l\'índex']!.id, lagMinDays: 5, lagMaxDays: 8 })
    // The open lag leaves the teaching and what follows without a date.
    expect(by['Impartició']).toMatchObject({ dueDate: null, afterTaskId: by['Elaboració del temari']!.id, lagMinDays: null })
    expect(by['Certificats']).toMatchObject({ dueDate: null, lagMinDays: 2, lagMaxDays: 2 })
    const ms = await getDb().select().from(milestones).where(eq(milestones.projectId, p.id)).orderBy(asc(milestones.position))
    expect(ms.map(m => [m.title, m.tone])).toEqual([['Preparació', 'sky'], ['Impartició', 'sage'], ['Tancament', 'sand']])
    const pays = await getDb().select().from(projectPayments).where(eq(projectPayments.projectId, p.id)).orderBy(asc(projectPayments.position))
    expect(pays.map(x => [x.label, x.percent, x.moment, x.status, x.milestoneId])).toEqual([
      ['Inici', '50.000', 'on_win', 'ready', null],
      ['En acabar la impartició', '50.000', 'phase_end', 'pending', ms[1]!.id],
    ])
    expect(by['Elaboració del temari']!.paymentId).toBe(pays[0]!.id)
    // «On winning» is ready at once: accounting is told (the admin has the flag; Laia does not).
    const notes = await getDb().select().from(notifications).where(eq(notifications.kind, 'payment_ready'))
    expect(notes.map(n => [n.userId, n.title])).toEqual([[admin.userId, 'Formació Acme · Inici']])
  })

  it('a date by hand before the start still counts the holidays after it', async () => {
    const { admin, area, tpl } = await setup()
    const tasks = exampleTemplate().tasks!.map(t => (t.key === 'index' ? { ...t, dueDate: '2027-01-05' } : t))
    const pv = await instantiateTemplate(admin, tpl.id, { name: 'Prova', areaId: area.id, startDate: '2027-01-11', preview: true, tasks })
    // Tuesday 5 + 5 working days, skipping the holiday on Wednesday 6 = Wednesday 13.
    expect(pv.preview!.tasks.find(t => t.key === 'syllabus')).toMatchObject({ dueDate: '2027-01-13' })
  })

  it('the preview applies the edits: renamed, removed, added tasks, a date by hand, warnings, nothing written', async () => {
    const { admin, area, tpl } = await setup()
    const base = exampleTemplate().tasks!
    const edited = base.filter(t => t.key !== 'certificates').map(t => (t.key === 'close' ? { ...t, afterKey: 'teach', lagMinDays: 3 } : t.key === 'teach' ? { ...t, dueDate: '2027-02-01' } : t.key === 'index' ? { ...t, title: 'Índex validat' } : t))
    const pv = await instantiateTemplate(admin, tpl.id, {
      name: 'Prova', areaId: area.id, startDate: '2027-01-04', preview: true,
      tasks: [...edited, { key: 'room', title: 'Reserva de sala', afterKey: 'index', lagMinDays: 0, parallel: true, milestoneKey: 'prep' }],
    })
    expect(pv.project).toBeNull()
    const by = Object.fromEntries(pv.preview!.tasks.map(t => [t.key, t]))
    expect(by.index).toMatchObject({ title: 'Índex validat', dueDate: '2027-01-07' })
    expect(by.room).toMatchObject({ dueDate: '2027-01-07', parallel: true, afterKey: 'index' })
    expect(by.teach).toMatchObject({ dueDate: '2027-02-01', pinned: true, unscheduled: null, warnings: [] })
    expect(by.close).toMatchObject({ dueDate: '2027-02-04', afterKey: 'teach' })
    expect(by.certificates).toBeUndefined()
    expect(pv.preview!.payments.map(x => x.moment)).toEqual(['on_win', 'phase_end'])
    expect(pv.preview!.milestones.map(m => m.tone)).toEqual(['sky', 'sage', 'sand'])
    expect(await getDb().select().from(tasks)).toEqual([])
    // A follower left pointing at a removed task is refused with its path; a cycle too.
    await expectFail(instantiateTemplate(admin, tpl.id, { name: 'Prova', areaId: area.id, startDate: '2027-01-04', preview: true, tasks: base.filter(t => t.key !== 'certificates') }), 400, 'validation_error')
    await expectFail(instantiateTemplate(admin, tpl.id, { name: 'Prova', areaId: area.id, startDate: '2027-01-04', preview: true, tasks: base.map(t => (t.key === 'index' ? { ...t, afterKey: 'close', lagMinDays: 1 } : t)) }), 400, 'dependency_cycle')
  })

  it('without a start date only hand-set dates and what follows them have one', async () => {
    const { admin, area, tpl } = await setup()
    const tasksIn = exampleTemplate().tasks!.map(t => (t.key === 'teach' ? { ...t, dueDate: '2027-03-01' } : t))
    const pv = await instantiateTemplate(admin, tpl.id, { name: 'Prova', areaId: area.id, preview: true, tasks: tasksIn })
    const by = Object.fromEntries(pv.preview!.tasks.map(t => [t.key, t]))
    expect(by.index!.dueDate).toBeNull()
    expect(by.syllabus).toMatchObject({ dueDate: null, unscheduled: 'after_unscheduled' })
    expect(by.certificates!.dueDate).toBe('2027-03-03')
    expect(pv.warnings).toEqual(expect.arrayContaining([{ code: 'no_start_date' }]))
    const rows = await getDb().select().from(projectPayments).where(and(eq(projectPayments.status, 'ready')))
    expect(rows).toEqual([])
  })
})

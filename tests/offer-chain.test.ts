// v0.37.0 offer-to-project OR-5: the live chain of a project — dependencies on tasks (cycles refused), the chain view
// («Ara toca», «per programar», warnings), rescheduling with a preview, payments that become ready when a phase ends,
// lifting a payment wait, and parallel tasks in Today (product/specs/offer-to-project.md, B4–B7).
import { and, eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents, notifications, projectPayments, tasks } from '../server/database/schema'
import { createArea, setAreaMember } from '../server/services/areas'
import { addHoliday, setSchedule } from '../server/services/capacity/availability'
import { getChain, reschedule } from '../server/services/chain'
import { createProject } from '../server/services/projects'
import { createTask, updateTask } from '../server/services/tasks'
import { createExampleTemplate } from '../server/services/templates/example'
import { instantiateTemplate } from '../server/services/templates/instantiate'
import { dayConflicts } from '../server/services/today-day'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const laia = await makeUser('member', 'Laia')
  const area = await createArea(admin, { name: 'Formació', kind: 'business', visibility: 'all' } as never)
  await setAreaMember(admin, area.id, laia.userId, true)
  await setSchedule(admin, { userId: null, validFrom: '2026-01-01', minutes: [480, 480, 480, 480, 480, 0, 0] } as never)
  await addHoliday(admin, { date: '2027-01-06', name: 'Reis' } as never)
  const tpl = await createExampleTemplate(admin)
  const out = await instantiateTemplate(admin, tpl.id, { name: 'Formació Acme', areaId: area.id, startDate: '2027-01-04', roles: { Formació: laia.userId } })
  const project = out.project!
  const rows = await getDb().select().from(tasks).where(eq(tasks.projectId, project.id))
  const t = (title: string) => rows.find(r => r.title === title)!
  return {
    admin, laia, area, project,
    index: t('Validació de l\'índex'), syllabus: t('Elaboració del temari'), teach: t('Impartició'), certificates: t('Certificats'), close: t('Tancament'),
  }
}
const fresh = async (id: string) => (await getDb().select().from(tasks).where(eq(tasks.id, id)))[0]!

describe('OR-5 the chain of a project', () => {
  it('lists the chain in order with «Ara toca», «per programar» and the payments as each one may see them', async () => {
    const { admin, laia, project, index, syllabus, teach, certificates } = await setup()
    const c = await getChain(laia, project.id)
    expect(c.tasks.map(x => x.id).indexOf(index.id)).toBeLessThan(c.tasks.map(x => x.id).indexOf(syllabus.id))
    const by = Object.fromEntries(c.tasks.map(x => [x.id, x]))
    expect(by[index.id]).toMatchObject({ ready: true, unscheduled: null, assigneeName: 'Laia', followersToMove: 0 })
    expect(by[syllabus.id]).toMatchObject({ ready: false, dueDate: '2027-01-14', paymentId: expect.any(String) })
    expect(by[teach.id]).toMatchObject({ unscheduled: 'open_lag' })
    expect(by[certificates.id]).toMatchObject({ unscheduled: 'after_unscheduled' })
    expect(c.phases.map(p => [p.title, p.tone, p.openTasks])).toEqual([['Preparació', 'sky', 2], ['Impartició', 'sage', 1], ['Tancament', 'sand', 2]])
    // The team sees label, share, moment and received; only the accounting flag sees the state.
    expect(c.payments[0]).toMatchObject({ label: 'Inici', percent: '50.000', moment: 'on_win', received: false })
    expect(c.payments[0]).not.toHaveProperty('status')
    expect((await getChain(admin, project.id)).payments.map(p => p.status)).toEqual(['ready', 'pending'])
  })

  it('a date by hand warns; rescheduling previews first, then moves exactly that (ranges keep their distance, closed never)', async () => {
    const { admin, project, index, syllabus, teach } = await setup()
    await updateTask(admin, syllabus.id, syllabus.version, { dueDate: '2027-01-09' }) // Saturday, and 1 working day after the index
    const c = await getChain(admin, project.id)
    expect(c.tasks.find(x => x.id === syllabus.id)!.warnings).toEqual(['lag_too_short', 'non_working_day'])
    expect(c.tasks.find(x => x.id === index.id)!.followersToMove).toBe(1)
    const pv = await reschedule(admin, project.id, { taskId: index.id, dueDate: '2027-01-11', preview: true })
    expect(pv).toEqual({ applied: false, changes: [
      { taskId: index.id, title: index.title, from: '2027-01-07', to: '2027-01-11' },
      { taskId: syllabus.id, title: syllabus.title, from: '2027-01-09', to: '2027-01-18' },
    ] })
    expect((await fresh(index.id)).dueDate).toBe('2027-01-07')
    const done = await reschedule(admin, project.id, { taskId: index.id, dueDate: '2027-01-11' }, 'r-1')
    expect(done.changes).toEqual(pv.changes)
    expect((await fresh(syllabus.id)).dueDate).toBe('2027-01-18')
    expect((await fresh(teach.id)).dueDate).toBeNull() // open lag: never moved
    // The same key replays; moving the index again keeps the syllabus 5 working days after it (inside its 5–8 range).
    expect((await reschedule(admin, project.id, { taskId: index.id, dueDate: '2027-01-11' }, 'r-1')).changes).toEqual(pv.changes)
    const again = await reschedule(admin, project.id, { taskId: index.id, dueDate: '2027-01-12', preview: true })
    expect(again.changes.map(x => x.to)).toEqual(['2027-01-12', '2027-01-19'])
    // A closed follower stays where it is.
    const s = await fresh(syllabus.id)
    await updateTask(admin, s.id, s.version, { status: 'done' })
    expect((await reschedule(admin, project.id, { taskId: index.id, dueDate: '2027-01-13', preview: true })).changes.map(x => x.taskId)).toEqual([index.id])
    const trail = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'task.reschedule'))
    expect(trail).toHaveLength(1)
  })

  it('task chain fields: cycles, other projects, subtasks and reversed ranges are refused; lifting a wait is audited', async () => {
    const { admin, area, project, index, syllabus, close } = await setup()
    await expectFail(updateTask(admin, index.id, index.version, { afterTaskId: close.id, lagMinDays: 1 }), 400, 'dependency_cycle')
    await expectFail(updateTask(admin, index.id, index.version, { afterTaskId: index.id }), 400, 'invalid_relation')
    const other = await createProject(admin, { areaId: area.id, name: 'Altre' } as never)
    const foreign = await createTask(admin, other.id, { title: 'Fora' })
    await expectFail(updateTask(admin, index.id, index.version, { afterTaskId: foreign.id }), 400, 'invalid_relation')
    const sub = await createTask(admin, project.id, { title: 'Sub', parentId: index.id })
    await expectFail(createTask(admin, project.id, { title: 'Després de la sub', afterTaskId: sub.id }), 400, 'invalid_relation')
    await expectFail(updateTask(admin, close.id, close.version, { lagMinDays: 3, lagMaxDays: 2 }), 400, 'validation_error')
    const [foreignPay] = await getDb().insert(projectPayments).values({ projectId: other.id, position: 0, label: 'X', percent: '100', moment: 'on_win' }).returning()
    await expectFail(updateTask(admin, close.id, close.version, { paymentId: foreignPay!.id }), 400, 'invalid_payment')
    const added = await createTask(admin, project.id, { title: 'Material', afterTaskId: index.id, lagMinDays: 0, parallel: true })
    expect(added).toMatchObject({ afterTaskId: index.id, lagMinDays: 0, parallel: true })
    await updateTask(admin, syllabus.id, syllabus.version, { paymentId: null })
    const lifted = await getDb().select().from(auditEvents).where(and(eq(auditEvents.action, 'task.payment_wait_lifted'), eq(auditEvents.resourceId, syllabus.id)))
    expect(lifted).toHaveLength(1)
  })

  it('closing the last open task of a phase makes its payment ready and tells accounting once', async () => {
    const { admin, project, teach } = await setup()
    const ready = () => getDb().select().from(notifications).where(eq(notifications.kind, 'payment_ready'))
    expect(await ready()).toHaveLength(1) // «Inici», on winning
    const t = await updateTask(admin, teach.id, teach.version, { status: 'done' })
    const [, end] = (await getChain(admin, project.id)).payments
    expect(end).toMatchObject({ label: 'En acabar la impartició', status: 'ready' })
    expect((await ready()).map(n => n.title)).toEqual(['Formació Acme · Inici', 'Formació Acme · En acabar la impartició'])
    // Reopening and closing again never sends it twice nor takes it back.
    const reopened = await updateTask(admin, teach.id, t.version, { status: 'in_progress' })
    await updateTask(admin, teach.id, reopened.version, { status: 'done' })
    expect(await ready()).toHaveLength(2)
    expect((await getChain(admin, project.id)).payments[1]!.status).toBe('ready')
  })
})

describe('OR-5 parallel tasks in Today', () => {
  const at = (h: number) => new Date(`2027-01-11T${String(h).padStart(2, '0')}:00:00Z`)
  const block = (id: string, from: number, to: number, parallel?: boolean) => ({ id, taskId: id, startsAt: at(from), endsAt: at(to), taskStatus: 'pending', parallel })
  it('two overlapping blocks of parallel tasks do not conflict; one parallel and one not still do', () => {
    expect(dayConflicts(at(7), [block('a', 9, 11, true), block('b', 10, 12, true)], [])).toEqual([])
    expect(dayConflicts(at(7), [block('a', 9, 11, true), block('b', 10, 12)], [])).toHaveLength(1)
  })
})

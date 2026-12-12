// v0.37.0 offer-to-project OR-2: service templates — phases with tones, tasks «after» another with a lag, parallel tasks,
// a payment plan in percent and quote lines for the accounting flag (product/specs/offer-to-project.md, B1, B4, B8).
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { internalMemberships } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
import { createExampleTemplate, exampleTemplate } from '../server/services/templates/example'
import { createTemplate, getTemplate, listTemplates, setTemplateShared, updateTemplate, type TemplateInput } from '../server/services/templates/templates'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function team() {
  const admin = await makeUser('admin', 'Admin') // admins have the accounting flag by default
  const bo = await makeUser('member', 'Bo')
  return { admin, bo }
}

const SERVICE: TemplateInput = exampleTemplate()

describe('OR-2 service templates', () => {
  it('saves and reads phases with tones, chained tasks with lags, parallel tasks and the payment plan', async () => {
    const { admin } = await team()
    const t = await createTemplate(admin, { ...SERVICE, tasks: [...SERVICE.tasks!, { key: 'room', title: 'Reserva de sala', afterKey: 'index', lagMinDays: 0, parallel: true }] })
    expect(t.milestones.map(m => [m.key, m.tone])).toEqual([['prep', 'sky'], ['teach', 'sage'], ['close', 'sand']])
    expect(t.tasks.map(x => [x.key, x.afterKey, x.lagMinDays, x.lagMaxDays, x.parallel, x.paymentKey])).toEqual([
      ['index', null, null, null, false, null],
      ['syllabus', 'index', 5, 8, false, 'start'],
      ['teach', 'syllabus', null, null, false, null],
      ['certificates', 'teach', 2, 2, false, null],
      ['close', 'certificates', 1, null, false, null],
      ['room', 'index', 0, null, true, null],
    ])
    expect(t.payments).toEqual([
      { key: 'start', label: 'Inici', percent: '50.000', moment: 'on_win', milestoneKey: null, offsetDays: null },
      { key: 'end', label: 'En acabar la impartició', percent: '50.000', moment: 'phase_end', milestoneKey: 'teach', offsetDays: null },
    ])
    // The cards of the offer form: phases and plan in the list.
    const [item] = await listTemplates(admin)
    expect(item!.phases.map(p => p.title)).toEqual(['Preparació', 'Impartició', 'Tancament'])
    expect(item!.payments.map(p => p.percent)).toEqual(['50.000', '50.000'])
  })

  it('checks the chain and the plan: unknown or subtask predecessors, ranges, cycles, shares adding up to 100', async () => {
    const { admin } = await team()
    const issues = async (b: Partial<TemplateInput>) => {
      try { await createTemplate(admin, { ...SERVICE, ...b }); return [] }
      catch (e) { return ((e as { data: { issues?: { path: string, code: string }[], code: string } }).data.issues ?? [{ path: '', code: (e as { data: { code: string } }).data.code }]).map(i => `${i.path}:${i.code}`) }
    }
    expect(await issues({ tasks: [{ key: 'a', title: 'A', afterKey: 'zz', lagMinDays: 1 }] })).toEqual(['tasks.0.afterKey:invalid_after'])
    expect(await issues({ tasks: [{ key: 'a', title: 'A' }, { key: 'b', title: 'B', parentKey: 'a' }, { key: 'c', title: 'C', afterKey: 'b', lagMinDays: 1 }] })).toEqual(['tasks.2.afterKey:invalid_after'])
    expect(await issues({ tasks: [{ key: 'a', title: 'A', lagMinDays: 2 }] })).toEqual(['tasks.0.lagMinDays:after_required'])
    expect(await issues({ tasks: [{ key: 'a', title: 'A' }, { key: 'b', title: 'B', afterKey: 'a', lagMinDays: 5, lagMaxDays: 3 }] })).toEqual(['tasks.1.lagMaxDays:invalid_range'])
    expect(await issues({ tasks: [{ key: 'a', title: 'A', afterKey: 'b', lagMinDays: 1 }, { key: 'b', title: 'B', afterKey: 'a', lagMinDays: 1 }] })).toEqual([':dependency_cycle'])
    expect(await issues({ payments: [{ key: 'p', label: 'Tot', percent: '60', moment: 'on_win' }], tasks: [] })).toEqual(['payments:payment_plan_mismatch'])
    expect(await issues({ payments: [{ key: 'p', label: 'Tot', percent: '100', moment: 'phase_end' }], tasks: [] })).toEqual(['payments.0.milestoneKey:invalid_payment'])
    expect(await issues({ payments: [{ key: 'p', label: 'Tot', percent: '100', moment: 'date' }], tasks: [] })).toEqual(['payments.0.offsetDays:invalid_payment'])
    expect(await issues({ payments: [{ key: 'a', label: 'A', percent: '33.333', moment: 'on_win' }, { key: 'b', label: 'B', percent: '33.333', moment: 'project_end' }, { key: 'c', label: 'C', percent: '33.334', moment: 'date', offsetDays: 30 }], tasks: [] })).toEqual([])
    expect(await issues({ tasks: [{ key: 'a', title: 'A', paymentKey: 'nope' }] })).toEqual(['tasks.0.paymentKey:not_found'])
  })

  it('quote lines only with the accounting flag: never shown, never saved, kept when someone without it edits', async () => {
    const { admin, bo } = await team()
    const lines = [{ description: 'Hores de formació', quantity: '16', unit: 'hour' as const, unitPrice: '75.00' }]
    const t = await createTemplate(admin, { ...SERVICE, quoteLines: lines })
    expect(t.quoteLines).toEqual(lines)
    await setTemplateShared(admin, t.id, true)
    const seen = await getTemplate(await loadActor(bo.userId), t.id)
    expect('quoteLines' in seen).toBe(false)
    await expectFail(createTemplate(await loadActor(bo.userId), { ...SERVICE, quoteLines: lines }), 403, 'accounting_forbidden')
    // An admin without the flag edits: the lines stay.
    await getDb().update(internalMemberships).set({ canManageAccounting: false }).where(eq(internalMemberships.userId, admin.userId))
    const noFlag = await loadActor(admin.userId)
    await updateTemplate(noFlag, t.id, { ...SERVICE, name: 'Formació 2', version: seen.version })
    await getDb().update(internalMemberships).set({ canManageAccounting: true }).where(eq(internalMemberships.userId, admin.userId))
    expect((await getTemplate(await loadActor(admin.userId), t.id)).quoteLines).toEqual(lines)
  })

  it('a v0.23.0 template (no chain, no plan) reads as before, with empty defaults', async () => {
    const { admin } = await team()
    const t = await createTemplate(admin, { name: 'Web', milestones: [{ key: 'm', title: 'Fita', offsetDays: 7 }], tasks: [{ key: 't', title: 'Tasca', milestoneKey: 'm', dueOffsetDays: 3 }] })
    expect(t.milestones).toEqual([{ key: 'm', title: 'Fita', offsetDays: 7, tone: null }])
    expect(t.tasks[0]).toMatchObject({ afterKey: null, lagMinDays: null, lagMaxDays: null, parallel: false, paymentKey: null })
    expect(t.payments).toEqual([])
    expect(t.quoteLines).toBeNull()
  })

  it('the example «Formació» is created on request as a private template, once per Idempotency-Key', async () => {
    const { admin, bo } = await team()
    const a = await createExampleTemplate(admin, 'k1')
    const again = await createExampleTemplate(admin, 'k1')
    expect(again.id).toBe(a.id)
    expect(a).toMatchObject({ name: 'Formació', shared: false, roles: ['Formació'] })
    expect(a.tasks.map(t => t.title)).toEqual(['Validació de l\'índex', 'Elaboració del temari', 'Impartició', 'Certificats', 'Tancament'])
    expect(await listTemplates(await loadActor(bo.userId))).toEqual([])
  })
})

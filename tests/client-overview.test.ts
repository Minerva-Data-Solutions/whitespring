// v0.38.0 visual-redesign OR-12: the client record's header, tabs and stacks, computed on the server — stage path, next
// step and the others, offers «per preparar» · «obertes» · «tancades» with their payment plan (amounts only with
// finance), the projects with their progress, and billing totals only with the accounting flag.
import { beforeEach, describe, expect, it } from 'vitest'
import { routes } from '../server/contracts/routes'
import { createInvoice } from '../server/services/accounting/invoices'
import { issueInvoice } from '../server/services/accounting/issue'
import { createInvoicePayment } from '../server/services/accounting/payments'
import { createTaxRate } from '../server/services/accounting/taxes'
import { createArea, setAreaMember } from '../server/services/areas'
import { saveLegalEntity } from '../server/services/settings'
import { saveClient, saveContact } from '../server/services/clients'
import { moveStage } from '../server/services/pipeline/board'
import { getClientOverview } from '../server/services/pipeline/client-overview'
import { createStep, localNow } from '../server/services/pipeline/next-steps'
import { createPlanned, listPlanned, losePlanned, sendPlanned, winPlanned } from '../server/services/pipeline/planned-projects'
import { createProject } from '../server/services/projects'
import { createTask, updateTask } from '../server/services/tasks'
import { createExampleTemplate } from '../server/services/templates/example'
import { addDays } from '../shared/utils/tz'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function setup() {
  const admin = await makeUser('admin', 'Laia')
  const ana = await makeUser('member', 'Ana')
  const area = await createArea(admin, { name: 'Studio', kind: 'business', visibility: 'all' } as never)
  await setAreaMember(admin, area.id, ana.userId, true)
  const forn = await saveClient(admin, { name: 'Forn Sant Pere', locale: 'ca', status: 'active', salesOwnerId: admin.userId } as never)
  await saveContact(admin, forn.id, { name: 'Pere Vila', role: 'Gerent', phone: '600 123 456' })
  await saveContact(admin, forn.id, { name: 'Marta Serra', role: 'Administració' })
  const { date: today } = await localNow()
  return { admin, ana, area, forn, today }
}

describe('OR-12 the client overview', () => {
  it('header: owner, first contact, stage path with days, next step and how many more', async () => {
    const { admin, forn, today } = await setup()
    const m = await moveStage(admin, forn.id, { stage: 'talking', version: 1 })
    await moveStage(admin, forn.id, { stage: 'active', version: m.version })
    await createStep(admin, forn.id, { title: 'Enviar calendari', dueDate: addDays(today, 5) })
    await createStep(admin, forn.id, { title: 'Trucar al Pere', dueDate: today, dueTime: '12:30' })
    await createStep(admin, forn.id, { title: 'Sense hora', dueDate: today })
    const o = await getClientOverview(admin, forn.id)
    expect(o).toMatchObject({ stage: 'active', daysInStage: 0, salesOwner: { name: 'Laia' }, contact: { name: 'Pere Vila', role: 'Gerent', phone: '600 123 456' } })
    expect(o.path).toEqual([{ stage: 'prospect', state: 'done' }, { stage: 'talking', state: 'done' }, { stage: 'proposal_sent', state: 'done' }, { stage: 'active', state: 'current' }])
    expect(o.steps.map(s => s.title)).toEqual(['Trucar al Pere', 'Sense hora', 'Enviar calendari']) // the first is the next one
    const paused = await moveStage(admin, forn.id, { stage: 'on_hold', version: (await getClientOverview(admin, forn.id)).version })
    expect((await getClientOverview(admin, forn.id)).path).toEqual([{ stage: 'on_hold', state: 'current' }])
    void paused
  })

  it('offers in three stacks; the payment plan in % for everyone and amounts only with finance; tab counts', async () => {
    const { admin, ana, area, forn } = await setup()
    const tpl = await createExampleTemplate(admin)
    const open = await createPlanned(admin, forn.id, { name: 'Formació', templateId: tpl.id, estimatedAmount: '6400.00' })
    await sendPlanned(admin, open.id, { version: open.version })
    await createPlanned(admin, forn.id, { name: 'Fotografia' })
    const toPrep = await createPlanned(admin, forn.id, { name: 'Manteniment', templateId: tpl.id })
    await winPlanned(admin, toPrep.id, { version: toPrep.version, areaId: area.id, startDate: '2027-01-11' }, 'w-1')
    const lost = await createPlanned(admin, forn.id, { name: 'Nadal' })
    await losePlanned(admin, lost.id, { version: lost.version, lostReason: 'price', lostNote: 'Ho faran internament' })

    const o = await getClientOverview(admin, forn.id)
    expect(o.counts).toMatchObject({ openOffers: 2, toPrepare: 1, projects: 1 })
    expect(o.offers.map(x => [x.name, x.stack])).toEqual([['Manteniment', 'to_prepare'], ['Formació', 'open'], ['Fotografia', 'open'], ['Nadal', 'closed']])
    const formacio = o.offers.find(x => x.name === 'Formació')!
    expect(formacio.plan.map(p => [p.percent, p.moment])).toEqual([['50.000', 'on_win'], ['50.000', 'phase_end']])
    expect(formacio.plan.map(p => p.amount)).toEqual(['3200.00', '3200.00'])
    expect(o.offers.find(x => x.name === 'Manteniment')!.project).toMatchObject({ needsPreparation: true, payments: { received: 0, total: 2 } })
    expect(o.billing).toEqual([]) // admins have the accounting flag by default: nothing issued yet
    // Without finance: the plan in %, never an amount.
    const m = await getClientOverview(ana, forn.id)
    expect(m.offers.find(x => x.name === 'Formació')!.plan.every(p => !('amount' in p))).toBe(true)
    expect(m.offers.find(x => x.name === 'Formació')).not.toHaveProperty('estimatedAmount')
    expect(m).not.toHaveProperty('billing') // a member without the accounting flag
    expect(m.counts).not.toHaveProperty('overdueInvoices')
    await expectFail(getClientOverview({ ...ana, role: 'client' }, forn.id), 403, 'forbidden')
  })

  it('projects with progress (done of not cancelled, never hours), its origin and client documents to review; private ones never', async () => {
    const { admin, ana, area, forn } = await setup()
    const p = await createProject(admin, { areaId: area.id, name: 'Integració TPV', clientId: forn.id, ownerId: admin.userId })
    const t1 = await createTask(admin, p.id, { title: 'A' })
    await createTask(admin, p.id, { title: 'B' })
    const t3 = await createTask(admin, p.id, { title: 'C' })
    await updateTask(admin, t1.id, t1.version, { status: 'done' })
    await updateTask(admin, t3.id, t3.version, { status: 'cancelled' })
    const secret = await createArea(admin, { name: 'Privada', kind: 'business', visibility: 'members' } as never)
    await createProject(admin, { areaId: secret.id, name: 'Secret', clientId: forn.id, ownerId: admin.userId })
    const o = await getClientOverview(ana, forn.id)
    expect(o.projects).toEqual([expect.objectContaining({ name: 'Integració TPV', tasks: { done: 1, total: 2 }, offer: null, service: null, docsToReview: 0 })])
    expect(o.counts.projects).toBe(1)
  })

  it('an offer won into a private area: someone who does not see the project gets neither it nor its id', async () => {
    const { admin, ana, forn } = await setup()
    const secret = await createArea(admin, { name: 'Privada', kind: 'business', visibility: 'members' } as never)
    await setAreaMember(admin, secret.id, admin.userId, true)
    const offer = await createPlanned(admin, forn.id, { name: 'Projecte confidencial' })
    const won = await winPlanned(admin, offer.id, { version: offer.version, areaId: secret.id }, 'w-secret')
    expect(won.projectId).toBeTruthy()
    const mine = (await getClientOverview(admin, forn.id)).offers.find(x => x.name === 'Projecte confidencial')!
    expect(mine.projectId).toBe(won.projectId)
    const theirs = (await getClientOverview(ana, forn.id)).offers.find(x => x.name === 'Projecte confidencial')!
    expect(theirs).toMatchObject({ status: 'won', projectId: null, project: null })
    expect((await listPlanned(ana, forn.id)).find(x => x.id === offer.id)!.projectId).toBeNull()
  })
})

describe('OR-12 Facturació: what the client still owes, only with the accounting flag', () => {
  it('due and overdue per currency from issued invoices, less payments; drafts never; members without the flag see nothing', async () => {
    const { admin, ana, forn, today } = await setup()
    const entity = await saveLegalEntity(admin, { name: 'Minerva', legalName: 'Minerva SL', currency: 'EUR', taxId: 'L-1', addressLine1: 'Av. 1', postalCode: 'AD500', city: 'Andorra', country: 'AD', active: true })
    const vat = await createTaxRate(admin, entity.id, { name: 'Impost 10', percent: '10', isDefault: true })
    await saveClient(admin, { name: 'Forn Sant Pere', legalName: 'Forn SL', taxId: 'F-1', addressLine1: 'C. Major 1', postalCode: 'AD700', city: 'Escaldes', country: 'AD', locale: 'ca', status: 'active', salesOwnerId: admin.userId } as never, forn.id)
    const issue = async (issueDate: string, dueDate: string, base: string) => {
      const d = await createInvoice(admin, routes.createInvoice.body.parse({ legalEntityId: entity.id, clientId: forn.id, issueDate, dueDate, lines: [{ description: 'Feina', quantity: '1', unitPrice: base, taxRateId: vat.id }] }))
      return issueInvoice(admin, d.id, { version: d.version })
    }
    const late = await issue(addDays(today, -40), addDays(today, -10), '1000') // 1100, 300 paid → 800 overdue
    await createInvoicePayment(admin, late.id, routes.createInvoicePayment.body.parse({ amount: '300', paidOn: addDays(today, -5), method: 'transfer' }))
    await issue(addDays(today, -2), addDays(today, 20), '100') // 110 not due yet
    await createInvoice(admin, routes.createInvoice.body.parse({ legalEntityId: entity.id, clientId: forn.id, issueDate: today, lines: [{ description: 'Esborrany', quantity: '1', unitPrice: '999', taxRateId: vat.id }] }))

    const o = await getClientOverview(admin, forn.id)
    expect(o.billing).toEqual([{ currency: 'EUR', due: '110.00', dueCount: 1, nextDueDate: addDays(today, 20), overdue: '800.00', overdueCount: 1, oldestOverdueDate: addDays(today, -10) }])
    expect(o.counts.overdueInvoices).toBe(1)
    expect(await getClientOverview(ana, forn.id)).not.toHaveProperty('billing')
  })
})

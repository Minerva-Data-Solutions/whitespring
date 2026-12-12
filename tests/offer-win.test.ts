// v0.37.0 offer-to-project OR-4: an offer that sells a service, winning it with a start date (prepared now or later),
// «Prepara el projecte» afterwards, the project's origin, a quote made from the service and accepting it in the same
// step (product/specs/offer-to-project.md, B1, B2, B9).
import { asc, eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { internalMemberships, milestones, projectPayments, projects, projectTemplates, quoteMilestones, tasks } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
import { acceptQuote, sendQuote } from '../server/services/accounting/quote-actions'
import { createQuote, getQuote } from '../server/services/accounting/quotes'
import { createTaxRate } from '../server/services/accounting/taxes'
import { createArea, setAreaMember } from '../server/services/areas'
import { addHoliday, setSchedule } from '../server/services/capacity/availability'
import { getOrigin, prepareProject, previewOfferPlan } from '../server/services/chain'
import { saveClient } from '../server/services/clients'
import { getBoard } from '../server/services/pipeline/board'
import { createPlanned, listPlanned, winPlanned } from '../server/services/pipeline/planned-projects'
import { getProject } from '../server/services/projects'
import { saveLegalEntity } from '../server/services/settings'
import { createExampleTemplate, exampleTemplate } from '../server/services/templates/example'
import { updateTemplate } from '../server/services/templates/templates'
import { getToday } from '../server/services/today'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

const fiscal = { legalName: 'Minerva Data Solutions SL', taxId: 'L-123456-A', addressLine1: 'Av. Meritxell 1', postalCode: 'AD500', city: 'Andorra la Vella' }

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const laia = await makeUser('member', 'Laia')
  const area = await createArea(admin, { name: 'Formació', kind: 'business', visibility: 'all' } as never)
  await setSchedule(admin, { userId: null, validFrom: '2026-01-01', minutes: [480, 480, 480, 480, 480, 0, 0] } as never)
  await addHoliday(admin, { date: '2027-01-06', name: 'Reis' } as never)
  const tpl = await createExampleTemplate(admin)
  await setAreaMember(admin, area.id, laia.userId, true)
  const acme = await saveClient(admin, { name: 'Acme', legalName: 'Acme SA', taxId: 'A-700000-B', addressLine1: 'Carrer Major 3', postalCode: 'AD700', city: 'Escaldes', country: 'AD', locale: 'ca', status: 'active', billingEmail: 'f@acme.test', salesOwnerId: admin.userId } as never)
  const offer = await createPlanned(admin, acme.id, { name: 'Formació Acme', templateId: tpl.id })
  return { admin, laia, area, tpl, acme, offer }
}

describe('OR-4 an offer with a service', () => {
  it('names its service only for whoever sees the template; an archived or unseen one is refused; the board filters by it', async () => {
    const { admin, laia, tpl, acme, offer } = await setup()
    expect(offer).toMatchObject({ templateId: tpl.id, templateName: 'Formació' })
    // The template is the admin's private one: Laia sees the offer but not the service's name, and cannot choose it.
    expect((await listPlanned(laia, acme.id))[0]).toMatchObject({ templateId: tpl.id, templateName: null })
    await expectFail(createPlanned(laia, acme.id, { name: 'x', templateId: tpl.id }), 404, 'not_found')
    const other = await saveClient(admin, { name: 'Beta', locale: 'ca', status: 'active' })
    await createPlanned(admin, other.id, { name: 'Web' })
    const board = await getBoard(admin, { templateId: tpl.id })
    expect(board.stages.flatMap(s => s.clients.map(c => c.name))).toEqual(['Acme'])
  })

  it('winning needs a start date; later = a draft with phases and payments; preparing it makes it active with the chain', async () => {
    const { admin, laia, area, tpl, offer } = await setup()
    await expectFail(winPlanned(admin, offer.id, { version: offer.version, areaId: area.id }), 400, 'start_date_required')
    const won = await winPlanned(admin, offer.id, { version: offer.version, areaId: area.id, startDate: '2027-01-04' }, 'w-1')
    const p = await getProject(admin, won.projectId!)
    expect(p).toMatchObject({ status: 'draft', startDate: '2027-01-04', needsPreparation: true })
    expect(await getDb().select().from(tasks).where(eq(tasks.projectId, p.id))).toEqual([])
    const ms = await getDb().select().from(milestones).where(eq(milestones.projectId, p.id)).orderBy(asc(milestones.position))
    expect(ms.map(m => [m.title, m.tone])).toEqual([['Preparació', 'sky'], ['Impartició', 'sage'], ['Tancament', 'sand']])
    const pays = await getDb().select().from(projectPayments).where(eq(projectPayments.projectId, p.id)).orderBy(asc(projectPayments.position))
    expect(pays.map(x => [x.moment, x.status])).toEqual([['on_win', 'ready'], ['phase_end', 'pending']])
    // Its origin, and a line in the owner's «Necessita atenció» once the start is within 14 days.
    expect(await getOrigin(admin, p.id)).toMatchObject({ offer: { id: offer.id, status: 'won' }, client: { name: 'Acme' }, service: { id: tpl.id, name: 'Formació' }, needsPreparation: true, quotes: [] })
    expect((await getOrigin(laia, p.id))).not.toHaveProperty('quotes')
    const far = await getToday(admin, new Date('2026-12-01T09:00:00Z'))
    expect(far.attention.filter(a => a.kind === 'prepare_project')).toEqual([])
    const near = await getToday(admin, new Date('2026-12-28T09:00:00Z'))
    expect(near.attention.filter(a => a.kind === 'prepare_project')).toMatchObject([{ id: p.id, title: 'Formació Acme', severity: 'mid' }])

    // The preview writes nothing; preparing creates the tasks along the chain, reuses the phases and links the waits.
    const pv = await prepareProject(admin, p.id, { roles: { Formació: laia.userId }, preview: true })
    expect(pv.project).toBeNull()
    expect(pv.preview!.tasks.find(t => t.key === 'syllabus')).toMatchObject({ dueDate: '2027-01-14' })
    expect(await getDb().select().from(tasks).where(eq(tasks.projectId, p.id))).toEqual([])
    const done = await prepareProject(admin, p.id, { roles: { Formació: laia.userId }, milestones: exampleTemplate().milestones!.map((m, i) => (i === 0 ? { ...m, title: 'Preparació del curs' } : m)) }, 'prep-1')
    expect(done.project).toMatchObject({ status: 'active', needsPreparation: false })
    const ts = await getDb().select().from(tasks).where(eq(tasks.projectId, p.id))
    expect(ts).toHaveLength(5)
    const syllabus = ts.find(t => t.title === 'Elaboració del temari')!
    expect(syllabus).toMatchObject({ dueDate: '2027-01-14', assigneeId: laia.userId, paymentId: pays[0]!.id, milestoneId: ms[0]!.id })
    const after = await getDb().select().from(milestones).where(eq(milestones.projectId, p.id)).orderBy(asc(milestones.position))
    expect(after.map(m => m.id)).toEqual(ms.map(m => m.id))
    expect(after[0]!.title).toBe('Preparació del curs')
    await expectFail(prepareProject(admin, p.id, { roles: {} }), 409, 'already_prepared')
    // The same key replays the result instead of failing.
    expect((await prepareProject(admin, p.id, { roles: { Formació: laia.userId } }, 'prep-1')).project).toMatchObject({ needsPreparation: false })
    expect((await getToday(admin, new Date('2026-12-28T09:00:00Z'))).attention.filter(a => a.kind === 'prepare_project')).toEqual([])
  })

  it('preparing later finds each payment by its label and moment, not its position, if the service changed since winning', async () => {
    const { admin, laia, area, tpl, offer } = await setup()
    const won = await winPlanned(admin, offer.id, { version: offer.version, areaId: area.id, startDate: '2027-01-04' })
    const pays = await getDb().select().from(projectPayments).where(eq(projectPayments.projectId, won.projectId!)).orderBy(asc(projectPayments.position))
    // The service now lists its payments the other way round, and renames the one the closing task would wait for.
    const body = exampleTemplate()
    body.payments = [...body.payments!].reverse()
    body.tasks = [...body.tasks!, { key: 'extra', title: 'Extra', milestoneKey: 'close', paymentKey: 'end' }]
    await updateTemplate(admin, tpl.id, { ...body, version: tpl.version })
    const pv = await prepareProject(admin, won.projectId!, { roles: { Formació: laia.userId }, preview: true })
    expect(pv.warnings.filter(w => w.code === 'payment_wait_omitted')).toEqual([])
    await prepareProject(admin, won.projectId!, { roles: { Formació: laia.userId } })
    const ts = await getDb().select().from(tasks).where(eq(tasks.projectId, won.projectId!))
    expect(ts.find(t => t.title === 'Elaboració del temari')!.paymentId).toBe(pays[0]!.id) // «Inici», not the first one listed now
    expect(ts.find(t => t.title === 'Extra')!.paymentId).toBe(pays[1]!.id)
  })

  it('preparing later leaves out a wait for a payment the project does not have, and says so', async () => {
    const { admin, laia, area, tpl, offer } = await setup()
    const won = await winPlanned(admin, offer.id, { version: offer.version, areaId: area.id, startDate: '2027-01-04' })
    const body = exampleTemplate()
    body.payments = body.payments!.map(x => (x.key === 'start' ? { ...x, label: 'Bestreta' } : x))
    await updateTemplate(admin, tpl.id, { ...body, version: tpl.version })
    const pv = await prepareProject(admin, won.projectId!, { roles: { Formació: laia.userId }, preview: true })
    expect(pv.warnings).toContainEqual({ code: 'payment_wait_omitted', count: 1 })
    const done = await prepareProject(admin, won.projectId!, { roles: { Formació: laia.userId } })
    expect(done.warnings).toContainEqual({ code: 'payment_wait_omitted', count: 1 })
    const ts = await getDb().select().from(tasks).where(eq(tasks.projectId, won.projectId!))
    expect(ts.find(t => t.title === 'Elaboració del temari')!.paymentId).toBeNull()
  })

  it('«Prepara el projecte» before winning previews through the offer, even for someone who cannot see its service', async () => {
    const { admin, laia, area, tpl, offer } = await setup()
    await getDb().update(projectTemplates).set({ archivedAt: new Date() }).where(eq(projectTemplates.id, tpl.id)) // archived after it was chosen
    const pv = await previewOfferPlan(laia, offer.id, { areaId: area.id, startDate: '2027-01-04', roles: { Formació: laia.userId } })
    expect(pv.project).toBeNull()
    expect(pv.preview.tasks.find(t => t.key === 'syllabus')).toMatchObject({ dueDate: '2027-01-14', assigneeId: laia.userId })
    expect(await getDb().select().from(tasks)).toEqual([])
    const plain = await createPlanned(admin, offer.clientId, { name: 'Sense servei' })
    await expectFail(previewOfferPlan(admin, plain.id, { areaId: area.id, roles: {} }), 400, 'no_service')
    await winPlanned(admin, offer.id, { version: offer.version, areaId: area.id, startDate: '2027-01-04' })
    await expectFail(previewOfferPlan(admin, offer.id, { areaId: area.id, roles: {} }), 409, 'planned_project_closed')
  })

  it('prepared at once (`template` with edits) the project is born active with its tasks', async () => {
    const { admin, laia, area, tpl, offer } = await setup()
    const won = await winPlanned(admin, offer.id, { version: offer.version, areaId: area.id, startDate: '2027-01-04', template: { id: tpl.id, startDate: '2027-01-04', roles: { Formació: laia.userId } } })
    const [p] = await getDb().select().from(projects).where(eq(projects.id, won.projectId!))
    expect(p).toMatchObject({ status: 'active', needsPreparation: false, templateId: tpl.id })
    expect(await getDb().select().from(tasks).where(eq(tasks.projectId, p!.id))).toHaveLength(5)
  })
})

describe('OR-4 a quote from the service, accepted when winning', () => {
  async function world() {
    const s = await setup()
    const minerva = await saveLegalEntity(s.admin, { name: 'Minerva', currency: 'EUR', country: 'AD', active: true, ...fiscal })
    await createTaxRate(s.admin, minerva.id, { name: 'IGI', percent: '4.5', isDefault: true })
    await updateTemplate(s.admin, s.tpl.id, { ...exampleTemplate(), quoteLines: [{ description: 'Curs de 20 h', quantity: '20', unit: 'hour', unitPrice: '60' }], version: s.tpl.version })
    const q = await createQuote(s.admin, routes.createQuote.body.parse({ clientId: s.acme.id, plannedProjectId: s.offer.id, issueDate: '2026-12-11', lines: [], fromTemplate: true }))
    return { ...s, q }
  }

  it('the quote takes the service\'s lines and payment plan; accepting while winning links the payments to it', async () => {
    const { admin, area, offer, q } = await world()
    expect(q.lines.map(l => [l.description, l.quantity, l.unitPrice])).toEqual([['Curs de 20 h', '20.000', '60.00']])
    expect(q.plannedProject).toEqual({ id: offer.id, name: 'Formació Acme', withService: true }) // the accept dialog asks for the start date
    expect((await getDb().select().from(quoteMilestones).where(eq(quoteMilestones.quoteId, q.id)).orderBy(asc(quoteMilestones.position))).map(m => [m.label, m.percent]))
      .toEqual([['Inici', '50.000'], ['En acabar la impartició', '50.000']])
    const sent = await sendQuote(admin, q.id, routes.sendQuote.body.parse({ version: (await getQuote(admin, q.id)).version, sentManually: true }))
    const won = await winPlanned(admin, offer.id, { version: offer.version, areaId: area.id, startDate: '2027-01-04', acceptQuote: { id: q.id, version: sent.version } })
    expect((await getQuote(admin, q.id)).status).toBe('accepted')
    const pays = await getDb().select().from(projectPayments).where(eq(projectPayments.projectId, won.projectId!)).orderBy(asc(projectPayments.position))
    const qms = await getDb().select().from(quoteMilestones).where(eq(quoteMilestones.quoteId, q.id)).orderBy(asc(quoteMilestones.position))
    expect(pays.map(x => x.quoteMilestoneId)).toEqual(qms.map(m => m.id))
    expect((await getOrigin(admin, won.projectId!)).quotes).toMatchObject([{ id: q.id, status: 'accepted' }])
  })

  it('a quote from a service never takes its prices into another currency', async () => {
    const s = await setup()
    const minerva = await saveLegalEntity(s.admin, { name: 'Minerva', currency: 'EUR', country: 'AD', active: true, ...fiscal })
    await createTaxRate(s.admin, minerva.id, { name: 'IGI', percent: '4.5', isDefault: true })
    await updateTemplate(s.admin, s.tpl.id, { ...exampleTemplate(), quoteLines: [{ description: 'Curs de 20 h', quantity: '20', unit: 'hour', unitPrice: '60' }], version: s.tpl.version })
    await getDb().update(projectTemplates).set({ currency: 'USD' }).where(eq(projectTemplates.id, s.tpl.id))
    await expectFail(createQuote(s.admin, routes.createQuote.body.parse({ clientId: s.acme.id, plannedProjectId: s.offer.id, issueDate: '2026-12-11', lines: [], fromTemplate: true })), 400, 'currency_mismatch')
    const usd = await createQuote(s.admin, routes.createQuote.body.parse({ clientId: s.acme.id, plannedProjectId: s.offer.id, issueDate: '2026-12-11', currency: 'USD', lines: [], fromTemplate: true }))
    expect(usd.lines.map(l => l.unitPrice)).toEqual(['60.00'])
  })

  it('accepting the quote with `winPlanned` needs the start date of the service; without the flag the win cannot accept', async () => {
    const { admin, laia, area, offer, q } = await world()
    const sent = await sendQuote(admin, q.id, routes.sendQuote.body.parse({ version: (await getQuote(admin, q.id)).version, sentManually: true }))
    await expectFail(acceptQuote(admin, q.id, routes.acceptQuote.body.parse({ version: sent.version, winPlanned: true, areaId: area.id })), 400, 'start_date_required')
    await getDb().update(internalMemberships).set({ canViewFinance: true }).where(eq(internalMemberships.userId, laia.userId))
    const finance = await loadActor(laia.userId)
    await expectFail(winPlanned(finance, offer.id, { version: offer.version, areaId: area.id, startDate: '2027-01-04', acceptQuote: { id: q.id, version: sent.version } }), 403, 'accounting_forbidden')
    const done = await acceptQuote(admin, q.id, routes.acceptQuote.body.parse({ version: sent.version, winPlanned: true, areaId: area.id, startDate: '2027-01-04' }))
    expect(done.status).toBe('accepted')
    const [p] = await getDb().select().from(projects).where(eq(projects.clientId, offer.clientId))
    expect(p).toMatchObject({ startDate: '2027-01-04', needsPreparation: true })
    const pays = await getDb().select().from(projectPayments).where(eq(projectPayments.projectId, p!.id))
    expect(pays.every(x => x.quoteMilestoneId)).toBe(true)
  })
})

// v0.17.0 (month-close 02–05): what should be invoiced for a client × issuing company × currency in a month —
// computation, groups, blockers, the month's fixed amount, rebillable costs and the finance permission.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents, notifications, timeEntries } from '../server/database/schema'
import { firstWorkingDay, runMonthCloseNotices } from '../server/services/month-close-notices'
import { createArea, setAreaMember } from '../server/services/areas'
import { saveClient } from '../server/services/clients'
import { createHourlyRate, setBilling } from '../server/services/hourly'
import { closeDetailCsv, closeGroup, closeLinesCsv, groupDetail, listMonth, markSent, reopenClose, setFixedAmount, unmarkSent } from '../server/services/month-close'
import { routes } from '../server/contracts/routes'
import { reviseBudget } from '../server/services/budgets'
import { createProject, getProject, updateProject } from '../server/services/projects'
import { addDirectCost, deleteDirectCost, updateDirectCost } from '../server/services/rates'
import { saveLegalEntity, updateSettings } from '../server/services/settings'
import { moveProject } from '../server/services/project-move'
import { createTask } from '../server/services/tasks'
import { addWorkedTime, createEntry, deleteEntry, listEntries, startTimer, updateEntry } from '../server/services/time'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

type U = Awaited<ReturnType<typeof makeUser>>
const session = (actor: U, taskId: string, startIso: string, minutes: number) =>
  createEntry(actor, { taskId, startedAt: new Date(startIso), endedAt: new Date(new Date(startIso).getTime() + minutes * 60000) })

/** Acme with an hourly project (60 €/h, 15 min) and a fixed-price one (3,000 €), both issued by Minerva in EUR. */
async function world() {
  const admin = await makeUser('admin', 'Admin')
  const mia = await makeUser('member', 'Mia')
  const area = await createArea(admin, { name: 'Estudi', visibility: 'members' })
  await setAreaMember(admin, area.id, mia.userId, true)
  const acme = await saveClient(admin, { name: 'Acme' })
  const minerva = await saveLegalEntity(admin, { name: 'Minerva', currency: 'EUR' })
  const support = await createProject(admin, { areaId: area.id, clientId: acme.id, legalEntityId: minerva.id, name: 'Suport', status: 'active', contractType: 'hourly', billingIncrementMinutes: 15 })
  const web = await createProject(admin, { areaId: area.id, clientId: acme.id, legalEntityId: minerva.id, name: 'Web', status: 'active', agreedAmount: '3000.00' })
  const tickets = await createTask(admin, support.id, { title: 'Tiquets' })
  const design = await createTask(admin, web.id, { title: 'Disseny' })
  await createHourlyRate(admin, support.id, { hourlyAmount: '60.00', validFrom: '2026-01-01' })
  const key = { clientId: acme.id, legalEntityId: minerva.id, currency: 'EUR' }
  return { admin, mia, area, acme, minerva, support, web, tickets, design, key }
}

describe('month close: what should be invoiced (month-close 02)', () => {
  it('hours: billable sessions of the month, rounded per session and valued at the price of their day', async () => {
    const w = await world()
    await createHourlyRate(w.admin, w.support.id, { hourlyAmount: '80.00', validFrom: '2026-10-16' })
    await session(w.admin, w.tickets.id, '2026-10-05T08:00:00Z', 10) // 15 min × 60 = 15.00
    await session(w.mia, w.tickets.id, '2026-10-06T08:00:00Z', 50) // 60 min × 60 = 60.00
    await session(w.admin, w.tickets.id, '2026-10-20T08:00:00Z', 31) // 45 min × 80 = 60.00
    const off = await session(w.admin, w.tickets.id, '2026-10-21T08:00:00Z', 60)
    await getDb().update(timeEntries).set({ billable: false }).where(eq(timeEntries.id, off.id))
    await session(w.admin, w.tickets.id, '2026-10-31T23:30:00Z', 60) // 00:30 on 1 November in Madrid: November
    await session(w.admin, w.tickets.id, '2026-09-30T12:00:00Z', 60) // September
    const g = await groupDetail(w.admin, '2026-10', w.key)
    expect(g.status).toBe('draft')
    expect(g.hours.map(h => [h.project.name, h.hourlyAmount, h.sessions, h.billedSeconds, h.amount])).toEqual([
      ['Suport', '60.00', 2, 75 * 60, '75.00'],
      ['Suport', '80.00', 1, 45 * 60, '60.00'],
    ])
    expect(g.nonBillable).toEqual({ sessions: 1, seconds: 3600 })
    expect(g).toMatchObject({ total: '135.00', complete: true, blockers: [], client: { name: 'Acme' }, legalEntity: { name: 'Minerva' }, currency: 'EUR' })
  })

  it('without a price the line is incomplete and blocks closing, never 0', async () => {
    const w = await world()
    const p2 = await createProject(w.admin, { areaId: w.area.id, clientId: w.acme.id, legalEntityId: w.minerva.id, name: 'Manteniment', status: 'active', contractType: 'hourly' })
    const t2 = await createTask(w.admin, p2.id, { title: 'Revisió' })
    await session(w.admin, t2.id, '2026-10-05T08:00:00Z', 60)
    const g = await groupDetail(w.admin, '2026-10', w.key)
    expect(g.complete).toBe(false)
    expect(g.blockers).toEqual([{ code: 'unpriced', count: 1, projectId: p2.id, projectName: 'Manteniment' }])
    expect(g.hours).toEqual([])
  })

  it('fixed price: agreed, already sent and pending; the month\'s amount is set by a person with a reason', async () => {
    const w = await world()
    let g = await groupDetail(w.admin, '2026-10', w.key)
    expect(g.fixed).toEqual([{ project: { id: w.web.id, name: 'Web' }, agreed: '3000.00', sent: '0.00', pending: '3000.00', amount: null, reason: null }])
    await expectFail(setFixedAmount(w.admin, { month: '2026-10', projectId: w.web.id, amount: '1500.00' }), 400, 'reason_required')
    const set = await setFixedAmount(w.admin, { month: '2026-10', projectId: w.web.id, amount: '1500.00', reason: 'Primera meitat' })
    expect(set).toMatchObject({ month: '2026-10', amount: '1500.00', reason: 'Primera meitat', overPending: false })
    expect((await setFixedAmount(w.admin, { month: '2026-10', projectId: w.web.id, amount: '3500', reason: 'Extra pactat' })).overPending).toBe(true)
    g = await groupDetail(w.admin, '2026-10', w.key)
    expect(g.total).toBe('3500.00')
    await setFixedAmount(w.admin, { month: '2026-10', projectId: w.web.id, amount: null })
    expect((await groupDetail(w.admin, '2026-10', w.key)).total).toBe('0.00')
    await expectFail(setFixedAmount(w.admin, { month: '2026-10', projectId: w.support.id, amount: '10', reason: 'x' }), 400, 'not_fixed_price')
    const audits = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'month_close.fixed_amount'))
    expect(audits).toHaveLength(3)
  })

  it('fixed price without an agreed amount: pending is unknown, not 0', async () => {
    const w = await world()
    const p = await createProject(w.admin, { areaId: w.area.id, clientId: w.acme.id, legalEntityId: w.minerva.id, name: 'Auditoria', status: 'active' })
    const t = await createTask(w.admin, p.id, { title: 'Entrevistes' })
    await session(w.admin, t.id, '2026-10-05T08:00:00Z', 60)
    const line = (await groupDetail(w.admin, '2026-10', w.key)).fixed.find(f => f.project.id === p.id)!
    expect(line).toMatchObject({ agreed: null, pending: null, amount: null })
  })

  it('rebillable direct costs enter their month at cost; the rest do not', async () => {
    const w = await world()
    const lic = await addDirectCost(w.admin, w.web.id, { description: 'Llicències', amount: '120.00', currency: 'EUR', incurredOn: '2026-10-10', rebillable: true })
    await addDirectCost(w.admin, w.web.id, { description: 'Material intern', amount: '50.00', currency: 'EUR', incurredOn: '2026-10-11' })
    await addDirectCost(w.admin, w.web.id, { description: 'Hosting', amount: '30.00', currency: 'EUR', incurredOn: '2026-11-01', rebillable: true })
    let g = await groupDetail(w.admin, '2026-10', w.key)
    expect(g.costs).toEqual([{ project: { id: w.web.id, name: 'Web' }, id: lic.id, description: 'Llicències', incurredOn: '2026-10-10', amount: '120.00' }])
    expect(g.total).toBe('120.00')
    expect(await updateDirectCost(w.admin, w.web.id, lic.id, { rebillable: false })).toMatchObject({ rebillable: false })
    g = await groupDetail(w.admin, '2026-10', w.key)
    expect(g.costs).toEqual([])
  })

  it('one group per client × issuing company × currency; projects without a client are listed apart', async () => {
    const w = await world()
    const other = await saveLegalEntity(w.admin, { name: 'Minerva Labs', currency: 'USD' })
    const usd = await createProject(w.admin, { areaId: w.area.id, clientId: w.acme.id, legalEntityId: other.id, name: 'App', status: 'active', currency: 'USD', contractType: 'hourly' })
    const noEntity = await createProject(w.admin, { areaId: w.area.id, clientId: w.acme.id, name: 'Formació', status: 'active', contractType: 'hourly' })
    const internal = await createProject(w.admin, { areaId: w.area.id, name: 'Intern', status: 'active', contractType: 'hourly' })
    for (const [i, p] of [usd, noEntity, internal].entries()) {
      await createHourlyRate(w.admin, p.id, { hourlyAmount: '50.00', validFrom: '2026-01-01' })
      await session(w.admin, (await createTask(w.admin, p.id, { title: 'Feina' })).id, `2026-10-0${i + 1}T08:00:00Z`, 60)
    }
    await session(w.admin, w.tickets.id, '2026-10-07T10:00:00Z', 60)
    const m = await listMonth(w.admin, '2026-10')
    expect(m.groups.map(g => [g.client.name, g.legalEntity?.name ?? null, g.currency, g.total, g.status])).toEqual([
      ['Acme', null, 'EUR', '50.00', 'draft'],
      ['Acme', 'Minerva', 'EUR', '60.00', 'draft'],
      ['Acme', 'Minerva Labs', 'USD', '50.00', 'draft'],
    ])
    expect(m.withoutClient).toEqual([{ project: { id: internal.id, name: 'Intern' }, currency: 'EUR', billableSeconds: 3600, rebillableCosts: '0.00' }])
    expect((await groupDetail(w.admin, '2026-10', { clientId: w.acme.id, legalEntityId: null, currency: 'EUR' })).hours[0]!.project.name).toBe('Formació')
  })

  it('blockers: sessions to review, a timer running inside the month, and projects the caller cannot see', async () => {
    const w = await world()
    const s = await session(w.mia, w.tickets.id, '2026-10-05T08:00:00Z', 60)
    await getDb().update(timeEntries).set({ needsReview: true }).where(eq(timeEntries.id, s.id))
    await startTimer(w.mia, w.tickets.id)
    const month = new Date().toISOString().slice(0, 7) // the timer started now (this month)
    const hidden = await createArea(w.admin, { name: 'Privada', visibility: 'members' })
    const fin = await makeUser('member', 'Fina')
    await getDb().execute(`update internal_memberships set can_view_finance = true where user_id = '${fin.userId}'`)
    await setAreaMember(w.admin, w.area.id, fin.userId, true)
    const secret = await createProject(w.admin, { areaId: hidden.id, clientId: w.acme.id, legalEntityId: w.minerva.id, name: 'Secret', status: 'active', contractType: 'hourly' })
    await session(w.admin, (await createTask(w.admin, secret.id, { title: 'X' })).id, '2026-10-08T08:00:00Z', 60)

    const october = await groupDetail(w.admin, '2026-10', w.key)
    expect(october.blockers).toContainEqual({ code: 'needs_review', count: 1, userId: w.mia.userId, name: 'Mia', taskId: w.tickets.id, taskTitle: 'Tiquets' })
    const now = await groupDetail(w.admin, month, w.key)
    expect(now.blockers).toContainEqual({ code: 'timer_running', count: 1, userId: w.mia.userId, name: 'Mia', taskId: w.tickets.id, taskTitle: 'Tiquets' })

    // Fina has the finance permission but does not see «Privada»: she gets a count, never the project.
    const asFina = await loadAs(fin.userId)
    const g = await groupDetail(asFina, '2026-10', w.key)
    expect(g.blockers).toContainEqual({ code: 'hidden_projects', count: 1 })
    expect(JSON.stringify(g)).not.toContain('Secret')
    expect(g.complete).toBe(false)
  })

  it('finance permission only, and a valid month', async () => {
    const w = await world()
    await expectFail(listMonth(w.mia, '2026-10'), 403, 'finance_forbidden')
    await expectFail(groupDetail(w.mia, '2026-10', w.key), 403, 'finance_forbidden')
    await expectFail(setFixedAmount(w.mia, { month: '2026-10', projectId: w.web.id, amount: '1', reason: 'x' }), 403, 'finance_forbidden')
    await expectFail(updateDirectCost(w.mia, w.web.id, w.web.id, { rebillable: true }), 403, 'finance_forbidden')
    await expectFail(listMonth(w.admin, '2026-13'), 400, 'invalid_month')
    await expectFail(groupDetail(w.admin, '2026-10', { ...w.key, currency: 'USD' }), 404)
  })

  it('personal areas never enter a month close', async () => {
    const w = await world()
    const mine = (await getDb().execute<{ id: string }>(`select id from work_areas where kind = 'personal' and owner_user_id = '${w.admin.userId}'`)).rows[0]!
    const p = await createProject(w.admin, { areaId: mine.id, clientId: w.acme.id, legalEntityId: w.minerva.id, name: 'Meu', status: 'active', agreedAmount: '100.00' })
    await session(w.admin, (await createTask(w.admin, p.id, { title: 'Y' })).id, '2026-10-08T08:00:00Z', 60)
    const g = await groupDetail(w.admin, '2026-10', w.key)
    expect(g.fixed.map(f => f.project.name)).toEqual(['Web'])
  })
})

async function loadAs(userId: string) {
  const { loadActor } = await import('../server/services/access/actor')
  return loadActor(userId)
}

describe('closing, reopening and «sent» (month-close 03–04)', () => {
  /** October for Acme: 1 h of support, 1,500 € of the web project and a 120 € rebillable licence. */
  async function october() {
    const w = await world()
    const s = await session(w.mia, w.tickets.id, '2026-10-05T08:00:00Z', 60)
    await setFixedAmount(w.admin, { month: '2026-10', projectId: w.web.id, amount: '1500.00', reason: 'Primera meitat' })
    const lic = await addDirectCost(w.admin, w.web.id, { description: 'Llicències', amount: '120.00', currency: 'EUR', incurredOn: '2026-10-10', rebillable: true })
    const close = () => closeGroup(w.admin, { month: '2026-10', ...w.key })
    return { ...w, s, lic, close }
  }

  it('the preview writes nothing; closing freezes the lines and the audit says who and how much', async () => {
    const w = await october()
    const p = await closeGroup(w.admin, { month: '2026-10', ...w.key, preview: true })
    expect(p).toMatchObject({ status: 'draft', total: '1680.00', blockers: [] })
    expect((await listMonth(w.admin, '2026-10')).groups[0]!.status).toBe('draft')
    const g = await w.close()
    expect(g).toMatchObject({ status: 'closed', total: '1680.00', closedBy: { id: w.admin.userId, name: 'Admin' } })
    expect(g.hours.map(h => [h.project.name, h.hourlyAmount, h.billedSeconds, h.amount])).toEqual([['Suport', '60.00', 3600, '60.00']])
    expect(g.fixed.map(f => [f.project.name, f.amount, f.reason])).toEqual([['Web', '1500.00', 'Primera meitat']])
    expect(g.costs.map(c => [c.description, c.amount])).toEqual([['Llicències', '120.00']])
    const [a] = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'month_close.close'))
    expect(a!.changes).toMatchObject({ month: '2026-10', total: '1680.00', lines: 3 })
    await expectFail(w.close(), 409, 'already_closed')
  })

  it('a closed month does not change when a price, a cost or a budget changes later', async () => {
    const w = await october()
    await w.close()
    await reviseBudget(w.admin, w.web.id, { version: (await getProject(w.admin, w.web.id)).version, agreedAmount: '5000.00', reason: 'Ampliació' })
    const g = await groupDetail(w.admin, '2026-10', w.key)
    expect(g.total).toBe('1680.00')
    // November sees October's 1,500 € as already sent.
    const nov = await groupDetail(w.admin, '2026-11', w.key)
    expect(nov.fixed[0]).toMatchObject({ agreed: '5000.00', sent: '1500.00', pending: '3500.00' })
  })

  it('locks everything inside: sessions, costs, prices, rounding, the fixed amount and the project\'s group', async () => {
    const w = await october()
    await w.close()
    const lock = (p: Promise<unknown>) => expectFail(p, 409, 'period_locked')
    await lock(createEntry(w.mia, { taskId: w.tickets.id, startedAt: new Date('2026-10-12T08:00:00Z'), endedAt: new Date('2026-10-12T09:00:00Z') }))
    await lock(createEntry(w.mia, { taskId: w.design.id, startedAt: new Date('2026-10-12T08:00:00Z'), endedAt: new Date('2026-10-12T09:00:00Z') })) // non-billable work too
    await lock(updateEntry(w.mia, w.s.id, { note: 'Canvi' }))
    await lock(updateEntry(w.mia, w.s.id, { startedAt: new Date('2026-11-05T08:00:00Z'), endedAt: new Date('2026-11-05T09:00:00Z') })) // out of it
    await lock(deleteEntry(w.mia, w.s.id))
    await lock(addWorkedTime(w.mia, { taskId: w.tickets.id, rows: [{ date: '2026-10-20', minutes: 30 }] }))
    await lock(addDirectCost(w.admin, w.web.id, { description: 'Més', amount: '1.00', currency: 'EUR', incurredOn: '2026-10-20' }))
    await lock(updateDirectCost(w.admin, w.web.id, w.lic.id, { rebillable: false }))
    await lock(deleteDirectCost(w.admin, w.web.id, w.lic.id))
    await lock(setFixedAmount(w.admin, { month: '2026-10', projectId: w.web.id, amount: '1.00', reason: 'x' }))
    await lock(createHourlyRate(w.admin, w.support.id, { hourlyAmount: '70.00', validFrom: '2026-10-15' }))
    const support = await getProject(w.admin, w.support.id)
    await lock(setBilling(w.admin, w.support.id, { version: support.version, incrementMinutes: 30 }))
    const other = await saveClient(w.admin, { name: 'Beta' })
    await lock(updateProject(w.admin, w.support.id, support.version, { clientId: other.id }))
    // A session moved into the closed month from another project is refused too.
    const beta = await createProject(w.admin, { areaId: w.area.id, clientId: other.id, name: 'Beta web', status: 'active' })
    const bt = await createTask(w.admin, beta.id, { title: 'B' })
    const oct = await session(w.mia, bt.id, '2026-10-21T08:00:00Z', 30) // Beta's October is open
    await lock(updateEntry(w.mia, oct.id, { taskId: w.tickets.id }))
    // November is open; other clients are open.
    await session(w.mia, w.tickets.id, '2026-11-04T08:00:00Z', 30)
    await session(w.mia, bt.id, '2026-10-20T08:00:00Z', 30)
    // A new price from November is fine.
    await createHourlyRate(w.admin, w.support.id, { hourlyAmount: '70.00', validFrom: '2026-11-01', reason: 'Preu nou' })
  })

  it('sessions in a closed month say so (locked), without amounts', async () => {
    const w = await october()
    expect((await listEntries(w.mia, {}))[0]!.locked).toBe(false)
    await w.close()
    expect((await listEntries(w.mia, {}))[0]!.locked).toBe(true)
  })

  it('what stops closing: sessions to review, a running timer, unpriced sessions — with the reason', async () => {
    const w = await october()
    await getDb().update(timeEntries).set({ needsReview: true }).where(eq(timeEntries.id, w.s.id))
    await expectFail(w.close(), 409, 'close_blocked')
    const err = await w.close().catch((e: { data: { blockers: unknown[] } }) => e)
    expect((err as { data: { blockers: { code: string }[] } }).data.blockers.map(b => b.code)).toEqual(['needs_review'])
    await updateEntry(w.mia, w.s.id, { note: 'Revisada' }) // editing clears the review flag
    await w.close()
  })

  it('an empty group cannot be closed', async () => {
    const w = await world()
    await expectFail(closeGroup(w.admin, { month: '2026-10', ...w.key }), 400, 'empty_group')
  })

  it('reopening needs a reason, keeps the totals in the audit and lets the month change again', async () => {
    const w = await october()
    const g = await w.close()
    await expectFail(reopenClose(w.admin, g.id!, { version: g.version!, reason: ' ' }), 400, 'reason_required')
    const r = await reopenClose(w.admin, g.id!, { version: g.version!, reason: 'Faltava una sessió' })
    expect(r).toMatchObject({ status: 'draft', id: null, total: '1680.00' })
    const [a] = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'month_close.reopen'))
    expect(a!.changes).toMatchObject({ total: '1680.00', reason: 'Faltava una sessió' })
    await session(w.mia, w.tickets.id, '2026-10-12T08:00:00Z', 60)
    expect((await w.close()).total).toBe('1740.00')
  })

  it('«sent» with an optional external reference; it can be undone; a sent month must be unsent before reopening', async () => {
    const w = await october()
    let g = await w.close()
    g = await markSent(w.admin, g.id!, { version: g.version!, externalRef: 'FAC-2026-118', externalDate: '2026-11-03' })
    expect(g).toMatchObject({ status: 'sent', externalRef: 'FAC-2026-118', externalDate: '2026-11-03' })
    await expectFail(reopenClose(w.admin, g.id!, { version: g.version!, reason: 'x' }), 409, 'close_sent')
    await expectFail(markSent(w.admin, g.id!, { version: 1 }), 409, 'stale')
    g = await unmarkSent(w.admin, g.id!, { version: g.version! })
    expect(g).toMatchObject({ status: 'closed', externalRef: null, sentAt: null })
    await expectFail(unmarkSent(w.admin, g.id!, { version: g.version! }), 409, 'not_sent')
    // Still locked while closed.
    await expectFail(deleteEntry(w.mia, w.s.id), 409, 'period_locked')
  })

  it('concurrency: two closes give one close; an edit racing a close either counts or fails', async () => {
    const w = await october()
    const results = await Promise.allSettled([w.close(), w.close()])
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
    const g = await groupDetail(w.admin, '2026-10', w.key)
    await reopenClose(w.admin, g.id!, { version: g.version!, reason: 'Prova' })
    const [closed, added] = await Promise.allSettled([w.close(), session(w.mia, w.tickets.id, '2026-10-14T08:00:00Z', 60)])
    expect(closed.status).toBe('fulfilled')
    const total = (await groupDetail(w.admin, '2026-10', w.key)).total
    if (added.status === 'fulfilled') expect(total).toBe('1740.00')
    else expect(total).toBe('1680.00')
  })

  it('agents propose closing and «sent»; reopening is for people only', () => {
    expect(routes.closeMonthGroup.approval).toBe('finance')
    expect(routes.closeMonthGroup.approvalIf!({ preview: true })).toBe(false)
    expect(routes.reopenMonthClose.personOnly).toBe(true)
    expect(routes.markMonthCloseSent.approval).toBe('finance')
  })

  it('with Idempotency-Key a repeated close does nothing more', async () => {
    const w = await october()
    const a = await closeGroup(w.admin, { month: '2026-10', ...w.key }, 'k-1')
    const b = await closeGroup(w.admin, { month: '2026-10', ...w.key }, 'k-1')
    expect(b.id).toBe(a.id)
  })
})

describe('export (month-close 04)', () => {
  it('lines and detail CSV of a closed month; totals match; formulas neutralised; finance only', async () => {
    const w = await world()
    await session(w.mia, w.tickets.id, '2026-10-05T08:00:00Z', 50) // 60 min
    await session(w.admin, w.tickets.id, '2026-10-06T08:00:00Z', 10) // 15 min
    await setFixedAmount(w.admin, { month: '2026-10', projectId: w.web.id, amount: '1500.00', reason: '=Primera meitat' })
    await addDirectCost(w.admin, w.web.id, { description: 'Llicències', amount: '120.00', currency: 'EUR', incurredOn: '2026-10-10', rebillable: true })
    await expectFail(closeLinesCsv(w.admin, w.web.id), 404) // a draft has nothing to export
    const g = await closeGroup(w.admin, { month: '2026-10', ...w.key })
    const lines = (await closeLinesCsv(w.admin, g.id!)).replace('﻿', '').trim().split('\r\n')
    expect(lines).toEqual([
      'month,client,legal_entity,currency,project,kind,description,sessions,billed_hours,hourly_amount_net,amount_net',
      '2026-10,Acme,Minerva,EUR,Suport,hours,,2,1.25,60.00,75.00',
      '2026-10,Acme,Minerva,EUR,Web,fixed,\'=Primera meitat,,,,1500.00',
      '2026-10,Acme,Minerva,EUR,Web,cost,Llicències,,,,120.00',
    ])
    const detail = (await closeDetailCsv(w.admin, g.id!)).replace('﻿', '').trim().split('\r\n')
    expect(detail).toHaveLength(3)
    const amounts = detail.slice(1).map(r => r.split(',').at(-1))
    expect(amounts).toEqual(['60.00', '15.00'])
    expect(detail[1]).toContain('Suport,Tiquets,Mia,2026-10-05')
    await expectFail(closeLinesCsv(w.mia, g.id!), 403, 'finance_forbidden')
    await expectFail(closeDetailCsv(w.mia, g.id!), 403, 'finance_forbidden')
  })
})

describe('notices (month-close 05)', () => {
  it('the first working day from 08:00, once: groups to close to finance people, sessions to review to their owners', async () => {
    const w = await world()
    const s = await session(w.mia, w.tickets.id, '2026-10-05T08:00:00Z', 60)
    await getDb().update(timeEntries).set({ needsReview: true }).where(eq(timeEntries.id, s.id))
    expect(firstWorkingDay('2026-11')).toBe('2026-11-02') // 1 November 2026 is a Sunday
    expect(await runMonthCloseNotices(new Date('2026-11-01T10:00:00Z'))).toBe(0) // Sunday
    expect(await runMonthCloseNotices(new Date('2026-11-02T06:00:00Z'))).toBe(0) // 07:00 local, before 08:00
    expect(await runMonthCloseNotices(new Date('2026-11-02T08:00:00Z'))).toBe(2)
    expect(await runMonthCloseNotices(new Date('2026-11-03T08:00:00Z'))).toBe(0) // once per month
    const rows = await getDb().select().from(notifications).orderBy(notifications.kind)
    expect(rows.map(r => [r.kind, r.userId, r.title, r.path])).toEqual([
      ['month_close_due', w.admin.userId, 'octubre del 2026 (1)', '/finance?tab=close&month=2026-10'],
      ['month_close_review', w.mia.userId, 'octubre del 2026 (1)', '/time'],
    ])
    expect(rows.map(r => r.title).join(' ')).not.toMatch(/€|\d+[.,]\d{2}/) // never an amount
  })

  it('nothing to close, nothing said', async () => {
    await world()
    expect(await runMonthCloseNotices(new Date('2026-11-02T09:00:00Z'))).toBe(0)
  })
})

describe('judge round (v0.17.0): leaks, races and bypasses', () => {
  it('a closed month never shows the reason or cost texts of a project the reader cannot see', async () => {
    const w = await world()
    const hidden = await createArea(w.admin, { name: 'Privada', visibility: 'members' })
    const secret = await createProject(w.admin, { areaId: hidden.id, clientId: w.acme.id, legalEntityId: w.minerva.id, name: 'Secret', status: 'active', agreedAmount: '900.00' })
    await setFixedAmount(w.admin, { month: '2026-10', projectId: secret.id, amount: '300.00', reason: 'Fase confidencial' })
    await addDirectCost(w.admin, secret.id, { description: 'Proveïdor confidencial', amount: '50.00', currency: 'EUR', incurredOn: '2026-10-04', rebillable: true })
    const g = await closeGroup(w.admin, { month: '2026-10', ...w.key })
    const fin = await makeUser('member', 'Fina')
    await getDb().execute(`update internal_memberships set can_view_finance = true where user_id = '${fin.userId}'`)
    const asFina = await loadAs(fin.userId)
    const seen = JSON.stringify(await groupDetail(asFina, '2026-10', w.key)) + await closeLinesCsv(asFina, g.id!)
    expect(seen).not.toMatch(/Secret|confidencial/)
    expect(seen).toContain('300.00')
  })

  it('a price change racing a close either lands first (and is in the close) or fails', async () => {
    const w = await world()
    await session(w.mia, w.tickets.id, '2026-10-20T08:00:00Z', 60)
    const [closed, priced] = await Promise.allSettled([
      closeGroup(w.admin, { month: '2026-10', ...w.key }),
      createHourlyRate(w.admin, w.support.id, { hourlyAmount: '80.00', validFrom: '2026-10-15', reason: 'Preu nou' }),
    ])
    expect(closed.status).toBe('fulfilled')
    const g = await groupDetail(w.admin, '2026-10', w.key)
    expect(g.hours[0]!.hourlyAmount).toBe(priced.status === 'fulfilled' ? '80.00' : '60.00')
    if (priced.status === 'rejected') expect((priced.reason as { data: { code: string } }).data.code).toBe('period_locked')
  })

  it('moving a personal project with work into a company area whose month is closed is refused', async () => {
    const w = await world()
    await session(w.mia, w.tickets.id, '2026-10-05T08:00:00Z', 60)
    await closeGroup(w.admin, { month: '2026-10', ...w.key })
    const mine = (await getDb().execute<{ id: string }>(`select id from work_areas where kind = 'personal' and owner_user_id = '${w.admin.userId}'`)).rows[0]!
    const p = await createProject(w.admin, { areaId: mine.id, clientId: w.acme.id, legalEntityId: w.minerva.id, name: 'Meu', status: 'active' })
    await session(w.admin, (await createTask(w.admin, p.id, { title: 'Z' })).id, '2026-10-07T08:00:00Z', 60)
    await expectFail(moveProject(w.admin, p.id, { areaId: w.area.id, version: (await getProject(w.admin, p.id)).version }), 409, 'period_locked')
  })

  it('a project with sessions but no line of its own cannot leave a closed month either', async () => {
    const w = await world()
    await session(w.mia, w.tickets.id, '2026-10-05T08:00:00Z', 60)
    await session(w.mia, w.design.id, '2026-10-06T08:00:00Z', 60) // fixed price, no amount this month: no line
    await closeGroup(w.admin, { month: '2026-10', ...w.key })
    await expectFail(updateProject(w.admin, w.web.id, (await getProject(w.admin, w.web.id)).version, { clientId: null }), 409, 'period_locked')
  })

  it('changing the time zone afterwards moves nothing into or out of a closed month', async () => {
    const w = await world()
    const s = await session(w.mia, w.tickets.id, '2026-10-31T23:30:00Z', 60) // 00:30 on 1 November in Andorra
    await closeGroup(w.admin, { month: '2026-11', ...w.key })
    await updateSettings(w.admin, { timezone: 'UTC' })
    await expectFail(deleteEntry(w.mia, s.id), 409, 'period_locked')
    expect((await listEntries(w.mia, {})).find(e => e.id === s.id)!.locked).toBe(true)
    const g = await groupDetail(w.admin, '2026-11', w.key)
    const detail = (await closeDetailCsv(w.admin, g.id!)).trim().split('\r\n')
    expect(detail).toHaveLength(2) // the session is still November's
  })

  it('two sessions moved crosswise between two groups at once do not deadlock', async () => {
    const w = await world()
    const beta = await saveClient(w.admin, { name: 'Beta' })
    const bp = await createProject(w.admin, { areaId: w.area.id, clientId: beta.id, name: 'Beta', status: 'active' })
    const bt = await createTask(w.admin, bp.id, { title: 'B' })
    for (let i = 0; i < 5; i++) {
      const a = await session(w.mia, w.tickets.id, `2026-10-0${i + 1}T08:00:00Z`, 30)
      const b = await session(w.admin, bt.id, `2026-10-0${i + 1}T08:00:00Z`, 30)
      const r = await Promise.allSettled([updateEntry(w.mia, a.id, { taskId: bt.id }), updateEntry(w.admin, b.id, { taskId: w.tickets.id })])
      expect(r.map(x => x.status)).toEqual(['fulfilled', 'fulfilled'])
    }
  })

  it('a non-billable session to review stops the close too', async () => {
    const w = await world()
    await session(w.mia, w.tickets.id, '2026-10-05T08:00:00Z', 60)
    const other = await createProject(w.admin, { areaId: w.area.id, clientId: w.acme.id, legalEntityId: w.minerva.id, name: 'Intern Acme', status: 'active', contractType: 'hourly' })
    const s = await session(w.mia, (await createTask(w.admin, other.id, { title: 'Reunió' })).id, '2026-10-06T08:00:00Z', 60)
    await getDb().update(timeEntries).set({ billable: false, needsReview: true }).where(eq(timeEntries.id, s.id))
    await expectFail(closeGroup(w.admin, { month: '2026-10', ...w.key }), 409, 'close_blocked')
  })
})

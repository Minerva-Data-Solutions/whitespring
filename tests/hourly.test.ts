// us-diari OR-5: hourly service projects — price periods, per-session rounding, accrued amount and margin.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents, timeEntries } from '../server/database/schema'
import { createArea, setAreaMember } from '../server/services/areas'
import { projectFinance, financeOverview } from '../server/services/finance'
import { billedSeconds, createHourlyRate, hourlyImpact, listHourlyRates, setBilling, updateHourlyRate } from '../server/services/hourly'
import { createProject, updateProject } from '../server/services/projects'
import { createRate } from '../server/services/rates'
import { createTask } from '../server/services/tasks'
import { createEntry } from '../server/services/time'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

const at = (iso: string) => new Date(iso)
async function setup(increment: 1 | 6 | 15 | 30 = 15) {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  await setAreaMember(admin, area.id, ana.userId, true)
  const project = await createProject(admin, { areaId: area.id, name: 'Support', contractType: 'hourly', billingIncrementMinutes: increment })
  const task = await createTask(admin, project.id, { title: 'Tickets' })
  return { admin, ana, project, task }
}
const session = (actor: Awaited<ReturnType<typeof makeUser>>, taskId: string, startIso: string, minutes: number) =>
  createEntry(actor, { taskId, startedAt: at(startIso), endedAt: new Date(at(startIso).getTime() + minutes * 60000) })

describe('hourly service projects (us-diari 07)', () => {
  it('rounds up per session and values each one with the price in force on its local date', async () => {
    expect([billedSeconds(1, 15), billedSeconds(900, 15), billedSeconds(901, 6), billedSeconds(0, 30)]).toEqual([900, 900, 1080, 0])
    const { admin, project, task } = await setup(15)
    await createHourlyRate(admin, project.id, { hourlyAmount: '60.00', validFrom: '2026-01-01' })
    await session(admin, task.id, '2026-10-05T08:00:00Z', 10) // → 15 min × 60 = 15.00
    await session(admin, task.id, '2026-10-05T10:00:00Z', 50) // → 60 min = 60.00
    const nonBillable = await session(admin, task.id, '2026-10-05T12:00:00Z', 60)
    await getDb().update(timeEntries).set({ billable: false }).where(eq(timeEntries.id, nonBillable.id))
    // A new price from November does not touch October.
    await createHourlyRate(admin, project.id, { hourlyAmount: '80.00', validFrom: '2026-11-01' })
    await session(admin, task.id, '2026-11-02T08:00:00Z', 31) // → 45 min × 80 = 60.00
    const f = await projectFinance(admin, project.id)
    expect(f.contractType).toBe('hourly')
    expect(f.billing).toMatchObject({ incrementMinutes: 15, accrued: '135.00', billableSeconds: (10 + 50 + 31) * 60, billedSeconds: (15 + 60 + 45) * 60, unpriced: { sessions: 0, seconds: 0 } })
    expect((await listHourlyRates(admin, project.id)).map(r => [r.hourlyAmount, r.validFrom, r.validTo])).toEqual([['60.00', '2026-01-01', '2026-10-31'], ['80.00', '2026-11-01', null]])
  })

  it('without a price the session is unpriced, never 0; margin = accrued − cost and is marked incomplete', async () => {
    const { admin, project, task } = await setup(1)
    await createRate(admin, { userId: null, hourlyAmount: '30.00', currency: 'EUR', validFrom: '2026-01-01' })
    await session(admin, task.id, '2026-10-05T08:00:00Z', 60)
    let f = await projectFinance(admin, project.id)
    expect(f.billing).toMatchObject({ accrued: '0.00', unpriced: { sessions: 1, seconds: 3600 }, currentRate: null })
    expect(f.complete).toBe(false)
    await createHourlyRate(admin, project.id, { hourlyAmount: '50.00', validFrom: '2026-10-05', reason: 'Price agreed late' })
    f = await projectFinance(admin, project.id)
    expect(f).toMatchObject({ complete: true, margin: '20.00', effectiveHourlyRate: '50.00', labour: { cost: '30.00' } })
    const totals = (await financeOverview(admin)).totals.find(t => t.currency === 'EUR')!
    expect(totals).toMatchObject({ accruedAmount: '50.00', margin: '20.00', unknownAmounts: 0 })
  })

  it('a price or rounding change that revalues worked sessions needs a reason and is audited', async () => {
    const { admin, project, task } = await setup(15)
    const p1 = await createHourlyRate(admin, project.id, { hourlyAmount: '60.00', validFrom: '2026-01-01' })
    await session(admin, task.id, '2026-10-05T08:00:00Z', 10)
    expect(await hourlyImpact(admin, project.id, { price: { id: p1.id, hourlyAmount: '72.00' } })).toMatchObject({ sessions: 1, before: { EUR: '15.00' }, after: { EUR: '18.00' } })
    await expectFail(updateHourlyRate(admin, project.id, p1.id, { version: p1.version, hourlyAmount: '72.00' }), 409, 'retroactive_reason_required')
    await updateHourlyRate(admin, project.id, p1.id, { version: p1.version, hourlyAmount: '72.00', reason: 'Wrong price typed' })
    expect((await projectFinance(admin, project.id)).billing!.accrued).toBe('18.00')

    const v = project.version
    await expectFail(setBilling(admin, project.id, { version: v, incrementMinutes: 30 }), 409, 'retroactive_reason_required')
    await setBilling(admin, project.id, { version: v, incrementMinutes: 30, reason: 'Contract says half hours' })
    expect((await projectFinance(admin, project.id)).billing!.accrued).toBe('36.00')
    await expectFail(setBilling(admin, project.id, { version: v, incrementMinutes: 6 }), 409, 'stale')
    const actions = (await getDb().select().from(auditEvents).where(eq(auditEvents.resourceId, project.id))).map(a => a.action)
    expect(actions).toEqual(expect.arrayContaining(['hourly_rate.create', 'hourly_rate.retroactive_correction', 'project.billing_retroactive_correction']))
  })

  it('finance permission only; prices only for hourly projects; prices lock the currency', async () => {
    const { admin, ana, project } = await setup()
    await expectFail(listHourlyRates(ana, project.id), 403, 'finance_forbidden')
    await expectFail(createHourlyRate(ana, project.id, { hourlyAmount: '60.00', validFrom: '2026-01-01' }), 403, 'finance_forbidden')
    const area = await createArea(admin, { name: 'Other', visibility: 'members' })
    const fixed = await createProject(admin, { areaId: area.id, name: 'Fixed' })
    await expectFail(createHourlyRate(admin, fixed.id, { hourlyAmount: '60.00', validFrom: '2026-01-01' }), 409, 'not_hourly')
    expect((await projectFinance(admin, fixed.id)).billing).toBeNull()
    await createHourlyRate(admin, project.id, { hourlyAmount: '60.00', validFrom: '2026-01-01' })
    await expectFail(createHourlyRate(admin, project.id, { hourlyAmount: '70.00', validFrom: '2025-06-01', validTo: '2026-02-01' }), 409, 'rate_overlap')
    await expectFail(updateProject(admin, project.id, project.version, { currency: 'USD' }), 409, 'currency_locked')
  })
})

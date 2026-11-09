// v0.3.0 economia-i-portal: budget revisions, rates, costs, finance summary (product/specs/economia-i-portal.md).
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents, budgetRevisions, internalMemberships } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
import { createArea, setAreaMember } from '../server/services/areas'
import { listBudgetRevisions, reviseBudget, setInitialBudget } from '../server/services/budgets'
import { createProject, getProject } from '../server/services/projects'
import { projectHoursSummary } from '../server/services/reports'
import { createTask } from '../server/services/tasks'
import { createEntry } from '../server/services/time'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function setup() {
  const admin = await makeUser('admin', 'Admin') // admins get the finance permission by default
  const ana = await makeUser('member', 'Ana') // no finance permission
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  await setAreaMember(admin, area.id, ana.userId, true)
  const project = await createProject(admin, { areaId: area.id, name: 'Web', agreedAmount: '1000.00', budgetMinutes: 600 })
  return { admin, ana, area, project }
}

describe('OR-1 budget revisions (P9)', () => {
  it('a revision adds a new budget and keeps the initial one; the summary deviates from both', async () => {
    const { admin, project } = await setup()
    const task = await createTask(admin, project.id, { title: 'Build' })
    const past = new Date(Date.now() - 20 * 3600_000)
    await createEntry(admin, { taskId: task.id, startedAt: past, endedAt: new Date(past.getTime() + 12 * 3600_000) }) // 12 h

    const rev = await reviseBudget(admin, project.id, { version: project.version, agreedAmount: '1500.00', budgetMinutes: 900, effectiveDate: '2026-11-01', reason: 'Scope extended: blog' })
    expect(rev.revision).toBe(2)

    const p = await getProject(admin, project.id)
    expect(p.budget.initial).toMatchObject({ revision: 1, budgetMinutes: 600, agreedAmount: '1000.00' })
    expect(p.budget.current).toMatchObject({ revision: 2, budgetMinutes: 900, agreedAmount: '1500.00', effectiveDate: '2026-11-01' })

    const s = await projectHoursSummary(admin, project.id)
    expect(s.initialBudgetMinutes).toBe(600)
    expect(s.budgetMinutes).toBe(900)
    expect(s.deviationSeconds).toBe(12 * 3600 - 900 * 60) // vs current: -3 h
    expect(s.initialDeviationSeconds).toBe(12 * 3600 - 600 * 60) // vs initial: +2 h
    expect(s.revisions).toBe(2)

    const rows = await getDb().select().from(budgetRevisions).where(eq(budgetRevisions.projectId, project.id))
    expect(rows).toHaveLength(2) // the initial row is never edited or deleted
  })

  it('fields left out carry over from the current revision; unknown stays unknown', async () => {
    const { admin, project } = await setup()
    await reviseBudget(admin, project.id, { version: project.version, budgetMinutes: 720, reason: 'More hours' })
    const p = await getProject(admin, project.id)
    expect(p.budget.current).toMatchObject({ revision: 2, budgetMinutes: 720, agreedAmount: '1000.00' })
    await reviseBudget(admin, project.id, { version: p.version, budgetMinutes: null, reason: 'Hours no longer tracked' })
    const s = await projectHoursSummary(admin, project.id)
    expect(s.budgetMinutes).toBeNull()
    expect(s.deviationSeconds).toBeNull()
    expect(s.initialDeviationSeconds).toBe(-600 * 60)
  })

  it('needs the finance permission, a reason and the current version; it is audited and idempotent', async () => {
    const { admin, ana, project } = await setup()
    await expectFail(reviseBudget(ana, project.id, { version: project.version, budgetMinutes: 700, reason: 'x' }), 403, 'finance_forbidden')
    await expectFail(reviseBudget(admin, project.id, { version: project.version, budgetMinutes: 700, reason: '   ' }), 400, 'reason_required')
    await expectFail(reviseBudget(admin, project.id, { version: project.version + 5, budgetMinutes: 700, reason: 'x' }), 409, 'stale')

    const a = await reviseBudget(admin, project.id, { version: project.version, budgetMinutes: 700, reason: 'Retry-safe' }, 'key-1')
    const b = await reviseBudget(admin, project.id, { version: project.version, budgetMinutes: 700, reason: 'Retry-safe' }, 'key-1')
    expect(b.id).toBe(a.id)
    expect(await getDb().select().from(budgetRevisions).where(eq(budgetRevisions.projectId, project.id))).toHaveLength(2)

    const [e] = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'budget.revise'))
    expect(e).toMatchObject({ actorId: admin.userId, resourceType: 'project', resourceId: project.id })
    expect(JSON.stringify(e!.changes)).not.toContain('Retry-safe') // reasons are free text: not copied into the audit trail

    // Once revised, the initial budget is frozen.
    const p = await getProject(admin, project.id)
    await expectFail(setInitialBudget(admin, project.id, p.version, { budgetMinutes: 1 }), 409, 'budget_has_revisions')
  })

  it('the history hides amounts and reasons from people without the finance permission', async () => {
    const { admin, ana, project } = await setup()
    await reviseBudget(admin, project.id, { version: project.version, agreedAmount: '1200.00', budgetMinutes: 660, reason: 'Client asked for 2 more pages at 100 €' })
    const full = await listBudgetRevisions(admin, project.id)
    expect(full.map(r => [r.revision, r.agreedAmount, r.budgetMinutes])).toEqual([[1, '1000.00', 600], [2, '1200.00', 660]])
    expect(full[1]).toMatchObject({ reason: 'Client asked for 2 more pages at 100 €', createdByName: 'Admin' })

    const limited = await listBudgetRevisions(ana, project.id)
    expect(limited.map(r => [r.revision, r.budgetMinutes])).toEqual([[1, 600], [2, 660]])
    expect(JSON.stringify(limited)).not.toMatch(/agreedAmount|reason|1200|100 €/)

    const outsider = await makeUser('member', 'Out')
    await expectFail(listBudgetRevisions(outsider, project.id), 404, 'not_found')
  })

  it('an agent with the finance permission can revise through the same service', async () => {
    const { admin, area, project } = await setup()
    const { createAgent } = await import('../server/services/agents')
    const { agent } = await createAgent(admin, { name: 'Finance bot', scope: 'write', expiresInDays: 30 })
    await setAreaMember(admin, area.id, agent.id, true)
    await getDb().update(internalMemberships).set({ canViewFinance: true }).where(eq(internalMemberships.userId, agent.id))
    const bot = await loadActor(agent.id)
    const rev = await reviseBudget(bot, project.id, { version: project.version, budgetMinutes: 650, reason: 'Weekly sync' })
    expect(rev.revision).toBe(2)
  })
})

// ---------------------------------------------------------------------------------------------------------------------
// OR-2 cost rates and direct costs (P10, P11, P16, P23)
import { costRates } from '../server/database/schema'
import { addDirectCost, createRate, deleteDirectCost, listDirectCosts, listRates, rateImpact, resolveSessionCosts, updateRate } from '../server/services/rates'
import { updateProject } from '../server/services/projects'
import { costCents, fromCents, toCents } from '../shared/utils/money'

describe('money arithmetic', () => {
  it('uses integer cents, never floats, rounding half up', () => {
    expect(toCents('45.10')).toBe(4510n)
    expect(toCents('7')).toBe(700n)
    expect(fromCents(4510n)).toBe('45.10')
    expect(fromCents(-5n)).toBe('-0.05')
    expect(costCents(4510n, 3600)).toBe(4510n)
    expect(costCents(1000n, 60)).toBe(17n) // 16.67 → 17
    expect(costCents(1n, 1800)).toBe(1n) // 0.5 → 1
    expect(costCents(3333n, 1)).toBe(1n) // 0.925 → 1
  })
})

describe('OR-2 cost rates and direct costs', () => {
  // Sessions are dated by their local start date in the installation time zone (Europe/Andorra by default).
  async function workedOn(actor: Awaited<ReturnType<typeof makeUser>>, taskId: string, isoStart: string, hours: number) {
    const start = new Date(isoStart)
    return createEntry(actor, { taskId, startedAt: start, endedAt: new Date(start.getTime() + hours * 3600_000) })
  }
  async function costs() {
    const rows = await getDb().select().from(costRates)
    return rows
  }

  it('P10 a new period from a date without sessions after it changes no past cost and closes the previous one', async () => {
    const { admin, project } = await setup()
    const task = await createTask(admin, project.id, { title: 'Build' })
    await createRate(admin, { userId: admin.userId, hourlyAmount: '40.00', currency: 'EUR', validFrom: '2026-01-01' })
    const e = await workedOn(admin, task.id, '2026-10-05T08:00:00Z', 2)
    const before = await resolveSessionCosts([e.id])
    expect(before.get(e.id)).toMatchObject({ cents: 8000n, currency: 'EUR', general: false })

    const impact = await rateImpact(admin, { userId: admin.userId, hourlyAmount: '50.00', currency: 'EUR', validFrom: '2026-11-01' })
    expect(impact.sessions).toBe(0)
    await createRate(admin, { userId: admin.userId, hourlyAmount: '50.00', currency: 'EUR', validFrom: '2026-11-01' })
    expect((await resolveSessionCosts([e.id])).get(e.id)!.cents).toBe(8000n)
    const periods = (await listRates(admin)).filter(r => r.userId === admin.userId).map(r => [r.validFrom, r.validTo, r.hourlyAmount])
    expect(periods).toEqual([['2026-01-01', '2026-10-31', '40.00'], ['2026-11-01', null, '50.00']])
  })

  it('P11 a change that touches worked sessions needs a reason, shows its impact first and is audited', async () => {
    const { admin, ana, project } = await setup()
    const task = await createTask(admin, project.id, { title: 'Build' })
    const rate = await createRate(admin, { userId: admin.userId, hourlyAmount: '40.00', currency: 'EUR', validFrom: '2026-01-01' })
    await workedOn(admin, task.id, '2026-10-05T08:00:00Z', 2)
    await workedOn(admin, task.id, '2026-10-06T08:00:00Z', 1)

    const impact = await rateImpact(admin, { id: rate.id, hourlyAmount: '45.00' })
    expect(impact).toMatchObject({ sessions: 2, seconds: 3 * 3600, before: { EUR: '120.00' }, after: { EUR: '135.00' } })

    await expectFail(updateRate(admin, rate.id, { version: rate.version, hourlyAmount: '45.00' }), 409, 'retroactive_reason_required')
    await expectFail(updateRate(ana, rate.id, { version: rate.version, hourlyAmount: '45.00', reason: 'x' }), 403, 'finance_forbidden')
    await updateRate(admin, rate.id, { version: rate.version, hourlyAmount: '45.00', reason: 'Rate agreed in January, entered late' })

    const [e] = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'cost_rate.retroactive_correction'))
    expect(e!.changes).toMatchObject({ sessions: 2, before: { EUR: '120.00' }, after: { EUR: '135.00' }, reason: 'Rate agreed in January, entered late' })

    // A backdated new period is also retroactive.
    await expectFail(createRate(admin, { userId: admin.userId, hourlyAmount: '60.00', currency: 'EUR', validFrom: '2026-10-06' }), 409, 'retroactive_reason_required')
  })

  it('P16 overlapping periods of the same person are refused by the database; people and general rates are separate', async () => {
    const { admin, ana } = await setup()
    await createRate(admin, { userId: ana.userId, hourlyAmount: '30.00', currency: 'EUR', validFrom: '2026-01-01', validTo: '2026-06-30' })
    await createRate(admin, { userId: null, hourlyAmount: '35.00', currency: 'EUR', validFrom: '2026-01-01' }) // general: fine
    await createRate(admin, { userId: admin.userId, hourlyAmount: '50.00', currency: 'EUR', validFrom: '2026-01-01' }) // other person: fine
    await expectFail(createRate(admin, { userId: ana.userId, hourlyAmount: '31.00', currency: 'EUR', validFrom: '2026-03-01', validTo: '2026-04-01' }), 409, 'rate_overlap')
    await expectFail(createRate(admin, { userId: null, hourlyAmount: '36.00', currency: 'EUR', validFrom: '2026-02-01', validTo: '2026-02-10' }), 409, 'rate_overlap')
    // Even bypassing the service, the exclusion constraint holds.
    await expect(getDb().insert(costRates).values({ userId: ana.userId, hourlyAmount: '1.00', currency: 'EUR', validFrom: '2026-05-01', validTo: '2026-05-02', createdBy: admin.userId })).rejects.toThrow()
    expect((await costs()).length).toBe(3)
  })

  it('without a personal rate the general one applies (labelled); without any, the cost is unknown, never 0', async () => {
    const { admin, ana, project } = await setup()
    const task = await createTask(admin, project.id, { title: 'Build' })
    const unknown = await workedOn(ana, task.id, '2026-10-05T08:00:00Z', 1)
    expect((await resolveSessionCosts([unknown.id])).get(unknown.id)).toMatchObject({ cents: null, reason: 'no_rate' })
    // Valuing sessions that were unknown is also a retroactive change.
    await expectFail(createRate(admin, { userId: null, hourlyAmount: '30.00', currency: 'EUR', validFrom: '2026-01-01' }), 409, 'retroactive_reason_required')
    await createRate(admin, { userId: null, hourlyAmount: '30.00', currency: 'EUR', validFrom: '2026-01-01', reason: 'First general rate' })
    expect((await resolveSessionCosts([unknown.id])).get(unknown.id)).toMatchObject({ cents: 3000n, general: true })
    await createRate(admin, { userId: ana.userId, hourlyAmount: '25.00', currency: 'USD', validFrom: '2026-01-01', reason: 'Contractor billed in USD' })
    expect((await resolveSessionCosts([unknown.id])).get(unknown.id)).toMatchObject({ cents: null, reason: 'currency_mismatch' })
  })

  it('agents cannot hold rates; only finance people manage them', async () => {
    const { admin, ana } = await setup()
    const { createAgent } = await import('../server/services/agents')
    const { agent } = await createAgent(admin, { name: 'Bot', scope: 'read', expiresInDays: 1 })
    await expectFail(createRate(admin, { userId: agent.id, hourlyAmount: '1.00', currency: 'EUR', validFrom: '2026-01-01' }), 400, 'invalid_user')
    await expectFail(createRate(ana, { userId: null, hourlyAmount: '1.00', currency: 'EUR', validFrom: '2026-01-01' }), 403, 'finance_forbidden')
    await expectFail(listRates(ana), 403, 'finance_forbidden')
  })

  it('P23 direct costs are in the project currency, need the finance permission and lock the currency', async () => {
    const { admin, ana, project } = await setup()
    const c = await addDirectCost(admin, project.id, { description: 'Stock photos', amount: '120.50', currency: 'EUR', incurredOn: '2026-10-10' })
    await expectFail(addDirectCost(admin, project.id, { description: 'Hosting', amount: '10.00', currency: 'USD', incurredOn: '2026-10-10' }), 400, 'currency_mismatch')
    await expectFail(addDirectCost(ana, project.id, { description: 'x', amount: '1.00', currency: 'EUR', incurredOn: '2026-10-10' }), 403, 'finance_forbidden')
    await expectFail(listDirectCosts(ana, project.id), 403, 'finance_forbidden')
    expect((await listDirectCosts(admin, project.id)).map(x => [x.description, x.amount])).toEqual([['Stock photos', '120.50']])

    // A project with costs cannot silently change currency.
    const p = await getProject(admin, project.id)
    await expectFail(updateProject(admin, project.id, p.version, { currency: 'USD' }), 409, 'currency_locked')

    await deleteDirectCost(admin, project.id, c.id)
    expect(await listDirectCosts(admin, project.id)).toEqual([])
    const trail = await getDb().select().from(auditEvents).where(eq(auditEvents.resourceId, project.id))
    expect(trail.map(e => e.action)).toEqual(expect.arrayContaining(['direct_cost.create', 'direct_cost.delete']))
  })

  it('personal-area activity never enters costs or impact counts', async () => {
    const { admin } = await setup()
    const { listAreas } = await import('../server/services/areas')
    const personal = (await listAreas(admin)).find(a => a.kind === 'personal')!
    const own = await createProject(admin, { areaId: personal.id, name: 'Private' })
    const task = await createTask(admin, own.id, { title: 'Me' })
    const e = await workedOn(admin, task.id, '2026-10-05T08:00:00Z', 1)
    await createRate(admin, { userId: null, hourlyAmount: '30.00', currency: 'EUR', validFrom: '2026-11-01' })
    expect((await rateImpact(admin, { userId: null, hourlyAmount: '30.00', currency: 'EUR', validFrom: '2026-01-01', validTo: '2026-10-31' })).sessions).toBe(0)
    expect((await resolveSessionCosts([e.id])).get(e.id)).toMatchObject({ cents: null, reason: 'personal' })
  })
})

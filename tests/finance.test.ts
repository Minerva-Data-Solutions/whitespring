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

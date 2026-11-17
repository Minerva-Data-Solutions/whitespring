// v0.10.0 OR-4 (clients-pipeline 05): planned projects — states, amounts only with the finance permission, exact sums
// per currency, and winning one as a real project with its initial budget.
import { and, eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents, budgetRevisions, clientAccounts, projects } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createAgent } from '../server/services/agents'
import { createArea, setAreaMember } from '../server/services/areas'
import { inviteClientUser } from '../server/services/client-access'
import { saveClient } from '../server/services/clients'
import { acceptInvitation } from '../server/services/invitations'
import { getBoard, getCard, pipelineCsv, updateSales } from '../server/services/pipeline/board'
import { archivePlanned, createPlanned, listPlanned, losePlanned, sendPlanned, sumValues, updatePlanned, winPlanned } from '../server/services/pipeline/planned-projects'
import { portalMe } from '../server/services/client-access'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function setup() {
  const admin = await makeUser('admin', 'Admin') // admins see amounts
  const ana = await makeUser('member', 'Ana') // members do not
  const bot = await createAgent(admin, { name: 'Ajudant', scope: 'write', expiresInDays: null })
  const agent: Actor = { ...(await loadActor(bot.agent.id)), tokenId: bot.id, scope: 'write' }
  const acme = await saveClient(ana, { name: 'Acme', locale: 'ca', status: 'active' })
  const area = await createArea(admin, { name: 'Estudi', visibility: 'members' })
  await setAreaMember(admin, area.id, ana.userId, true)
  await setAreaMember(admin, area.id, admin.userId, true)
  return { admin, ana, agent, acme, area }
}

describe('planned projects (clients-pipeline OR-4)', () => {
  it('the amount exists only for the finance permission: never returned, accepted or exported without it', async () => {
    const { admin, ana, acme } = await setup()
    expect(admin.canViewFinance).toBe(true)
    expect(ana.canViewFinance).toBeFalsy()
    const p = await createPlanned(admin, acme.id, { name: 'Botiga', estimatedAmount: '1000', estimatedMinutes: 600 })
    expect(p).toMatchObject({ status: 'idea', estimatedAmount: '1000.00', currency: 'EUR', estimatedMinutes: 600 })
    const seen = (await listPlanned(ana, acme.id))[0]!
    expect(seen).not.toHaveProperty('estimatedAmount')
    expect(JSON.stringify(seen)).not.toContain('1000')
    await expectFail(createPlanned(ana, acme.id, { name: 'x', estimatedAmount: '5' }), 403, 'finance_forbidden')
    await expectFail(updatePlanned(ana, p.id, { version: p.version, estimatedAmount: null }), 403, 'finance_forbidden')
    await expectFail(updatePlanned(ana, p.id, { version: p.version, currency: 'USD' }), 403, 'finance_forbidden')
    const edited = await updatePlanned(ana, p.id, { version: p.version, name: 'Botiga en línia', expectedOn: '2026-12-01' })
    expect(edited).toMatchObject({ name: 'Botiga en línia', expectedOn: '2026-12-01', version: 2 })
    const board = JSON.stringify(await getBoard(ana))
    expect(board).not.toContain('1000')
    expect(board).not.toContain('plannedValue')
    expect(await pipelineCsv(ana)).not.toContain('planned_value')
    expect(await pipelineCsv(admin)).toContain('1000.00 EUR')
    const upd = await updatePlanned(admin, p.id, { version: 2, estimatedAmount: '1200.50' })
    const trail = await getDb().select().from(auditEvents).where(and(eq(auditEvents.resourceId, p.id), eq(auditEvents.action, 'planned_project.update')))
    expect(trail.map(t => t.changes)).toContainEqual(expect.objectContaining({ estimatedAmount: { from: '1000.00', to: '1200.50' } }))
    expect(upd.estimatedAmount).toBe('1200.50')
  })

  it('sums per currency, exact, with «N without amount» apart; only open ones count', async () => {
    expect(sumValues([{ estimatedAmount: '0.10', currency: 'EUR' }, { estimatedAmount: '0.20', currency: 'EUR' }, { estimatedAmount: null, currency: 'EUR' }, { estimatedAmount: '5.00', currency: 'USD' }]))
      .toEqual({ totals: [{ currency: 'EUR', amount: '0.30' }, { currency: 'USD', amount: '5.00' }], withoutAmount: 1 })
    expect(sumValues([])).toEqual({ totals: [], withoutAmount: 0 })
    const { admin, acme } = await setup()
    const other = await saveClient(admin, { name: 'Globex', locale: 'ca', status: 'active' })
    await createPlanned(admin, acme.id, { name: 'A', estimatedAmount: '999999999999.99' })
    await createPlanned(admin, acme.id, { name: 'B', estimatedAmount: '0.01' })
    await createPlanned(admin, other.id, { name: 'C' })
    const dollars = await createPlanned(admin, other.id, { name: 'D', estimatedAmount: '10', currency: 'USD' })
    const gone = await createPlanned(admin, other.id, { name: 'E', estimatedAmount: '7' })
    await losePlanned(admin, gone.id, { version: gone.version, lostReason: 'timing' })
    const old = await createPlanned(admin, other.id, { name: 'F', estimatedAmount: '3' })
    await archivePlanned(admin, old.id, { version: old.version })
    const col = (await getBoard(admin)).stages[0]!
    expect(col.value).toEqual({ totals: [{ currency: 'EUR', amount: '1000000000000.00' }, { currency: 'USD', amount: '10.00' }], withoutAmount: 1 })
    expect(col.clients.find(c => c.name === 'Globex')).toMatchObject({ openPlanned: 2, plannedValue: { totals: [{ currency: 'USD', amount: '10.00' }], withoutAmount: 1 } })
    expect(dollars.currency).toBe('USD')
  })

  it('sent records the date and never moves the client; lost needs a reason; closed ones stay closed', async () => {
    const { ana, acme } = await setup()
    const p = await createPlanned(ana, acme.id, { name: 'Web' })
    const sent = await sendPlanned(ana, p.id, { version: p.version })
    expect(sent.status).toBe('sent')
    expect(sent.sentOn).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect((await getCard(ana, acme.id)).stage).toBe('prospect')
    await expectFail(losePlanned(ana, p.id, { version: sent.version }), 400, 'lost_reason_required')
    const lost = await losePlanned(ana, p.id, { version: sent.version, lostReason: 'competitor', lostNote: 'Més barat' })
    expect(lost).toMatchObject({ status: 'lost', lostReason: 'competitor', lostNote: 'Més barat' })
    await expectFail(sendPlanned(ana, p.id, { version: lost.version }), 409, 'planned_project_closed')
    await expectFail(updatePlanned(ana, p.id, { version: lost.version, name: 'x' }), 409, 'planned_project_closed')
    await expectFail(updatePlanned(ana, (await createPlanned(ana, acme.id, { name: 'Y' })).id, { version: 9, name: 'x' }), 409, 'stale')
  })

  it('won: a draft project with the estimate as its initial budget, the client becomes active, once', async () => {
    const { admin, ana, acme, area } = await setup()
    await updateSales(ana, acme.id, { salesOwnerId: ana.userId, version: 1 })
    const p = await createPlanned(admin, acme.id, { name: 'Botiga', description: 'Fase 1', estimatedAmount: '1000', estimatedMinutes: 600 })
    const won = await winPlanned(admin, p.id, { version: p.version, areaId: area.id }, 'key-1')
    expect(won.status).toBe('won')
    const [proj] = await getDb().select().from(projects).where(eq(projects.id, won.projectId!))
    expect(proj).toMatchObject({ name: 'Botiga', description: 'Fase 1', status: 'draft', clientId: acme.id, ownerId: ana.userId, areaId: area.id, currency: 'EUR' })
    const [budget] = await getDb().select().from(budgetRevisions).where(eq(budgetRevisions.projectId, proj!.id))
    expect(budget).toMatchObject({ revision: 1, agreedAmount: '1000.00', budgetMinutes: 600, reason: 'initial' })
    const card = await getCard(ana, acme.id)
    expect(card.stage).toBe('active')
    // repeating (same key, or a new call once won) returns the same project
    expect((await winPlanned(admin, p.id, { version: p.version, areaId: area.id }, 'key-1')).projectId).toBe(proj!.id)
    expect((await winPlanned(admin, p.id, { version: won.version, areaId: area.id })).projectId).toBe(proj!.id)
    expect((await getDb().select().from(projects).where(eq(projects.clientId, acme.id))).length).toBe(1)
    const stage = await getDb().select().from(auditEvents).where(and(eq(auditEvents.resourceId, acme.id), eq(auditEvents.action, 'client.stage')))
    expect(stage.at(-1)!.changes).toMatchObject({ from: 'prospect', to: 'active', plannedProjectId: p.id })
  })

  it('without the finance permission it converts with the amount unknown; an unusable area rolls everything back', async () => {
    const { admin, ana, agent, acme, area } = await setup()
    const p = await createPlanned(admin, acme.id, { name: 'App', estimatedAmount: '500', estimatedMinutes: 120 })
    const hidden = await createArea(admin, { name: 'Oculta', visibility: 'members' })
    await expectFail(winPlanned(ana, p.id, { version: p.version, areaId: hidden.id }), 400, 'invalid_area')
    expect((await listPlanned(ana, acme.id))[0]!.status).toBe('idea')
    expect((await getCard(ana, acme.id)).stage).toBe('prospect')
    expect(await getDb().select().from(projects)).toEqual([])
    const won = await winPlanned(ana, p.id, { version: p.version, areaId: area.id })
    const [budget] = await getDb().select().from(budgetRevisions).where(eq(budgetRevisions.projectId, won.projectId!))
    expect(budget).toMatchObject({ agreedAmount: null, budgetMinutes: 120 }) // unknown, never 0
    // an agent writes directly (without amounts) and needs an owner to convert
    const q = await createPlanned(agent, acme.id, { name: 'Manteniment' })
    await expectFail(winPlanned(agent, q.id, { version: q.version, areaId: area.id }), 400, 'validation_error')
    await expectFail(createPlanned(agent, acme.id, { name: 'x', estimatedAmount: '1' }), 403, 'finance_forbidden')
    const [c] = await getDb().select({ version: clientAccounts.version }).from(clientAccounts).where(eq(clientAccounts.id, acme.id))
    expect(c!.version).toBeGreaterThan(1)
  })

  it('client users never reach planned projects, and the portal shows none of it', async () => {
    const { admin, acme } = await setup()
    await createPlanned(admin, acme.id, { name: 'Secret', estimatedAmount: '42' })
    const { token } = await inviteClientUser(admin, acme.id, { allProjects: true })
    const carla = await loadActor((await acceptInvitation({ token, name: 'Carla', email: 'carla@acme.test', password: 'a-long-password-1' })).userId!)
    await expectFail(listPlanned(carla, acme.id), 403)
    await expectFail(createPlanned(carla, acme.id, { name: 'x' }), 403)
    expect(JSON.stringify(await portalMe(carla))).not.toContain('Secret')
  })
})

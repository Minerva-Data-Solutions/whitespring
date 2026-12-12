// v0.10.0 OR-1 (clients-pipeline): the client board, stage moves, sales fields, existing clients' placement.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { and, eq, sql } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents, clientAccounts } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createAgent } from '../server/services/agents'
import { createArea, setAreaMember } from '../server/services/areas'
import { inviteClientUser, portalMe } from '../server/services/client-access'
import { saveClient } from '../server/services/clients'
import { acceptInvitation } from '../server/services/invitations'
import { getBoard, moveStage, pipelineCsv, updateSales } from '../server/services/pipeline/board'
import { portalProjects } from '../server/services/portal'
import { createProject, getProject, updateProject } from '../server/services/projects'
import { setProjectPortal } from '../server/services/publishing'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  await setAreaMember(admin, area.id, ana.userId, true)
  const bot = await createAgent(admin, { name: 'Ajudant', scope: 'write', expiresInDays: null })
  const agent: Actor = { ...(await loadActor(bot.agent.id)), tokenId: bot.id, scope: 'write' }
  return { admin, ana, area, agent, botId: bot.agent.id }
}
const stageOf = async (actor: Actor, id: string) => (await getBoard(actor, { includeInactive: true })).stages.find(s => s.clients.some(c => c.id === id))!.stage
const versionOf = async (id: string) => (await getDb().select({ v: clientAccounts.version }).from(clientAccounts).where(eq(clientAccounts.id, id)))[0]!.v

describe('client board (clients-pipeline OR-1)', () => {
  it('six stages in order; new clients are prospects; inactive ones only when asked; open projects counted only if visible', async () => {
    const { admin, ana, area } = await setup()
    const acme = await saveClient(ana, { name: 'Acme', locale: 'ca', status: 'active' })
    const old = await saveClient(ana, { name: 'Antic', locale: 'ca', status: 'inactive' })
    expect(acme).toMatchObject({ stage: 'prospect', salesOwnerId: null, version: 1 })
    await createProject(admin, { areaId: area.id, name: 'Web', clientId: acme.id, ownerId: ana.userId })
    const secret = await createArea(admin, { name: 'Privada', visibility: 'members' })
    await createProject(admin, { areaId: secret.id, name: 'Secret', clientId: acme.id, ownerId: admin.userId })
    const board = await getBoard(ana)
    expect(board.stages.map(s => s.stage)).toEqual(['prospect', 'talking', 'proposal_sent', 'active', 'on_hold', 'lost'])
    expect(board.stages[0]!.clients.map(c => [c.name, c.openProjects, c.daysInStage])).toEqual([['Acme', 1, 0]]) // the private one is not counted
    expect(board.stages.flatMap(s => s.clients).map(c => c.name)).not.toContain('Antic')
    expect((await getBoard(ana, { includeInactive: true })).stages[0]!.clients.map(c => c.name).sort()).toEqual(['Acme', 'Antic'])
    void old
  })

  it('moving: Lost needs a reason, leaving Lost clears it, every move is audited, optimistic version', async () => {
    const { ana } = await setup()
    const c = await saveClient(ana, { name: 'Acme', locale: 'ca', status: 'active' })
    await expectFail(moveStage(ana, c.id, { stage: 'lost', version: 1 }), 400, 'lost_reason_required')
    const m1 = await moveStage(ana, c.id, { stage: 'talking', version: 1 })
    expect(m1).toMatchObject({ stage: 'talking', version: 2 })
    await expectFail(moveStage(ana, c.id, { stage: 'proposal_sent', version: 1 }), 409, 'stale')
    const lost = await moveStage(ana, c.id, { stage: 'lost', lostReason: 'competitor', lostNote: 'Han triat una agència local', version: 2 })
    expect(lost).toMatchObject({ stage: 'lost', lostReason: 'competitor' })
    const back = await moveStage(ana, c.id, { stage: 'talking', version: 3 })
    expect(back).toMatchObject({ stage: 'talking', lostReason: null })
    const [row] = await getDb().select().from(clientAccounts).where(eq(clientAccounts.id, c.id))
    expect(row).toMatchObject({ lostReason: null, lostNote: null })
    const trail = await getDb().select().from(auditEvents).where(and(eq(auditEvents.resourceId, c.id), eq(auditEvents.action, 'client.stage'))).orderBy(auditEvents.at)
    // `since` (v0.38.0): when the stage left began, for «Desfés».
    const since = expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/)
    expect(trail.map(a => a.changes)).toEqual([
      { from: 'prospect', to: 'talking', since },
      { from: 'talking', to: 'lost', reason: 'competitor', withNote: true, since },
      { from: 'lost', to: 'talking', since },
    ])
  })

  it('agents move clients directly (audited as themselves); client users never reach the board', async () => {
    const { admin, ana, area, agent } = await setup()
    const c = await saveClient(ana, { name: 'Acme', locale: 'ca', status: 'active' })
    await moveStage(agent, c.id, { stage: 'talking', version: 1 })
    expect(await stageOf(ana, c.id)).toBe('talking')
    const [ev] = await getDb().select().from(auditEvents).where(and(eq(auditEvents.resourceId, c.id), eq(auditEvents.action, 'client.stage')))
    expect(ev!.actorId).toBe(agent.userId)
    // A client user of Acme: no board, no moves, and the portal shows nothing commercial.
    const p = await createProject(admin, { areaId: area.id, name: 'Web', clientId: c.id, ownerId: ana.userId })
    await setProjectPortal(admin, p.id, { version: (await getProject(admin, p.id)).version, enabled: true })
    const { token } = await inviteClientUser(admin, c.id, { allProjects: true })
    const carla = await loadActor((await acceptInvitation({ token, name: 'Carla', email: 'carla@acme.test', password: 'a-long-password-1' })).userId!)
    await expectFail(getBoard(carla), 403)
    await expectFail(moveStage(carla, c.id, { stage: 'active', version: 2 }), 403)
    const seen = JSON.stringify([await portalMe(carla), await portalProjects(carla)])
    for (const word of ['talking', 'stage', 'salesOwner', 'lostReason']) expect(seen).not.toContain(word)
  })

  it('sales fields: the owner is an active person (never an agent), the website a link', async () => {
    const { ana, agent, botId } = await setup()
    const c = await saveClient(ana, { name: 'Acme', locale: 'ca', status: 'active' })
    await expectFail(updateSales(ana, c.id, { salesOwnerId: botId, version: 1 }), 400, 'sales_owner_invalid')
    await expectFail(updateSales(ana, c.id, { website: 'javascript:alert(1)', version: 1 }), 400, 'validation_error')
    const done = await updateSales(agent, c.id, { salesOwnerId: ana.userId, source: 'referral', website: 'https://acme.example', version: 1 })
    expect(done).toMatchObject({ salesOwnerId: ana.userId, salesOwnerName: 'Ana', version: 2 })
    const [row] = await getDb().select().from(clientAccounts).where(eq(clientAccounts.id, c.id))
    expect(row).toMatchObject({ source: 'referral', website: 'https://acme.example' })
    const csv = await pipelineCsv(ana)
    expect(csv).toContain('id,name,status,stage,stage_since,lost_reason,sales_owner,source,website')
    expect(csv).toContain(',Acme,active,prospect,')
    expect(csv).toContain(',Ana,referral,https://acme.example')
  })

  it('migration 0027 places existing clients by their projects and picks the sales owner (the SQL that ships)', async () => {
    const { admin, ana, area, botId } = await setup()
    const mk = (name: string) => saveClient(admin, { name, locale: 'ca', status: 'active' })
    const [act, closed, draft, none] = [await mk('Actiu'), await mk('Tancat'), await mk('Esborrany'), await mk('Cap')]
    const p1 = await createProject(admin, { areaId: area.id, name: 'P1', clientId: act.id, ownerId: ana.userId })
    await updateProject(admin, p1.id, p1.version, { status: 'active' })
    const p2 = await createProject(admin, { areaId: area.id, name: 'P2', clientId: closed.id, ownerId: ana.userId })
    await updateProject(admin, p2.id, p2.version, { status: 'completed' })
    await createProject(admin, { areaId: area.id, name: 'P3', clientId: draft.id, ownerId: admin.userId, status: 'draft' })
    void botId
    // As before the migration: everyone a prospect with no owner. Then run the data part of 0027 as it ships.
    await getDb().update(clientAccounts).set({ stage: 'prospect', salesOwnerId: null })
    const migration = readFileSync(join(__dirname, '../server/database/migrations/0027_pipeline.sql'), 'utf8')
    for (const stmt of migration.split('--> statement-breakpoint').map(x => x.trim()).filter(x => /^(--[^\n]*\n)*UPDATE/.test(x))) await getDb().execute(sql.raw(stmt))
    const rows = await getDb().select({ name: clientAccounts.name, stage: clientAccounts.stage, owner: clientAccounts.salesOwnerId }).from(clientAccounts)
    const by = Object.fromEntries(rows.map(r => [r.name, [r.stage, r.owner]]))
    expect(by).toEqual({ Actiu: ['active', ana.userId], Tancat: ['on_hold', null], Esborrany: ['talking', admin.userId], Cap: ['prospect', null] })
    expect(await versionOf(none.id)).toBe(1)
  })
})

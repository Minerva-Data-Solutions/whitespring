// v0.30.0 project-health OR-2 (portfolio), OR-3 (acknowledgements) and OR-6 (thresholds in Settings).
import { and, eq, sql } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents, budgetRevisions, directCosts, internalMemberships, projectHealthAcks, projects, tasks, timeEntries } from '../server/database/schema'
import { routes } from '../server/contracts/routes'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createArea, setAreaMember } from '../server/services/areas'
import { acknowledgeSignal, withdrawAcknowledgement } from '../server/services/health/acks'
import { getProjectHealth, runHealthCheck } from '../server/services/health/check'
import { listPortfolio } from '../server/services/health/portfolio'
import { DEFAULT_HEALTH_THRESHOLDS } from '../server/services/health/thresholds'
import { createProject, getProject, listProjects, saveMilestone } from '../server/services/projects'
import { getSettings, settingsView, updateSettings } from '../server/services/settings'
import { createTask } from '../server/services/tasks'
import { addDays, toZoned } from '../shared/utils/tz'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

const db = () => getDb()
const DAY = 86_400_000
const ago = (days: number) => new Date(Date.now() - days * DAY)
async function today() { return toZoned(new Date(), (await getSettings()).timezone).date }

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana') // owner, no finance
  const bob = await makeUser('member', 'Bob')
  const fin = await makeUser('member', 'Fina')
  await db().update(internalMemberships).set({ canViewFinance: true }).where(eq(internalMemberships.userId, fin.userId))
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  for (const u of [admin, ana, bob, fin]) await setAreaMember(admin, area.id, u.userId, true)
  return { admin, ana, bob, fin: await loadActor(fin.userId), area }
}

/** At risk: an overdue milestone with an open task. */
async function atRisk(owner: Actor, areaId: string, name: string) {
  const p = await createProject(owner, { areaId, name })
  const m = await saveMilestone(owner, p.id, { title: 'Disseny', dueDate: addDays(await today(), -1) })
  await createTask(owner, p.id, { title: 'Logo', milestoneId: m.id })
  return p
}
/** Off track: past its due date with open work. */
async function offTrack(owner: Actor, areaId: string, name: string) {
  const p = await createProject(owner, { areaId, name, dueDate: addDays(await today(), -2) })
  await createTask(owner, p.id, { title: 'Obert' })
  return p
}
/** On track: a task and nothing wrong (budget, due date, requests and bank are not evaluable, which is not a risk). */
async function onTrack(owner: Actor, areaId: string, name: string) {
  const p = await createProject(owner, { areaId, name })
  await createTask(owner, p.id, { title: 'A' })
  return p
}

describe('portfolio (OR-2)', () => {
  it('orders off track, at risk, not evaluable, on track; within a level the oldest first; filters and pages', async () => {
    const { admin, ana, bob, area } = await setup()
    const fine = await onTrack(ana, area.id, 'A bé')
    const paused = await createProject(bob, { areaId: area.id, name: 'B pausa', status: 'on_hold' })
    const risk1 = await atRisk(ana, area.id, 'C risc nou')
    const risk2 = await atRisk(bob, area.id, 'D risc vell')
    const off = await offTrack(ana, area.id, 'E fora')
    const done = await createProject(ana, { areaId: area.id, name: 'F acabat', status: 'completed' })
    // The first reading of each one is its start; `D risc vell` has been at risk for longer.
    await runHealthCheck()
    await db().execute(sql`update project_health set since = now() - interval '5 days' where project_id = ${risk2.id}`)

    const all = await listPortfolio(admin)
    expect(all.items.map(r => r.name)).toEqual(['E fora', 'D risc vell', 'C risc nou', 'B pausa', 'A bé'])
    expect(all.items.map(r => r.level)).toEqual(['off_track', 'at_risk', 'at_risk', 'not_evaluable', 'on_track'])
    expect(all.items.find(r => r.projectId === done.id)).toBeUndefined()
    expect(all.nextCursor).toBeNull()
    // A row is the detail without the elements, with owner and client.
    const row = all.items[1]!
    expect(row).toMatchObject({ projectId: risk2.id, ownerName: 'Bob', clientId: null, clientName: null })
    expect(row.signals.find(s => s.code === 'milestone_overdue')).toMatchObject({ state: 'active', value: '1' })
    expect(row.signals.every(s => !('items' in s))).toBe(true)

    expect((await listPortfolio(admin, { level: ['at_risk', 'off_track'] })).items.map(r => r.projectId)).toEqual([off.id, risk2.id, risk1.id])
    expect((await listPortfolio(ana, { ownerId: 'me' })).items.map(r => r.projectId)).toEqual([off.id, risk1.id, fine.id])
    expect((await listPortfolio(admin, { ownerId: bob.userId })).items.map(r => r.projectId)).toEqual([risk2.id, paused.id])

    const p1 = await listPortfolio(admin, { limit: 2 })
    expect(p1.items.map(r => r.name)).toEqual(['E fora', 'D risc vell'])
    const p2 = await listPortfolio(admin, { limit: 2, cursor: p1.nextCursor! })
    expect(p2.items.map(r => r.name)).toEqual(['C risc nou', 'B pausa'])
    const p3 = await listPortfolio(admin, { limit: 2, cursor: p2.nextCursor! })
    expect(p3).toMatchObject({ items: [{ name: 'A bé' }], nextCursor: null })
    await expectFail(listPortfolio(admin, { cursor: 'nope' }), 400, 'invalid_cursor')
  })

  it('counts and total cover every page; counts ignore `level` (they are its choices), not the owner', async () => {
    const { admin, ana, bob, area } = await setup()
    await onTrack(ana, area.id, 'A bé')
    await createProject(bob, { areaId: area.id, name: 'B pausa', status: 'on_hold' })
    await atRisk(ana, area.id, 'C risc')
    await atRisk(bob, area.id, 'D risc')
    await offTrack(ana, area.id, 'E fora')
    const counts = { off_track: 1, at_risk: 2, not_evaluable: 1, on_track: 1 }
    const p1 = await listPortfolio(admin, { limit: 2 })
    expect(p1).toMatchObject({ counts, total: 5 })
    expect(await listPortfolio(admin, { limit: 2, cursor: p1.nextCursor! })).toMatchObject({ counts, total: 5 })
    expect(await listPortfolio(admin, { level: ['at_risk'], limit: 1 })).toMatchObject({ counts, total: 2 })
    expect(await listPortfolio(admin, { ownerId: bob.userId })).toMatchObject({ counts: { off_track: 0, at_risk: 1, not_evaluable: 1, on_track: 0 }, total: 2 })
  })

  it('a row\'s signals come worst first: counting serious, counting, then not evaluable (not active first)', async () => {
    const { admin, ana, area } = await setup()
    const p = await offTrack(ana, area.id, 'Fora')
    const m = await saveMilestone(ana, p.id, { title: 'Disseny', dueDate: addDays(await today(), -1) })
    await createTask(ana, p.id, { title: 'Logo', milestoneId: m.id })
    const [row] = (await listPortfolio(admin)).items
    expect(row!.signals.slice(0, 2).map(s => [s.code, s.state, s.level])).toEqual([['project_due', 'active', 'off_track'], ['milestone_overdue', 'active', 'at_risk']])
    const states = row!.signals.map(s => s.state)
    expect(states.lastIndexOf('active')).toBeLessThan(states.indexOf('not_evaluable'))
    const paused = await createProject(ana, { areaId: area.id, name: 'Pausa', status: 'on_hold' })
    const pausedRow = (await listPortfolio(admin)).items.find(r => r.projectId === paused.id)!
    expect(pausedRow.signals[0]).toMatchObject({ code: 'inactive', state: 'not_evaluable', reason: 'not_active' })
  })

  it('a cursor after a 200-character name with accents is accepted by its own route', async () => {
    const { ana, area } = await setup()
    const long = 'à'.repeat(200)
    await atRisk(ana, area.id, long)
    await atRisk(ana, area.id, 'é'.repeat(200))
    const first = await listPortfolio(ana, { limit: 1 })
    expect(first.items[0]!.name).toBe(long)
    const query = routes.listProjectsHealth.query!.parse({ limit: '1', cursor: first.nextCursor })
    expect((await listPortfolio(ana, query)).items[0]!.name).toBe('é'.repeat(200))
  })

  it('B4: a project the reader cannot see is not there nor counted; another person\'s personal area neither, for the admin', async () => {
    const { admin, ana, area } = await setup()
    const outsider = await makeUser('member', 'Out')
    await atRisk(ana, area.id, 'Studio')
    const [personal] = await db().execute<{ id: string }>(sql`select id from work_areas where kind = 'personal' and owner_user_id = ${ana.userId}`).then(r => r.rows)
    await offTrack(ana, personal!.id, 'Privat')
    expect((await listPortfolio(outsider)).items).toEqual([])
    expect((await listPortfolio(admin)).items.map(r => r.name)).toEqual(['Studio'])
    expect((await listPortfolio(ana)).items.map(r => r.name)).toEqual(['Privat', 'Studio'])
  })

  it('B3: economics only for a reader with finance; without it the level is the team one and nothing reveals amounts', async () => {
    const { admin, ana, fin, area } = await setup()
    const p = await createProject(admin, { areaId: area.id, name: 'Web', ownerId: ana.userId, agreedAmount: '1000.00' })
    const t = await createTask(ana, p.id, { title: 'A', estimateMinutes: 100 })
    const start = ago(1)
    await db().insert(timeEntries).values({ userId: ana.userId, taskId: t.id, startedAt: start, endedAt: new Date(start.getTime() + 3_600_000), source: 'manual' }) // no rate: unknown cost
    const forFin = (await listPortfolio(fin)).items[0]!
    expect(forFin).toMatchObject({ level: 'at_risk', since: null })
    expect(forFin.signals.find(s => s.code === 'cost_incomplete')).toMatchObject({ state: 'active' })
    const forAna = (await listPortfolio(ana)).items[0]!
    expect(forAna.level).toBe('on_track')
    expect(forAna.since).not.toBeNull()
    expect(forAna.signals.find(s => s.code === 'cost_incomplete')).toBeUndefined()
    expect(JSON.stringify(forAna)).not.toContain('1000')
    expect((await listPortfolio(ana, { level: ['at_risk'] })).items).toEqual([])
  })

  it('the stored project list carries the team\'s stored level (no economics); none for completed ones or before a reading', async () => {
    const { ana, area } = await setup()
    const risk = await atRisk(ana, area.id, 'Risc')
    expect((await listProjects(ana)).find(p => p.id === risk.id)!.healthLevel).toBeNull()
    await runHealthCheck()
    expect((await listProjects(ana)).find(p => p.id === risk.id)!.healthLevel).toBe('at_risk')
    await db().update(projects).set({ status: 'completed' }).where(eq(projects.id, risk.id))
    expect((await listProjects(ana)).find(p => p.id === risk.id)!.healthLevel).toBeNull()
  })

  it('GET /projects reads the reader\'s health now: the same level as the portfolio, economics only with finance', async () => {
    const { admin, ana, fin, area } = await setup()
    const p = await createProject(admin, { areaId: area.id, name: 'Web', ownerId: ana.userId, agreedAmount: '1000.00' })
    const t = await createTask(ana, p.id, { title: 'A', estimateMinutes: 100 })
    const start = ago(1)
    await db().insert(timeEntries).values({ userId: ana.userId, taskId: t.id, startedAt: start, endedAt: new Date(start.getTime() + 3_600_000), source: 'manual' }) // no rate: unknown cost
    const draft = await createProject(ana, { areaId: area.id, name: 'Esborrany', status: 'draft' })
    const done = await createProject(ana, { areaId: area.id, name: 'Acabat', status: 'completed' })
    // No reading stored yet: it is evaluated now, not «not evaluated yet».
    const level = async (actor: Actor, id: string) => (await listProjects(actor, {}, { health: 'reader' })).find(x => x.id === id)!.healthLevel
    expect(await level(fin, p.id)).toBe('at_risk') // cost_incomplete, with finance
    expect(await level(fin, p.id)).toBe((await listPortfolio(fin)).items.find(r => r.projectId === p.id)!.level)
    expect(await level(ana, p.id)).toBe('on_track')
    expect(await level(ana, p.id)).toBe((await listPortfolio(ana)).items.find(r => r.projectId === p.id)!.level)
    expect(await level(ana, draft.id)).toBe('not_evaluable')
    expect(await level(ana, done.id)).toBeNull()
    // By default (GET /projects without `health`): the team's stored reading, never economics, and nothing evaluated.
    const stored = async (id: string) => (await listProjects(fin, {})).find(x => x.id === id)!.healthLevel
    expect(await stored(p.id)).toBe('on_track') // the team reading the reader's reading just stored: no cost signal
    expect(await getProject(fin, p.id)).not.toHaveProperty('healthLevel') // GET /projects/{id} without `health=true`
  })

  it('GET /projects/{id} carries the same level as the list and its main reason (a serious signal first), economics only with finance', async () => {
    const { admin, ana, fin, area } = await setup()
    const p = await createProject(admin, { areaId: area.id, name: 'Web', ownerId: ana.userId, agreedAmount: '1000.00' })
    const t = await createTask(ana, p.id, { title: 'A', estimateMinutes: 100 })
    const start = ago(1)
    await db().insert(timeEntries).values({ userId: ana.userId, taskId: t.id, startedAt: start, endedAt: new Date(start.getTime() + 3_600_000), source: 'manual' }) // no rate: unknown cost
    const head = async (actor: Actor, id: string) => {
      const { healthLevel, healthSignal } = await getProject(actor, id, { health: true })
      return { healthLevel, healthSignal }
    }
    const listed = async (actor: Actor, id: string) => (await listProjects(actor, {}, { health: 'reader' })).find(x => x.id === id)!.healthLevel
    expect(await head(fin, p.id)).toEqual({ healthLevel: 'at_risk', healthSignal: 'cost_incomplete' })
    expect((await head(fin, p.id)).healthLevel).toBe(await listed(fin, p.id))
    expect(await head(ana, p.id)).toEqual({ healthLevel: 'on_track', healthSignal: null }) // no finance: no cost signal
    expect((await head(ana, p.id)).healthLevel).toBe(await listed(ana, p.id))

    // Off track and at risk at once: the serious one is the main reason, as the portfolio row's first line.
    const both = await offTrack(ana, area.id, 'Fora')
    await saveMilestone(ana, both.id, { title: 'Disseny', dueDate: addDays(await today(), -1) })
    expect(await head(ana, both.id)).toEqual({ healthLevel: 'off_track', healthSignal: 'project_due' })
    expect((await listPortfolio(ana)).items.find(r => r.projectId === both.id)!.signals[0]!.code).toBe('project_due')

    const draft = await createProject(ana, { areaId: area.id, name: 'Esborrany', status: 'draft' })
    const done = await createProject(ana, { areaId: area.id, name: 'Acabat', status: 'completed' })
    expect(await head(ana, draft.id)).toEqual({ healthLevel: 'not_evaluable', healthSignal: null })
    expect(await head(ana, done.id)).toEqual({ healthLevel: null, healthSignal: null })
    // Other callers (exports, templates) do not pay for an evaluation: no health fields at all.
    expect(await getProject(ana, p.id)).not.toHaveProperty('healthLevel')
  })

  it('sorts by health (worst first, then due date and name), by due date (none last) or by name', async () => {
    const { ana, area } = await setup()
    const t = await today()
    await createProject(ana, { areaId: area.id, name: 'A esborrany', status: 'draft' })
    await onTrack(ana, area.id, 'B bé')
    await atRisk(ana, area.id, 'C risc sense data')
    const r2 = await atRisk(ana, area.id, 'D risc amb data')
    await db().update(projects).set({ dueDate: addDays(t, 20) }).where(eq(projects.id, r2.id))
    await offTrack(ana, area.id, 'E fora')
    await createProject(ana, { areaId: area.id, name: 'F acabat', status: 'completed', dueDate: addDays(t, -30) })
    const names = async (sort?: 'name' | 'due' | 'health') => (await listProjects(ana, { sort }, { health: 'reader' })).map(p => p.name)
    expect(await names('health')).toEqual(['E fora', 'D risc amb data', 'C risc sense data', 'A esborrany', 'B bé', 'F acabat'])
    expect(await names('due')).toEqual(['F acabat', 'E fora', 'D risc amb data', 'A esborrany', 'B bé', 'C risc sense data'])
    expect(await names('name')).toEqual(['A esborrany', 'B bé', 'C risc sense data', 'D risc amb data', 'E fora', 'F acabat'])
    expect(await names()).toEqual(await names('name'))
    expect(routes.listProjects.query!.parse({ sort: 'health' })).toMatchObject({ sort: 'health' })
    expect(routes.listProjects.query!.safeParse({ sort: 'size' }).success).toBe(false)
  })
})

describe('acknowledgements (OR-3)', () => {
  it('the owner acknowledges an active signal: it stops counting, is audited, and withdrawing it brings it back', async () => {
    const { ana, area } = await setup()
    const p = await atRisk(ana, area.id, 'Web')
    const d = await today()
    const h = await acknowledgeSignal(ana, p.id, { signal: 'milestone_overdue', reason: '  El client ho sap  ', until: addDays(d, 14) })
    expect(h.level).toBe('on_track')
    expect(h.signals.find(s => s.code === 'milestone_overdue')).toMatchObject({
      state: 'acknowledged', acknowledgement: { reason: 'El client ho sap', until: addDays(d, 14), createdBy: ana.userId, createdByName: 'Ana' },
    })
    const [stored] = await db().select().from(projectHealthAcks).where(eq(projectHealthAcks.projectId, p.id))
    expect(stored).toMatchObject({ levelAt: 'at_risk', endedAt: null })
    expect(stored!.itemsAt).toHaveLength(1)
    const audits = await db().select().from(auditEvents).where(eq(auditEvents.resourceId, p.id))
    expect(audits.map(a => a.action)).toContain('project_health.acknowledge')
    expect(JSON.stringify(audits)).not.toContain('El client ho sap') // the reason stays out of the audit trail

    await expectFail(acknowledgeSignal(ana, p.id, { signal: 'milestone_overdue', reason: 'Una altra', until: addDays(d, 3) }), 409, 'already_acknowledged')

    const back = await withdrawAcknowledgement(ana, p.id, 'milestone_overdue')
    expect(back.level).toBe('at_risk')
    expect(back.signals.find(s => s.code === 'milestone_overdue')!.state).toBe('active')
    const [ended] = await db().select().from(projectHealthAcks).where(eq(projectHealthAcks.id, stored!.id))
    expect(ended).toMatchObject({ endReason: 'withdrawn', endedBy: ana.userId })
    expect((await db().select().from(auditEvents).where(and(eq(auditEvents.resourceId, p.id), eq(auditEvents.action, 'project_health.withdraw')))).length).toBe(1)
    await expectFail(withdrawAcknowledgement(ana, p.id, 'milestone_overdue'), 404, 'not_found')
  })

  it('an admin may too; another member may not (403); one who does not see it gets 404', async () => {
    const { admin, ana, bob, area } = await setup()
    const outsider = await makeUser('member', 'Out')
    const p = await atRisk(ana, area.id, 'Web')
    const until = addDays(await today(), 5)
    await expectFail(acknowledgeSignal(bob, p.id, { signal: 'milestone_overdue', reason: 'X', until }), 403, 'forbidden')
    await expectFail(acknowledgeSignal(outsider, p.id, { signal: 'milestone_overdue', reason: 'X', until }), 404, 'not_found')
    await acknowledgeSignal(admin, p.id, { signal: 'milestone_overdue', reason: 'Acordat', until })
    await expectFail(withdrawAcknowledgement(bob, p.id, 'milestone_overdue'), 403, 'forbidden')
    expect((await withdrawAcknowledgement(admin, p.id, 'milestone_overdue')).level).toBe('at_risk')
    // People only: the contract keeps agents and assistants out, and the withdrawal is confirmed by the assistant.
    expect(routes.acknowledgeHealthSignal).toMatchObject({ personOnly: true, idempotencyKey: true })
    expect(routes.withdrawHealthAcknowledgement).toMatchObject({ personOnly: true, confirm: 'destructive' })
  })

  it('refuses a signal that is not active, and a date out of tomorrow..today + 30', async () => {
    const { ana, area } = await setup()
    const p = await atRisk(ana, area.id, 'Web')
    const d = await today()
    await expectFail(acknowledgeSignal(ana, p.id, { signal: 'tasks_blocked', reason: 'X', until: addDays(d, 5) }), 409, 'signal_not_active')
    await expectFail(acknowledgeSignal(ana, p.id, { signal: 'cost_incomplete', reason: 'X', until: addDays(d, 5) }), 409, 'signal_not_active') // not in her reading
    await expectFail(acknowledgeSignal(ana, p.id, { signal: 'milestone_overdue', reason: 'X', until: d }), 400, 'invalid_until')
    await expectFail(acknowledgeSignal(ana, p.id, { signal: 'milestone_overdue', reason: 'X', until: addDays(d, 31) }), 400, 'invalid_until')
    await expectFail(acknowledgeSignal(ana, p.id, { signal: 'milestone_overdue', reason: '   ', until: addDays(d, 2) }), 400, 'validation_error')
    expect((await acknowledgeSignal(ana, p.id, { signal: 'milestone_overdue', reason: 'X', until: addDays(d, 1) })).level).toBe('on_track')
  })

  it('an Idempotency-Key retry returns the health instead of a conflict', async () => {
    const { ana, area } = await setup()
    const p = await atRisk(ana, area.id, 'Web')
    const input = { signal: 'milestone_overdue' as const, reason: 'X', until: addDays(await today(), 3) }
    await acknowledgeSignal(ana, p.id, input, 'k-1')
    expect((await acknowledgeSignal(ana, p.id, input, 'k-1')).level).toBe('on_track')
    expect(await db().select().from(projectHealthAcks)).toHaveLength(1)
  })

  it('more concurrent acknowledgements than pool connections all finish (no transaction waits for a second connection)', async () => {
    const { admin, ana, area } = await setup()
    const until = addDays(await today(), 5)
    const ps = []
    for (let i = 0; i < 12; i++) ps.push(await atRisk(ana, area.id, `Web ${i}`))
    // Ana and an admin (who also reads the finance summary), half with an Idempotency-Key: 12 > the pool's 10.
    const all = Promise.all(ps.map((p, i) => acknowledgeSignal(i % 2 ? admin : ana, p.id, { signal: 'milestone_overdue', reason: 'X', until }, i % 3 ? `k-${i}` : undefined)))
    let timer: ReturnType<typeof setTimeout> | undefined
    const stuck = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('pool starved')), 15_000) })
    const hs = await Promise.race([all, stuck]).finally(() => clearTimeout(timer))
    expect(hs.map(h => h.level)).toEqual(ps.map(() => 'on_track'))
    expect(await db().select().from(projectHealthAcks).where(sql`ended_at is null`)).toHaveLength(12)
  })

  it('an acknowledged cost_incomplete ends when another session without a cost takes the place of the one silenced', async () => {
    const { admin, ana, area } = await setup()
    const p = await createProject(admin, { areaId: area.id, name: 'Web', ownerId: ana.userId, agreedAmount: '1000.00' })
    const t = await createTask(ana, p.id, { title: 'A', estimateMinutes: 100 })
    const at = (d: number) => ({ userId: ana.userId, taskId: t.id, startedAt: ago(d), endedAt: new Date(ago(d).getTime() + 3_600_000), source: 'manual' as const })
    const [first] = await db().insert(timeEntries).values(at(2)).returning() // no rate: unknown cost
    await acknowledgeSignal(admin, p.id, { signal: 'cost_incomplete', reason: 'Tarifa pendent', until: addDays(await today(), 5) })
    expect((await getProjectHealth(admin, p.id)).signals.find(s => s.code === 'cost_incomplete')).toMatchObject({ state: 'acknowledged' })
    // Same count, another session: not what was acknowledged.
    await db().delete(timeEntries).where(eq(timeEntries.id, first!.id))
    await db().insert(timeEntries).values(at(1))
    const h = await getProjectHealth(admin, p.id)
    expect(h.signals.find(s => s.code === 'cost_incomplete')).toMatchObject({ state: 'active', value: '1', acknowledgement: null })
    expect((await db().select().from(projectHealthAcks))[0]).toMatchObject({ endReason: 'worsened' })
  })

  it('an acknowledgement of the budget by amount never silences the budget by minutes, nor shows its reason without finance', async () => {
    const { admin, ana, area } = await setup()
    const p = await createProject(admin, { areaId: area.id, name: 'Web', ownerId: ana.userId, agreedAmount: '1000.00' })
    const t = await createTask(ana, p.id, { title: 'A', estimateMinutes: 100 })
    await db().insert(directCosts).values({ projectId: p.id, description: 'Llicències', amount: '900.00', currency: 'EUR', incurredOn: await today(), createdBy: admin.userId })
    expect((await getProjectHealth(admin, p.id)).signals.find(s => s.code === 'budget_ahead')).toMatchObject({ state: 'active', basis: 'amount' })
    await acknowledgeSignal(admin, p.id, { signal: 'budget_ahead', reason: 'Marge de 900 € pactat', until: addDays(await today(), 5) })
    // An hours budget now: the same signal, another basis and another risk.
    await db().insert(timeEntries).values({ userId: ana.userId, taskId: t.id, startedAt: ago(1), endedAt: new Date(ago(1).getTime() + 3_600_000), source: 'manual' })
    await db().insert(budgetRevisions).values({ projectId: p.id, revision: 2, agreedAmount: '1000.00', budgetMinutes: 60, effectiveDate: await today(), createdBy: admin.userId })
    const forAna = await getProjectHealth(ana, p.id)
    expect(forAna.signals.find(s => s.code === 'budget_ahead')).toMatchObject({ state: 'active', basis: 'minutes', acknowledgement: null })
    expect(JSON.stringify(forAna)).not.toContain('900')
    expect((await db().select().from(projectHealthAcks))[0]).toMatchObject({ endReason: 'worsened' })
  })

  it('B5 end to end: expiry and worsening bring the signal back and say why', async () => {
    const { ana, area } = await setup()
    const p = await atRisk(ana, area.id, 'Web')
    await acknowledgeSignal(ana, p.id, { signal: 'milestone_overdue', reason: 'X', until: addDays(await today(), 3) })
    // A second overdue milestone: the signal has an element it did not have when acknowledged.
    const m2 = await saveMilestone(ana, p.id, { title: 'Contingut', dueDate: addDays(await today(), -3) })
    await createTask(ana, p.id, { title: 'Textos', milestoneId: m2.id })
    const h = await getProjectHealth(ana, p.id)
    expect(h.level).toBe('at_risk')
    expect(h.signals.find(s => s.code === 'milestone_overdue')).toMatchObject({ state: 'active', value: '2', acknowledgement: null })
    expect((await db().select().from(projectHealthAcks))[0]).toMatchObject({ endReason: 'worsened' })

    await acknowledgeSignal(ana, p.id, { signal: 'milestone_overdue', reason: 'Y', until: addDays(await today(), 3) })
    await db().update(projectHealthAcks).set({ until: await today() }).where(sql`ended_at is null`)
    await runHealthCheck(new Date(Date.now() + 2 * 3_600_000)) // the scheduler's pass ends it too
    const ended = await db().select().from(projectHealthAcks).where(eq(projectHealthAcks.reason, 'Y'))
    expect(ended[0]).toMatchObject({ endReason: 'expired' })
    expect((await getProjectHealth(ana, p.id)).level).toBe('at_risk')
  })
})

describe('thresholds in Settings (OR-6)', () => {
  it('an admin changes them with `version`; the next evaluation uses them; restoring the defaults works', async () => {
    const { admin, ana, area } = await setup()
    const p = await onTrack(ana, area.id, 'Web')
    await db().update(tasks).set({ updatedAt: ago(10) }).where(eq(tasks.projectId, p.id))
    await db().update(projects).set({ createdAt: ago(10) }).where(eq(projects.id, p.id))
    expect((await getProjectHealth(ana, p.id)).level).toBe('on_track') // 10 days < 14
    const v = (await getSettings()).version
    const s = settingsView(await updateSettings(admin, { healthThresholds: { ...DEFAULT_HEALTH_THRESHOLDS, inactiveDays: 7 }, version: v }))
    expect(s).toMatchObject({ version: v + 1, healthThresholds: { inactiveDays: 7 } })
    const h = await getProjectHealth(ana, p.id)
    expect(h.level).toBe('at_risk')
    expect(h.signals.find(x => x.code === 'inactive')).toMatchObject({ state: 'active', threshold: '7' })
    await expectFail(updateSettings(admin, { healthThresholds: DEFAULT_HEALTH_THRESHOLDS, version: v }), 409, 'stale')
    expect(settingsView(await updateSettings(admin, { healthThresholds: null, version: v + 1 })).healthThresholds).toEqual(DEFAULT_HEALTH_THRESHOLDS) // restore
    expect((await getProjectHealth(ana, p.id)).level).toBe('on_track')
    const [a] = await db().select().from(auditEvents).where(eq(auditEvents.action, 'settings.update'))
    expect(a!.changes).toMatchObject({ fields: ['healthThresholds'] })
  })

  it('B8: a negative value or over 100 % is a validation error; only admins', async () => {
    const { ana } = await setup()
    const body = routes.updateSettings.body!
    expect(body.safeParse({ healthThresholds: DEFAULT_HEALTH_THRESHOLDS }).success).toBe(true)
    expect(body.safeParse({ healthThresholds: { ...DEFAULT_HEALTH_THRESHOLDS, budgetMarginPoints: -1 } }).success).toBe(false)
    expect(body.safeParse({ healthThresholds: { ...DEFAULT_HEALTH_THRESHOLDS, dueSoonPendingPercent: 101 } }).success).toBe(false)
    expect(body.safeParse({ healthThresholds: { ...DEFAULT_HEALTH_THRESHOLDS, inactiveDays: 1.5 } }).success).toBe(false)
    expect(body.safeParse({ healthThresholds: { inactiveDays: 7 } }).success).toBe(false) // all six
    expect(body.safeParse({ healthThresholds: null }).success).toBe(true) // the defaults
    expect(routes.updateSettings).toMatchObject({ adminOnly: true, auth: 'session' })
    await expectFail(updateSettings(ana, { healthThresholds: DEFAULT_HEALTH_THRESHOLDS }), 403)
  })
})

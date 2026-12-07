// v0.30.0 project-health OR-1 and OR-4: the eight signals, the level, the two readings, acknowledgements honoured,
// state changes, the notice to the owner and the `project.health_worsened` trigger.
import { and, eq, sql } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import {
  automationEvents, clientRequests, comments, internalMemberships, notifications, projectHealth, projectHealthAcks, projectHealthChanges, projects, tasks, timeEntries,
} from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createArea, setAreaMember } from '../server/services/areas'
import { createRule, getRule, setRuleStatus } from '../server/services/automations/rules'
import { runAutomations } from '../server/services/automations/runner'
import type { RuleInputT } from '../server/services/automations/schemas'
import { inviteClientUser } from '../server/services/client-access'
import { commentOnRequest } from '../server/services/client-requests'
import { saveClient } from '../server/services/clients'
import { getProjectHealth, listHealthChanges, runHealthCheck } from '../server/services/health/check'
import { levelOf } from '../server/services/health/evaluate'
import { requestsUnanswered, type Facts } from '../server/services/health/signals'
import { DEFAULT_HEALTH_THRESHOLDS, healthThresholds } from '../server/services/health/thresholds'
import { setTerms } from '../server/services/hour-bank'
import { setBilling } from '../server/services/hourly'
import { acceptInvitation } from '../server/services/invitations'
import { portalCreateRequest } from '../server/services/portal'
import { createProject, getProject, saveMilestone, updateProject } from '../server/services/projects'
import { setProjectPortal } from '../server/services/publishing'
import { getSettings } from '../server/services/settings'
import { workdaysFrom } from '../server/services/templates/workdays'
import { createTask, updateTask } from '../server/services/tasks'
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
  const fin = await makeUser('member', 'Fina')
  await db().update(internalMemberships).set({ canViewFinance: true }).where(eq(internalMemberships.userId, fin.userId))
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  for (const u of [admin, ana, fin]) await setAreaMember(admin, area.id, u.userId, true)
  return { admin, ana, fin: await loadActor(fin.userId), area }
}

async function project(actor: Actor, areaId: string, extra: Partial<Parameters<typeof createProject>[1]> = {}) {
  return createProject(actor, { areaId, name: 'Web Acme', ...extra })
}

/** A closed session of `minutes` on a task, `daysAgo` days back. */
async function session(userId: string, taskId: string, minutes: number, daysAgo = 1) {
  const start = ago(daysAgo)
  await db().insert(timeEntries).values({ userId, taskId, startedAt: start, endedAt: new Date(start.getTime() + minutes * 60_000), source: 'manual' })
}

const signal = (h: Awaited<ReturnType<typeof getProjectHealth>>, code: string) => h.signals.find(s => s.code === code)

/** Make the whole project quiet for `days`: tasks, project creation. */
async function quiet(projectId: string, days: number) {
  await db().update(tasks).set({ updatedAt: ago(days) }).where(eq(tasks.projectId, projectId))
  await db().update(projects).set({ createdAt: ago(days) }).where(eq(projects.id, projectId))
}

describe('signals (project-health 02)', () => {
  it('budget_ahead: no budget, no progress (B1), ok, at risk and off track; minutes first', async () => {
    const { ana, area } = await setup()
    const none = await project(ana, area.id)
    expect(signal(await getProjectHealth(ana, none.id), 'budget_ahead')).toMatchObject({ state: 'not_evaluable', reason: 'no_budget', level: null })

    const p = await project(ana, area.id, { budgetMinutes: 600 })
    const t1 = await createTask(ana, p.id, { title: 'Disseny' })
    await session(ana.userId, t1.id, 60)
    let h = await getProjectHealth(ana, p.id)
    expect(h.progress).toBeNull()
    expect(signal(h, 'budget_ahead')).toMatchObject({ state: 'not_evaluable', reason: 'no_progress' })

    // Estimates: 300 done of 600 → progress 50 %. Consumption 60/600 = 10 % → ok.
    await updateTask(ana, t1.id, t1.version, { estimateMinutes: 300, status: 'done' })
    await createTask(ana, p.id, { title: 'Codi', estimateMinutes: 300 })
    await createTask(ana, p.id, { title: 'Sense estimació' })
    h = await getProjectHealth(ana, p.id)
    expect(h.progress).toEqual({ doneMinutes: 300, totalMinutes: 600, unestimatedTasks: 1 })
    expect(signal(h, 'budget_ahead')).toMatchObject({ state: 'ok', value: '10.0', threshold: '65.0', basis: 'minutes' })
    // 420 minutes: 70 % ≥ 50 + 15 → at risk.
    await session(ana.userId, t1.id, 360, 2)
    expect(signal(await getProjectHealth(ana, p.id), 'budget_ahead')).toMatchObject({ state: 'active', level: 'at_risk', value: '70.0' })
    // Over 100 % is serious (B2): the project is off track whatever the rest says.
    await session(ana.userId, t1.id, 200, 3)
    h = await getProjectHealth(ana, p.id)
    expect(signal(h, 'budget_ahead')).toMatchObject({ state: 'active', level: 'off_track' })
    expect(h.level).toBe('off_track')
  })

  it('milestone_overdue: open, past due and with open tasks; a milestone without open tasks does not count', async () => {
    const { ana, area } = await setup()
    const p = await project(ana, area.id)
    const yesterday = addDays(await today(), -1)
    const m = await saveMilestone(ana, p.id, { title: 'Disseny', dueDate: yesterday })
    await saveMilestone(ana, p.id, { title: 'Buida', dueDate: yesterday })
    expect(signal(await getProjectHealth(ana, p.id), 'milestone_overdue')).toMatchObject({ state: 'ok', value: '0' })
    const t = await createTask(ana, p.id, { title: 'Logo', milestoneId: m.id })
    let h = await getProjectHealth(ana, p.id)
    expect(signal(h, 'milestone_overdue')).toMatchObject({ state: 'active', level: 'at_risk', value: '1', since: yesterday, items: [{ type: 'milestone', id: m.id, title: 'Disseny', dueDate: yesterday }] })
    expect(h.level).toBe('at_risk')
    await updateTask(ana, t.id, t.version, { status: 'done' })
    h = await getProjectHealth(ana, p.id)
    expect(signal(h, 'milestone_overdue')!.state).toBe('ok')
  })

  it('project_due: no due date, past with open work (serious), close with too much pending, far away', async () => {
    const { ana, area } = await setup()
    const d = await today()
    const nodue = await project(ana, area.id)
    expect(signal(await getProjectHealth(ana, nodue.id), 'project_due')).toMatchObject({ state: 'not_evaluable', reason: 'no_due_date' })

    const past = await project(ana, area.id, { dueDate: addDays(d, -2) })
    const t = await createTask(ana, past.id, { title: 'Obert' })
    const h = await getProjectHealth(ana, past.id)
    expect(signal(h, 'project_due')).toMatchObject({ state: 'active', level: 'off_track', value: '-2', threshold: '7' })
    expect(h.level).toBe('off_track')
    await updateTask(ana, t.id, t.version, { status: 'done' })
    expect(signal(await getProjectHealth(ana, past.id), 'project_due')!.state).toBe('ok')

    const soon = await project(ana, area.id, { dueDate: addDays(d, 3) })
    const a = await createTask(ana, soon.id, { title: 'A', estimateMinutes: 100 })
    await createTask(ana, soon.id, { title: 'B', estimateMinutes: 100 })
    expect(signal(await getProjectHealth(ana, soon.id), 'project_due')).toMatchObject({ state: 'active', level: 'at_risk', value: '3' })
    await updateTask(ana, a.id, a.version, { status: 'done' }) // 50 % pending, still > 20 %
    expect(signal(await getProjectHealth(ana, soon.id), 'project_due')!.state).toBe('active')

    const far = await project(ana, area.id, { dueDate: addDays(d, 30) })
    await createTask(ana, far.id, { title: 'A', estimateMinutes: 100 })
    expect(signal(await getProjectHealth(ana, far.id), 'project_due')!.state).toBe('ok')
  })

  it('inactive: only active projects; 14 days without team activity', async () => {
    const { ana, area } = await setup()
    const p = await project(ana, area.id)
    await createTask(ana, p.id, { title: 'A' })
    expect(signal(await getProjectHealth(ana, p.id), 'inactive')).toMatchObject({ state: 'ok', value: '0', threshold: '14' })
    await quiet(p.id, 20)
    expect(signal(await getProjectHealth(ana, p.id), 'inactive')).toMatchObject({ state: 'active', level: 'at_risk', value: '20' })
    const paused = await project(ana, area.id, { status: 'on_hold' })
    const h = await getProjectHealth(ana, paused.id)
    expect(signal(h, 'inactive')).toMatchObject({ state: 'not_evaluable', reason: 'not_active' })
    expect(h.level).toBe('not_evaluable')
  })

  it('requests_unanswered: no portal nor requests; waiting more than 3 working days; a team reply answers it', async () => {
    const { admin, ana, area } = await setup()
    const acme = await saveClient(admin, { name: 'Acme', locale: 'ca', status: 'active' })
    const p = await project(admin, area.id, { clientId: acme.id, ownerId: ana.userId })
    expect(signal(await getProjectHealth(ana, p.id), 'requests_unanswered')).toMatchObject({ state: 'not_evaluable', reason: 'no_requests' })
    await setProjectPortal(admin, p.id, { version: (await getProject(admin, p.id)).version, enabled: true })
    const { token } = await inviteClientUser(admin, acme.id, { allProjects: true })
    const { userId } = await acceptInvitation({ token, name: 'Carla', email: 'carla@acme.test', password: 'a-long-password-1' })
    const carla = await loadActor(userId!)
    const r = await portalCreateRequest(carla, p.id, { kind: 'question', title: 'Quan?', body: 'Bon dia' })
    expect(signal(await getProjectHealth(ana, p.id), 'requests_unanswered')).toMatchObject({ state: 'ok', value: '0', threshold: '3' })
    await db().update(clientRequests).set({ createdAt: ago(10) }).where(eq(clientRequests.id, r.id))
    expect(signal(await getProjectHealth(ana, p.id), 'requests_unanswered')).toMatchObject({ state: 'active', level: 'at_risk', items: [{ type: 'request', id: r.id, title: 'Quan?' }] })
    // An internal comment is not an answer; a reply on the client thread is.
    await commentOnRequest(admin, r.id, { audience: 'internal', body: 'Ho mirem' })
    expect(signal(await getProjectHealth(ana, p.id), 'requests_unanswered')!.state).toBe('active')
    await commentOnRequest(admin, r.id, { audience: 'client', body: 'Dijous' })
    expect(signal(await getProjectHealth(ana, p.id), 'requests_unanswered')!.state).toBe('ok')
    // The client writes again, long ago: waiting again.
    await db().insert(comments).values({ resourceType: 'client_request', resourceId: r.id, audience: 'client', authorId: carla.userId, body: 'I ara?' })
    expect(signal(await getProjectHealth(ana, p.id), 'requests_unanswered')!.state).toBe('ok') // today: not yet 3 working days
  })

  it('B9: working days follow the company schedule and skip holidays', () => {
    const week = [{ userId: null, validFrom: '2026-01-01', minutes: [480, 480, 480, 480, 480, 0, 0] }]
    // Request on Friday 2026-12-04; Monday 7 and Tuesday 8 (holiday) …
    const wd = workdaysFrom(week, new Set(['2026-12-08']))
    expect(wd.after('2026-12-04', '2026-12-10')).toBe(3) // Mon 7, Wed 9, Thu 10
    const facts = { hasRequests: true, today: '2026-12-10', workdays: wd, waitingRequests: [{ type: 'request', id: 'r', title: 'Q', since: '2026-12-04' }] } as unknown as Facts
    expect(requestsUnanswered(facts, DEFAULT_HEALTH_THRESHOLDS).state).toBe('ok')
    expect(requestsUnanswered({ ...facts, today: '2026-12-11' }, DEFAULT_HEALTH_THRESHOLDS).state).toBe('active')
  })

  it('tasks_blocked: blocked for more than 5 working days, counted from the status change', async () => {
    const { ana, area } = await setup()
    const p = await project(ana, area.id)
    const t = await createTask(ana, p.id, { title: 'Esperant el client' })
    const before = (await db().select().from(tasks).where(eq(tasks.id, t.id)))[0]!.statusChangedAt
    const blocked = await updateTask(ana, t.id, t.version, { status: 'blocked' })
    expect(blocked.statusChangedAt.getTime()).toBeGreaterThanOrEqual(before.getTime())
    // Editing something else keeps «since when».
    const renamed = await updateTask(ana, t.id, blocked.version, { title: 'Esperant', status: 'blocked' })
    expect(renamed.statusChangedAt.getTime()).toBe(blocked.statusChangedAt.getTime())
    expect(signal(await getProjectHealth(ana, p.id), 'tasks_blocked')).toMatchObject({ state: 'ok', value: '0', threshold: '5' })
    await db().update(tasks).set({ statusChangedAt: ago(10) }).where(eq(tasks.id, t.id))
    expect(signal(await getProjectHealth(ana, p.id), 'tasks_blocked')).toMatchObject({ state: 'active', level: 'at_risk', items: [{ type: 'task', id: t.id, title: 'Esperant' }] })
  })

  it('hour_bank_exhausted: not a bank; this month used up is serious', async () => {
    const { admin, ana, area } = await setup()
    const p = await project(admin, area.id, { ownerId: ana.userId })
    expect(signal(await getProjectHealth(ana, p.id), 'hour_bank_exhausted')).toMatchObject({ state: 'not_evaluable', reason: 'not_hour_bank' })
    await setBilling(admin, p.id, { version: p.version, contractType: 'hour_bank' })
    await setTerms(admin, p.id, { validFrom: (await today()).slice(0, 7), includedMinutes: 60, monthlyFee: '100.00', reason: 'Contracte' })
    const t = await createTask(ana, p.id, { title: 'Suport' })
    expect(signal(await getProjectHealth(ana, p.id), 'hour_bank_exhausted')).toMatchObject({ state: 'ok', value: '0.0' })
    await session(ana.userId, t.id, 90, 0.01)
    const h = await getProjectHealth(ana, p.id)
    expect(signal(h, 'hour_bank_exhausted')).toMatchObject({ state: 'active', level: 'off_track', value: '150.0' })
    expect(h.level).toBe('off_track')
  })

  it('cost_incomplete and budget in amount: only for a reader with finance; the others never see them (B3)', async () => {
    const { admin, ana, fin, area } = await setup()
    const p = await project(admin, area.id, { ownerId: ana.userId, agreedAmount: '1000.00' })
    const t = await createTask(ana, p.id, { title: 'A', estimateMinutes: 100 })
    const forFin = await getProjectHealth(fin, p.id)
    expect(signal(forFin, 'cost_incomplete')).toMatchObject({ state: 'ok', value: '0' })
    expect(signal(forFin, 'budget_ahead')).toMatchObject({ state: 'ok', basis: 'amount', value: '0.0' })
    await session(ana.userId, t.id, 60) // no cost rate: its cost is unknown
    const withUnknown = await getProjectHealth(fin, p.id)
    expect(signal(withUnknown, 'cost_incomplete')).toMatchObject({ state: 'active', level: 'at_risk', value: '1' })
    expect(withUnknown.level).toBe('at_risk')
    expect(withUnknown.since).toBeNull() // the team reading is on track: this one adds economics

    const forAna = await getProjectHealth(ana, p.id)
    expect(signal(forAna, 'cost_incomplete')).toBeUndefined()
    expect(signal(forAna, 'budget_ahead')).toMatchObject({ state: 'not_evaluable', reason: 'no_budget', basis: null, value: null })
    expect(forAna.level).toBe('on_track')
    expect(JSON.stringify(forAna)).not.toContain('1000')
    // The team reading (stored, notified) has no economics either.
    const [stored] = await db().select().from(projectHealth).where(eq(projectHealth.projectId, p.id))
    expect(stored!.level).toBe('on_track')
    expect(stored!.signals.map(s => s.code)).not.toContain('cost_incomplete')
  })
})

describe('level and visibility', () => {
  it('level rules: draft and paused not evaluable; completed and archived have none; on track counts the unknown', async () => {
    expect(levelOf('completed', [])).toBeNull()
    expect(levelOf('archived', [])).toBeNull()
    expect(levelOf('draft', [{ state: 'active', level: 'off_track' }])).toBe('not_evaluable')
    expect(levelOf('active', [{ state: 'not_evaluable', level: null }])).toBe('not_evaluable')
    expect(levelOf('active', [{ state: 'ok', level: null }, { state: 'acknowledged', level: 'off_track' }])).toBe('on_track')
    expect(levelOf('active', [{ state: 'active', level: 'at_risk' }, { state: 'active', level: 'off_track' }])).toBe('off_track')
    const { ana, area } = await setup()
    const p = await project(ana, area.id)
    const h = await getProjectHealth(ana, p.id)
    expect(h).toMatchObject({ level: 'on_track', notEvaluable: 4, progress: null }) // budget, due date, requests, bank
    const done = await updateProject(ana, p.id, (await getProject(ana, p.id)).version, { status: 'completed' })
    expect(await getProjectHealth(ana, done.id)).toMatchObject({ level: null, signals: [], notEvaluable: 0 })
  })

  it('B4: a project the reader cannot see is 404; another person\'s personal area too, for the admin', async () => {
    const { admin, ana, area } = await setup()
    const outsider = await makeUser('member', 'Out')
    const p = await project(ana, area.id)
    await expectFail(getProjectHealth(outsider, p.id), 404, 'not_found')
    await expectFail(listHealthChanges(outsider, p.id), 404, 'not_found')
    const [personal] = await db().execute<{ id: string }>(sql`select id from work_areas where kind = 'personal' and owner_user_id = ${ana.userId}`).then(r => r.rows)
    const mine = await createProject(ana, { areaId: personal!.id, name: 'Privat' })
    expect((await getProjectHealth(ana, mine.id)).level).toBe('on_track')
    await expectFail(getProjectHealth(admin, mine.id), 404, 'not_found')
  })

  it('B8 (defaults): stored thresholds over the defaults; a missing key takes its default', async () => {
    expect((await getSettings()).healthThresholds).toEqual(DEFAULT_HEALTH_THRESHOLDS)
    expect(healthThresholds({ inactiveDays: 30 })).toEqual({ ...DEFAULT_HEALTH_THRESHOLDS, inactiveDays: 30 })
    const { ana, area } = await setup()
    const p = await project(ana, area.id)
    await createTask(ana, p.id, { title: 'A' })
    await quiet(p.id, 20)
    expect(signal(await getProjectHealth(ana, p.id), 'inactive')!.state).toBe('active')
    await db().execute(sql`update instance_settings set health_thresholds = '{"inactiveDays":30}'::jsonb`)
    expect(signal(await getProjectHealth(ana, p.id), 'inactive')).toMatchObject({ state: 'ok', threshold: '30' })
  })
})

describe('acknowledgements are honoured (B5)', () => {
  async function overdue() {
    const s = await setup()
    const p = await project(s.ana, s.area.id)
    const m = await saveMilestone(s.ana, p.id, { title: 'Disseny', dueDate: addDays(await today(), -1) })
    await createTask(s.ana, p.id, { title: 'Logo', milestoneId: m.id })
    return { ...s, p }
  }
  const ack = async (projectId: string, by: string, until: string, itemsAt: string[], signal = 'milestone_overdue' as const) =>
    (await db().insert(projectHealthAcks).values({ projectId, signal, reason: 'El client ho sap', until, levelAt: 'at_risk', itemsAt, createdBy: by }).returning())[0]!

  it('an acknowledged signal does not count; reaching `until` ends it (expired) and it counts again', async () => {
    const { ana, p } = await overdue()
    const h0 = await getProjectHealth(ana, p.id)
    const key = signal(h0, 'milestone_overdue')!.items.map(i => `${i.type}:${i.id}`)
    const a = await ack(p.id, ana.userId, addDays(await today(), 3), key)
    const h = await getProjectHealth(ana, p.id)
    expect(signal(h, 'milestone_overdue')).toMatchObject({ state: 'acknowledged', level: 'at_risk', acknowledgement: { id: a.id, reason: 'El client ho sap', createdByName: 'Ana' } })
    expect(h.level).toBe('on_track')
    await db().update(projectHealthAcks).set({ until: await today() }).where(eq(projectHealthAcks.id, a.id))
    expect((await getProjectHealth(ana, p.id)).level).toBe('at_risk')
    const [ended] = await db().select().from(projectHealthAcks).where(eq(projectHealthAcks.id, a.id))
    expect(ended).toMatchObject({ endReason: 'expired' })
    expect(ended!.endedAt).not.toBeNull()
  })

  it('an evaluation that read its facts before an acknowledgement never overwrites the reading made after it', async () => {
    const { ana, p } = await overdue()
    const h0 = await getProjectHealth(ana, p.id)
    expect(h0.level).toBe('at_risk')
    const items = signal(h0, 'milestone_overdue')!.items.map(i => `${i.type}:${i.id}`)
    const waiting = async () => ((await db().execute(sql`select count(*)::int as n from pg_locks where not granted`)).rows[0] as { n: number }).n
    async function until(n: number) {
      for (let i = 0; i < 250 && (await waiting()) < n; i++) await new Promise(r => setTimeout(r, 20))
      expect(await waiting()).toBeGreaterThanOrEqual(n)
    }
    // Hold the stored reading: the first evaluation reads its facts (no acknowledgement yet) and stops before writing.
    let release!: () => void
    let locked!: () => void
    const held = new Promise<void>((r) => { release = r })
    const isLocked = new Promise<void>((r) => { locked = r })
    const blocker = db().transaction(async (tx) => {
      await tx.execute(sql`lock table project_health in access exclusive mode`)
      locked()
      await held
    })
    await isLocked
    const first = getProjectHealth(ana, p.id)
    await until(1)
    // Meanwhile the signal is acknowledged and evaluated again: that evaluation waits its turn.
    await ack(p.id, ana.userId, addDays(await today(), 5), items)
    const second = getProjectHealth(ana, p.id)
    await until(2)
    release()
    await blocker
    await first
    expect((await second).level).toBe('on_track')
    // The stored reading is the acknowledged one: no stale write after it, no fake «worsened» change or event.
    const [stored] = await db().select().from(projectHealth).where(eq(projectHealth.projectId, p.id))
    expect(stored).toMatchObject({ level: 'on_track', signals: [] })
    const rows = await db().select().from(projectHealthChanges).where(eq(projectHealthChanges.projectId, p.id))
    expect(rows.map(r => [r.from, r.to]).sort()).toEqual([['at_risk', 'on_track'], [null, 'at_risk']].sort())
    expect(await db().select().from(automationEvents).where(eq(automationEvents.type, 'project.health_worsened'))).toHaveLength(0)
    expect((await getProjectHealth(ana, p.id)).level).toBe('on_track')
  })

  it('a new element ends it (worsened)', async () => {
    const { ana, p } = await overdue()
    const a = await ack(p.id, ana.userId, addDays(await today(), 10), ['milestone:00000000-0000-0000-0000-000000000000'])
    expect((await getProjectHealth(ana, p.id)).level).toBe('at_risk')
    expect((await db().select().from(projectHealthAcks).where(eq(projectHealthAcks.id, a.id)))[0]).toMatchObject({ endReason: 'worsened' })
  })
})

describe('state changes, notice and trigger (OR-4)', () => {
  async function rule(actor: Actor, input: Omit<RuleInputT, 'name' | 'scope' | 'conditions'> & Partial<RuleInputT>) {
    const r = await createRule(actor, { name: 'R', scope: 'installation', conditions: [], ...input } as RuleInputT)
    return setRuleStatus(actor, r.id, (await getRule(actor, r.id)).version, 'enabled')
  }
  const changes = (projectId: string) => db().select().from(projectHealthChanges).where(eq(projectHealthChanges.projectId, projectId))
  const healthNotices = (userId: string) => db().select().from(notifications).where(and(eq(notifications.userId, userId), eq(notifications.kind, 'project_health')))

  it('B6/B7: first reading is the start; a change records one row (also with two evaluations at once), notifies the owner once a day and emits the event', async () => {
    const { admin, ana, area } = await setup()
    const p = await project(admin, area.id, { ownerId: ana.userId })
    const t = await createTask(ana, p.id, { title: 'Logo' })
    expect(await runHealthCheck()).toBe(1)
    expect(await changes(p.id)).toHaveLength(1)
    expect((await changes(p.id))[0]).toMatchObject({ from: null, to: 'on_track' })
    // Nothing new: no row, and the scheduler waits an hour.
    expect(await runHealthCheck()).toBe(0)
    await getProjectHealth(ana, p.id)
    expect(await changes(p.id)).toHaveLength(1)

    await db().update(tasks).set({ status: 'blocked', statusChangedAt: ago(10) }).where(eq(tasks.id, t.id))
    // Two readers and the scheduler (its hour is up) at once: one change, one notice, one event.
    await db().update(projectHealth).set({ evaluatedAt: ago(1 / 12) }).where(eq(projectHealth.projectId, p.id))
    await Promise.all([getProjectHealth(ana, p.id), getProjectHealth(admin, p.id), runHealthCheck()])
    const rows = await changes(p.id)
    expect(rows).toHaveLength(2)
    expect(rows.find(r => r.from === 'on_track')).toMatchObject({ to: 'at_risk', signals: [{ code: 'tasks_blocked', level: 'at_risk', items: [`task:${t.id}`] }] })
    const notes = await healthNotices(ana.userId)
    expect(notes).toHaveLength(1)
    expect(notes[0]).toMatchObject({ title: 'Web Acme: en risc', path: `/projects/${p.id}?tab=summary`, resourceId: p.id })
    const evs = await db().select().from(automationEvents).where(eq(automationEvents.type, 'project.health_worsened'))
    expect(evs).toHaveLength(1)
    expect(evs[0]!.data).toEqual({ from: 'on_track', to: 'at_risk', signals: ['tasks_blocked'] })

    // Worse again the same day (off track): a row and an event, but no second notice.
    await updateProject(admin, p.id, (await getProject(admin, p.id)).version, { dueDate: addDays(await today(), -1) })
    expect((await getProjectHealth(ana, p.id)).level).toBe('off_track')
    expect(await changes(p.id)).toHaveLength(3)
    expect(await healthNotices(ana.userId)).toHaveLength(1)
    expect(await db().select().from(automationEvents).where(eq(automationEvents.type, 'project.health_worsened'))).toHaveLength(2)

    // Better: a row, no notice, no event (B7).
    await db().update(tasks).set({ status: 'done' }).where(eq(tasks.id, t.id))
    expect((await getProjectHealth(ana, p.id)).level).toBe('on_track')
    expect(await changes(p.id)).toHaveLength(4)
    expect(await db().select().from(automationEvents).where(eq(automationEvents.type, 'project.health_worsened'))).toHaveLength(2)
    const list = await listHealthChanges(ana, p.id)
    expect(list.map(c => [c.from, c.to])).toEqual([['off_track', 'on_track'], ['at_risk', 'off_track'], ['on_track', 'at_risk'], [null, 'on_track']])
    expect(list[1]!.signals).toEqual([{ code: 'project_due', level: 'off_track' }, { code: 'tasks_blocked', level: 'at_risk' }])
    expect(await listHealthChanges(ana, p.id, { limit: 1 })).toHaveLength(1)
  })

  it('the catalogue\'s example rule fires when a project goes at risk; `level: off_track` waits for off track', async () => {
    const { admin, ana, area } = await setup()
    const p = await project(admin, area.id, { ownerId: ana.userId })
    const t = await createTask(ana, p.id, { title: 'Logo' })
    await getProjectHealth(ana, p.id)
    await rule(admin, { trigger: { type: 'project.health_worsened', params: { level: 'at_risk' } }, actions: [{ kind: 'notify', roles: ['project_owner'], userIds: [], text: 'La salut de {project.name} ha empitjorat' }] })
    await rule(admin, { trigger: { type: 'project.health_worsened', params: { level: 'off_track' } }, actions: [{ kind: 'notify', roles: ['project_owner'], userIds: [], text: 'Fora de pla: {project.name}' }] })
    await db().update(tasks).set({ status: 'blocked', statusChangedAt: ago(10) }).where(eq(tasks.id, t.id))
    await getProjectHealth(ana, p.id)
    await runAutomations()
    const auto = () => db().select({ title: notifications.title }).from(notifications).where(and(eq(notifications.userId, ana.userId), eq(notifications.kind, 'automation')))
    expect((await auto()).map(n => n.title)).toEqual(['La salut de Web Acme ha empitjorat'])
    await updateProject(admin, p.id, (await getProject(admin, p.id)).version, { dueDate: addDays(await today(), -1) })
    await getProjectHealth(ana, p.id)
    await runAutomations()
    expect((await auto()).map(n => n.title).sort()).toEqual(['Fora de pla: Web Acme', 'La salut de Web Acme ha empitjorat', 'La salut de Web Acme ha empitjorat'])
  })

  it('a project without an owner who can be notified still records its change', async () => {
    const { admin, ana, area } = await setup()
    const p = await project(admin, area.id, { ownerId: ana.userId })
    const t = await createTask(ana, p.id, { title: 'Logo' })
    await getProjectHealth(admin, p.id)
    await setAreaMember(admin, area.id, ana.userId, false) // the owner no longer sees it
    await db().update(tasks).set({ status: 'blocked', statusChangedAt: ago(10) }).where(eq(tasks.id, t.id))
    expect((await getProjectHealth(admin, p.id)).level).toBe('at_risk')
    expect(await healthNotices(ana.userId)).toHaveLength(0)
    expect(await changes(p.id)).toHaveLength(2)
  })
})

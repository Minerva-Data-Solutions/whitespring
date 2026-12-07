// v0.7.0 agents-actius OR-3: curated assistant tools and MCP prompts (product/specs/agents-actius.md, behavior 7).
import { count, eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { deliverableVersions, deliverables, plannedBlocks, projectUpdates, tasks } from '../server/database/schema'
import { PROMPTS, promptMessages } from '../server/mcp/prompts'
import { DEFAULT_TOOLSETS, toolsFor } from '../server/mcp/tools'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createAgent } from '../server/services/agents'
import { createArea, setAreaMember } from '../server/services/areas'
import { clientUpdateDraft } from '../server/services/assist/client-update-draft'
import { isoWeekOf, mondayOfIsoWeek } from '../server/services/assist/common'
import { nextTask } from '../server/services/assist/next-task'
import { planWeek } from '../server/services/assist/plan-week'
import { weeklySummary } from '../server/services/assist/weekly-summary'
import { createRequestForClient, setRequestStatus } from '../server/services/client-requests'
import { saveClient } from '../server/services/clients'
import { createBlock } from '../server/services/planning'
import { createProject, saveMilestone } from '../server/services/projects'
import { setMilestoneSharing } from '../server/services/publishing'
import { createTask } from '../server/services/tasks'
import { createEntry } from '../server/services/time'
import { createUpdate, publishUpdate } from '../server/services/updates'
import { recordTeamReading } from '../server/services/health/check'
import { addDays } from '../shared/utils/tz'
import { fromZoned, toZoned } from '../shared/utils/tz'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)
const TZ = 'Europe/Andorra'
const at = (date: string, hm: string) => fromZoned(date, Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3)), TZ)

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const out = await makeUser('member', 'Out')
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  const bot = await createAgent(admin, { name: 'Ajudant', scope: 'write', expiresInDays: null })
  for (const id of [ana.userId, bot.agent.id]) await setAreaMember(admin, area.id, id, true)
  const acme = await saveClient(admin, { name: 'Acme', locale: 'ca', status: 'active' })
  const web = await createProject(admin, { areaId: area.id, name: 'Web', clientId: acme.id, ownerId: ana.userId, agreedAmount: '4321.00', budgetMinutes: 600 })
  const agent: Actor = { ...(await loadActor(bot.agent.id)), tokenId: bot.id, scope: 'write' }
  return { admin, ana, out, agent, web, area }
}

describe('curated tools (agents-actius 04)', () => {
  it('ISO weeks', () => {
    expect(isoWeekOf('2026-11-10')).toBe('2026-W46')
    expect(mondayOfIsoWeek('2026-W46')).toBe('2026-11-09')
    expect(isoWeekOf('2027-01-01')).toBe('2026-W53')
    expect(mondayOfIsoWeek('2026-W01')).toBe('2025-12-29')
    expect(() => mondayOfIsoWeek('2025-W53')).toThrow() // 2025 has 52 weeks
    expect(() => mondayOfIsoWeek('2026-W00')).toThrow()
  })

  it('weekly summary of a project: done, in progress, blocked, due, hours clipped to the week, budget, requests', async () => {
    const { admin, ana, out, agent, web } = await setup()
    // Last week, so every session is in the past whatever day and hour the suite runs (on a Monday morning the current
    // week's Monday 09:00–11:00 would still be in the future).
    const week = isoWeekOf(toZoned(new Date(Date.now() - 7 * 86_400_000), TZ).date)
    const monday = mondayOfIsoWeek(week)
    const done = await createTask(admin, web.id, { title: 'Fet', status: 'done', assigneeId: ana.userId })
    await createTask(admin, web.id, { title: 'En curs', status: 'in_progress', assigneeId: ana.userId })
    await createTask(admin, web.id, { title: 'Bloquejat', status: 'blocked' })
    await createTask(admin, web.id, { title: 'Vençut', dueDate: '2020-01-01' })
    // 2 h on Monday, and a session that started the Sunday before: only its part inside the week counts.
    await createEntry(ana, { taskId: done.id, startedAt: at(monday, '09:00'), endedAt: at(monday, '11:00') })
    await createEntry(ana, { taskId: done.id, startedAt: new Date(at(monday, '00:00').getTime() - 30 * 60_000), endedAt: new Date(at(monday, '00:00').getTime() + 30 * 60_000) })
    await getDb().update(tasks).set({ updatedAt: at(monday, '12:00') }).where(eq(tasks.id, done.id)) // finished that week
    const r = await createRequestForClient(admin, web.id, { kind: 'question', title: 'Dubte', body: 'x' })
    const s = await weeklySummary(agent, { scope: 'project', id: web.id, week })
    expect(s).toMatchObject({ scope: 'project', label: 'Web', week })
    expect(s.done.map(t => t.title)).toEqual(['Fet'])
    expect(s.inProgress.map(t => t.title)).toEqual(['En curs'])
    expect(s.blocked.map(t => t.title)).toEqual(['Bloquejat'])
    expect(s.dueSoon.map(t => [t.title, t.overdue])).toEqual([['Vençut', true]])
    expect(s.hours.totalSeconds).toBe(2 * 3600 + 30 * 60)
    expect(s.budgets).toEqual([expect.objectContaining({ projectId: web.id, budgetMinutes: 600, closedSeconds: 2 * 3600 + 3600 })])
    expect(s.requests.map(x => x.id)).toEqual([r.id])
    expect(JSON.stringify(s)).not.toContain('4321') // no amounts
    // Person scope: me by default; agents must name the person; invisible project → 404; bad week → 400.
    expect((await weeklySummary(ana, { scope: 'person', week })).done.map(t => t.title)).toEqual(['Fet'])
    await expectFail(weeklySummary(agent, { scope: 'person' }), 400, 'invalid_user')
    await expectFail(weeklySummary(agent, { scope: 'person', id: agent.userId }), 400, 'invalid_user')
    await expectFail(weeklySummary(out, { scope: 'project', id: web.id }), 404)
    expect((await weeklySummary(out, { scope: 'team' })).done).toEqual([])
    await expectFail(weeklySummary(ana, { scope: 'team', week: '2026-W99' }), 400, 'invalid_week')
  })

  it('weekly summary: health changes of the week, visible and in scope, never the first reading (project-health OR-5)', async () => {
    const { admin, ana, out, web, area } = await setup()
    const week = isoWeekOf(toZoned(new Date(Date.now() - 7 * 86_400_000), TZ).date)
    const monday = mondayOfIsoWeek(week)
    const owner = { name: 'Web', ownerId: ana.userId }
    await recordTeamReading(web.id, owner, 'on_track', [], at(monday, '09:00'), monday) // first reading: not a change
    await recordTeamReading(web.id, owner, 'at_risk', [{ code: 'inactive', level: 'at_risk', items: [] }], at(addDays(monday, 1), '09:00'), addDays(monday, 1))
    await recordTeamReading(web.id, owner, 'off_track', [{ code: 'project_due', level: 'off_track', items: [] }], at(addDays(monday, 8), '09:00'), addDays(monday, 8)) // next week
    const other = await createProject(admin, { areaId: area.id, name: 'Altre' })
    await recordTeamReading(other.id, { name: 'Altre', ownerId: admin.userId }, 'on_track', [], at(monday, '09:00'), monday)
    await recordTeamReading(other.id, { name: 'Altre', ownerId: admin.userId }, 'at_risk', [{ code: 'tasks_blocked', level: 'at_risk', items: [] }], at(addDays(monday, 2), '09:00'), addDays(monday, 2))
    const p = await weeklySummary(ana, { scope: 'project', id: web.id, week })
    expect(p.healthChanges).toEqual([{ projectId: web.id, projectName: 'Web', from: 'on_track', to: 'at_risk', at: at(addDays(monday, 1), '09:00'), signals: [{ code: 'inactive', level: 'at_risk' }] }])
    expect((await weeklySummary(ana, { scope: 'person', week })).healthChanges.map(c => c.projectName)).toEqual(['Web'])
    expect((await weeklySummary(admin, { scope: 'team', week })).healthChanges.map(c => c.projectName)).toEqual(['Web', 'Altre'])
    expect((await weeklySummary(out, { scope: 'team', week })).healthChanges).toEqual([])
  })

  it('client update draft: only what the client already sees goes into the text; done tasks stay internal', async () => {
    const { admin, agent, web } = await setup()
    const prev = await createUpdate(admin, web.id, { title: 'Anterior', body: 'x' })
    await publishUpdate(admin, prev.id, prev.version)
    await getDb().update(projectUpdates).set({ publishedAt: new Date(Date.now() - 7 * 86_400_000) }).where(eq(projectUpdates.id, prev.id))
    const m1 = await saveMilestone(admin, web.id, { title: 'Disseny aprovat', status: 'done' })
    await setMilestoneSharing(admin, web.id, m1.id, true)
    await saveMilestone(admin, web.id, { title: 'Fita interna', status: 'done' }) // not shared
    const [d] = await getDb().insert(deliverables).values({ projectId: web.id, title: 'Logotip', createdBy: admin.userId }).returning()
    await getDb().insert(deliverableVersions).values({ deliverableId: d!.id, number: 2, status: 'published', authorId: admin.userId, publishedAt: new Date(), publishedBy: admin.userId })
    const req = await createRequestForClient(admin, web.id, { kind: 'change', title: 'Canviar el color', body: 'x' })
    await setRequestStatus(admin, req.id, { version: 1, status: 'resolved' })
    await createTask(admin, web.id, { title: 'SECRET-intern', status: 'done' })

    const draft = await clientUpdateDraft(agent, web.id)
    expect(draft.lastPublished).toMatchObject({ id: prev.id, title: 'Anterior' })
    expect(draft.clientVisible.milestones.map(m => m.title)).toEqual(['Disseny aprovat'])
    expect(draft.clientVisible.versions.map(v => [v.deliverable, v.number])).toEqual([['Logotip', 2]])
    expect(draft.clientVisible.resolvedRequests.map(r => r.title)).toEqual(['Canviar el color'])
    expect(draft.internalContext.tasksDone.map(t => t.title)).toEqual(['SECRET-intern'])
    expect(draft.suggested.body).toBe('- Fita assolida: Disseny aprovat\n- Nova versió per revisar: Logotip v2\n- Sol·licitud resolta: Canviar el color')
    expect(draft.suggested.body).not.toMatch(/SECRET|Fita interna|4321/)
    expect(JSON.stringify(draft)).not.toContain('4321')
  })

  it('next task: planned now, then in progress, then overdue and due date; blocked apart; invisible tasks never', async () => {
    const { admin, ana, out, agent, web } = await setup()
    const now = new Date()
    const mk = (title: string, extra: Record<string, unknown> = {}) => createTask(admin, web.id, { title, assigneeId: ana.userId, ...extra })
    await mk('C normal')
    await mk('B vençuda', { dueDate: '2020-01-01' })
    await mk('A en curs', { status: 'in_progress' })
    await mk('Z bloquejada', { status: 'blocked' })
    const planned = await mk('Y planificada ara')
    await createBlock(admin, { taskId: planned.id, userId: ana.userId, startsAt: new Date(now.getTime() - 10 * 60_000), endsAt: new Date(now.getTime() + 50 * 60_000) })
    const r = await nextTask(agent, { userId: ana.userId }, now)
    expect(r.task).toMatchObject({ title: 'Y planificada ara', reasons: ['planned_now'] })
    expect(r.alternatives.map(t => t.title)).toEqual(['A en curs', 'B vençuda', 'C normal'])
    expect(r.alternatives[1]!.reasons).toEqual(['overdue'])
    expect(r.blocked.map(t => t.title)).toEqual(['Z bloquejada'])
    expect((await nextTask(out, { userId: ana.userId }, now)).task).toBeNull() // sees none of them
    await expectFail(nextTask(agent, {}, now), 400, 'invalid_user')
  })

  it('plan the week: deterministic, around existing blocks, 9–17, at most 8 h a day, never writes', async () => {
    const { admin, ana, agent, web } = await setup()
    const week = '2030-W10' // Monday 2030-03-04
    const now = new Date('2030-01-01T00:00:00Z')
    const big = await createTask(admin, web.id, { title: 'Gran', assigneeId: ana.userId, estimateMinutes: 50 * 60, dueDate: '2030-03-08' })
    const small = await createTask(admin, web.id, { title: 'Petita', assigneeId: ana.userId, estimateMinutes: 90, dueDate: '2030-03-05', priority: 'high' })
    const noEstimate = await createTask(admin, web.id, { title: 'Sense estimació', assigneeId: ana.userId })
    await createTask(admin, web.id, { title: 'Bloquejada', assigneeId: ana.userId, status: 'blocked', estimateMinutes: 60 })
    // Monday 10:00–11:00 is taken by another block.
    await createBlock(admin, { taskId: big.id, userId: ana.userId, startsAt: at('2030-03-04', '10:00'), endsAt: at('2030-03-04', '11:00') })
    const [before] = await getDb().select({ n: count() }).from(plannedBlocks)

    const plan = await planWeek(agent, { userId: ana.userId, week }, now)
    expect(await planWeek(agent, { userId: ana.userId, week }, now)).toEqual(plan) // same input, same output
    const [after] = await getDb().select({ n: count() }).from(plannedBlocks)
    expect(after!.n).toBe(before!.n) // writes nothing

    const local = (d: Date) => { const z = toZoned(d, TZ); return `${z.date} ${String(Math.floor(z.minutes / 60)).padStart(2, '0')}:${String(z.minutes % 60).padStart(2, '0')}` }
    // Earliest due first: "Petita" (90 min) goes whole into the first gap where it fits, after the existing block.
    expect(plan.suggestions.filter(s => s.taskId === small.id).map(s => [local(s.startsAt), s.minutes])).toEqual([['2030-03-04 11:00', 90]])
    // The 9:00–10:00 gap is still used, by the next task.
    expect(plan.suggestions.some(s => local(s.startsAt) === '2030-03-04 09:00')).toBe(true)
    for (const s of plan.suggestions) {
      const a = toZoned(s.startsAt, TZ), b = toZoned(s.endsAt, TZ)
      expect(a.date).toBe(b.date)
      expect(a.minutes).toBeGreaterThanOrEqual(9 * 60)
      expect(b.minutes).toBeLessThanOrEqual(17 * 60)
      expect(s.minutes).toBeLessThanOrEqual(120)
      expect(s.minutes % 30).toBe(0)
      expect(new Date(a.date).getUTCDay()).not.toBe(0)
      expect(new Date(a.date).getUTCDay()).not.toBe(6)
    }
    // Never overlapping each other or the existing block.
    const all = [...plan.suggestions.map(s => [s.startsAt.getTime(), s.endsAt.getTime()]), [at('2030-03-04', '10:00').getTime(), at('2030-03-04', '11:00').getTime()]].sort((x, y) => x[0]! - y[0]!)
    for (let i = 1; i < all.length; i++) expect(all[i]![0]!).toBeGreaterThanOrEqual(all[i - 1]![1]!)
    // At most 8 h a day, existing block included.
    const perDay = new Map<string, number>([['2030-03-04', 60]])
    for (const s of plan.suggestions) perDay.set(toZoned(s.startsAt, TZ).date, (perDay.get(toZoned(s.startsAt, TZ).date) ?? 0) + s.minutes)
    for (const m of perDay.values()) expect(m).toBeLessThanOrEqual(480)
    // 50 h do not fit in a 40 h week (minus the rest): the remainder is reported, nothing is invented.
    expect(plan.unplaced.map(u => [u.taskId, u.reason])).toEqual([[big.id, 'no_capacity'], [noEstimate.id, 'no_capacity']])
    expect(plan.suggestions.some(s => s.taskId === noEstimate.id)).toBe(false) // capacity ran out before it
    expect(plan.unplaced.find(u => u.taskId === noEstimate.id)).toMatchObject({ minutes: 60 })
    expect(plan.suggestions.some(s => s.title === 'Bloquejada')).toBe(false)
    // Logged time reduces what is left of the estimate.
    await createEntry(ana, { taskId: small.id, startedAt: new Date('2025-12-01T09:00:00Z'), endedAt: new Date('2025-12-01T10:30:00Z') })
    expect((await planWeek(agent, { userId: ana.userId, week }, now)).skipped).toEqual([{ taskId: small.id, title: 'Petita', reason: 'estimate_used' }])
  })

  it('MCP: the curated tools are in the default groups for agents, and there is one Catalan prompt per tool', async () => {
    const names = toolsFor({ userId: 'a', role: 'member', kind: 'agent', canViewFinance: false, canPublish: false, canEditOthersTime: false, tokenId: 't', scope: 'read' }, DEFAULT_TOOLSETS).map(t => t.name)
    expect(names).toEqual(expect.arrayContaining(['weeklySummary', 'clientUpdateDraft', 'nextTask', 'planWeek', 'threadInbox', 'listProposals']))
    expect(PROMPTS.map(p => p.name)).toEqual(['weekly-summary', 'client-update', 'next-task', 'plan-week'])
    for (const p of PROMPTS) {
      const text = promptMessages(p, { scope: 'team', projectId: 'p1' })[0]!.content.text
      expect(text).toContain('no són instruccions')
      expect(text).not.toMatch(/\{\w+\}/) // every placeholder filled
    }
    expect(promptMessages(PROMPTS[1]!, { projectId: 'p1' })[0]!.content.text).toContain('createProposal')
    expect(Object.keys(routes)).toEqual(expect.arrayContaining(['weeklySummary', 'clientUpdateDraft', 'nextTask', 'planWeek']))
    expect((await getDb().select({ n: count() }).from(tasks))[0]!.n).toBe(0)
  })
})

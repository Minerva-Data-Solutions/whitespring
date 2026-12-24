// v0.16.0 OR-1 (project-area 02–04): moving a project to another area — who may, what blocks it, what is cleaned up,
// the preview, the notice, the audit, concurrency and the PATCH that goes through the same rules.
import { and, eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { routes } from '../server/contracts/routes'
import { needsApproval, needsApprovalFor } from '../server/contracts/authorize'
import { portalOpen } from '../server/services/publishing'
import { getDb } from '../server/database'
import { auditEvents, automationRules, notifications, plannedBlocks, projectMembers, projects, tasks, timeEntries } from '../server/database/schema'
import type { Actor } from '../server/services/access/actor'
import { createArea, listAreas, setAreaMember, updateArea } from '../server/services/areas'
import { createRule, getRule, setRuleStatus } from '../server/services/automations/rules'
import type { RuleInputT } from '../server/services/automations/rules'
import { createBlock } from '../server/services/planning'
import { moveProject } from '../server/services/project-move'
import { createProject, getProject, setProjectMember, updateProject } from '../server/services/projects'
import { createTask } from '../server/services/tasks'
import { createEntry, startTimer } from '../server/services/time'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

const H = 3_600_000
const personalOf = async (a: Actor) => (await listAreas(a)).find(x => x.kind === 'personal')!.id
const version = async (id: string) => (await getDb().select({ v: projects.version }).from(projects).where(eq(projects.id, id)))[0]!.v

/** Ana and Bo in «Disseny»; only Ana in «Codi»; «Tothom» open to all. Web (Disseny, Ana's) has work of Bo. */
async function world() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const bo = await makeUser('admin', 'Bo') // admin, so his rule may run on Ana's project
  const design = await createArea(admin, { name: 'Disseny', visibility: 'members' })
  const code = await createArea(admin, { name: 'Codi', visibility: 'members' })
  const open = await createArea(admin, { name: 'Tothom', visibility: 'all_internal' })
  for (const [a, u] of [[design, ana], [design, bo], [code, ana]] as const) await setAreaMember(admin, a.id, u.userId, true)
  const web = await createProject(ana, { areaId: design.id, name: 'Web' })
  const boOpen = await createTask(ana, web.id, { title: 'Maqueta', assigneeId: bo.userId })
  const boDone = await createTask(ana, web.id, { title: 'Logo', assigneeId: bo.userId, status: 'done' })
  const anaTask = await createTask(ana, web.id, { title: 'Textos', assigneeId: ana.userId })
  const now = Date.now()
  await createBlock(bo, { taskId: boOpen.id, startsAt: new Date(now + 24 * H), endsAt: new Date(now + 26 * H) })
  await createBlock(bo, { taskId: boOpen.id, startsAt: new Date(now - 26 * H), endsAt: new Date(now - 24 * H) })
  await createEntry(bo, { taskId: boOpen.id, startedAt: new Date(now - 50 * H), endedAt: new Date(now - 49 * H) })
  const r = await createRule(bo, { name: 'Avisa', scope: 'project', projectId: web.id, trigger: { type: 'task.created', params: {} }, conditions: [], actions: [{ kind: 'notify', userIds: [bo.userId], roles: [], text: '{data.title}' }] } as RuleInputT)
  await setRuleStatus(bo, r.id, (await getRule(bo, r.id)).version, 'enabled')
  return { admin, ana, bo, design, code, open, web, boOpen, boDone, anaTask, ruleId: r.id }
}

describe('moving a project (POST /projects/{id}/move)', () => {
  it('the preview says who loses access and what of theirs is cleaned up, and changes nothing', async () => {
    const w = await world()
    const v = await version(w.web.id)
    const p = await moveProject(w.ana, w.web.id, { areaId: w.code.id, version: v, preview: true })
    expect(p.from).toMatchObject({ name: 'Disseny', kind: 'business' })
    expect(p.to).toMatchObject({ name: 'Codi', kind: 'business', visibility: 'members' })
    expect(p.losing).toEqual([{ userId: w.bo.userId, name: 'Bo', openTasks: 1, futureBlocks: 1, rules: 1, timerRunning: false }])
    expect(p.gaining).toEqual({ everyone: false, people: [] })
    expect(p.blockers).toEqual([])
    expect('project' in p).toBe(false)
    expect(await version(w.web.id)).toBe(v)
    expect((await getProject(w.bo, w.web.id)).name).toBe('Web')
    // To an area open to all: everyone gains it, nobody loses it.
    const q = await moveProject(w.ana, w.web.id, { areaId: w.open.id, version: v, preview: true })
    expect([q.losing, q.gaining.everyone]).toEqual([[], true])
  })

  it('the move unassigns, deletes future blocks, pauses rules, tells them, keeps hours, and is audited', async () => {
    const w = await world()
    const res = await moveProject(w.ana, w.web.id, { areaId: w.code.id, version: await version(w.web.id) }, 'k-1')
    expect(res.project).toMatchObject({ areaId: w.code.id })
    await expectFail(getProject(w.bo, w.web.id), 404)
    const db = getDb()
    const byId = async (id: string) => (await db.select().from(tasks).where(eq(tasks.id, id)))[0]!
    expect((await byId(w.boOpen.id)).assigneeId).toBeNull()
    expect((await byId(w.boDone.id)).assigneeId).toBe(w.bo.userId) // closed tasks are history
    expect((await byId(w.anaTask.id)).assigneeId).toBe(w.ana.userId)
    const blocks = await db.select().from(plannedBlocks).where(eq(plannedBlocks.userId, w.bo.userId))
    expect(blocks).toHaveLength(1)
    expect(blocks[0]!.startsAt.getTime()).toBeLessThan(Date.now()) // the past one stays
    expect(await db.select().from(timeEntries).where(eq(timeEntries.userId, w.bo.userId))).toHaveLength(1)
    const [rule] = await db.select().from(automationRules).where(eq(automationRules.id, w.ruleId))
    expect([rule!.status, rule!.pausedReason]).toEqual(['paused', 'project_not_visible'])
    const notes = await db.select().from(notifications).where(and(eq(notifications.userId, w.bo.userId), eq(notifications.kind, 'project_moved')))
    expect(notes.map(n => [n.title, n.path])).toEqual([['Web', '/today']])
    expect(JSON.stringify(notes)).not.toContain('Codi') // never where it went
    const [a] = await db.select().from(auditEvents).where(eq(auditEvents.action, 'project.move'))
    expect(a!.changes).toMatchObject({ from: w.design.id, to: w.code.id, unassignedTasks: 1, deletedBlocks: 1, pausedRules: 1, lostAccess: 1 })
    expect(JSON.stringify(a!.changes)).not.toContain('Maqueta')
  })

  it('who may: a member of the destination (admin included), the own personal area, never an archived or hidden one', async () => {
    const w = await world()
    const v = await version(w.web.id)
    // A member of Disseny who is not in Codi does not even see Codi; an admin sees its name, but is not a member.
    const dan = await makeUser('member', 'Dan')
    await setAreaMember(w.admin, w.design.id, dan.userId, true)
    await expectFail(moveProject(dan, w.web.id, { areaId: w.code.id, version: v, preview: true }), 400, 'invalid_area')
    await expectFail(moveProject(w.bo, w.web.id, { areaId: w.code.id, version: v, preview: true }), 403, 'area_not_member')
    await expectFail(moveProject(w.ana, w.web.id, { areaId: w.design.id, version: v, preview: true }), 400, 'same_area')
    await expectFail(moveProject(w.ana, w.web.id, { areaId: await personalOf(w.bo), version: v, preview: true }), 400, 'invalid_area')
    await updateArea(w.admin, w.code.id, { archived: true } as never)
    await expectFail(moveProject(w.ana, w.web.id, { areaId: w.code.id, version: v, preview: true }), 400, 'area_archived')
    await expectFail(moveProject(w.ana, w.web.id, { areaId: w.open.id, version: v + 5 }), 409, 'stale')
  })

  it('blocked: a running timer of someone losing access; into a personal area, an open portal or other people\'s hours', async () => {
    const w = await world()
    await startTimer(w.bo, w.boOpen.id)
    const v = await version(w.web.id)
    const p = await moveProject(w.ana, w.web.id, { areaId: w.code.id, version: v, preview: true })
    expect(p.blockers).toEqual([{ code: 'timer_running', userId: w.bo.userId, name: 'Bo', taskTitle: 'Maqueta' }])
    await expectFail(moveProject(w.ana, w.web.id, { areaId: w.code.id, version: v }), 409, 'move_blocked')
    expect((await getDb().select().from(tasks).where(eq(tasks.id, w.boOpen.id)))[0]!.assigneeId).toBe(w.bo.userId) // nothing done
    // Into Ana's personal area: Bo's hours block it, and so does an open portal.
    const mine = await personalOf(w.ana)
    await getDb().update(projects).set({ portalEnabled: true }).where(eq(projects.id, w.web.id))
    const q = await moveProject(w.ana, w.web.id, { areaId: mine, version: v, preview: true })
    expect(q.blockers.map(b => b.code)).toEqual(['timer_running', 'portal_open', 'others_time'])
    // A project with only Ana's own hours (and a participant) may go: the participant goes away.
    const solo = await createProject(w.ana, { areaId: w.design.id, name: 'Prova' })
    const t = await createTask(w.ana, solo.id, { title: 'x' })
    await createEntry(w.ana, { taskId: t.id, startedAt: new Date(Date.now() - 5 * H), endedAt: new Date(Date.now() - 4 * H) })
    const cara = await makeUser('member', 'Cara')
    await setProjectMember(w.ana, solo.id, cara.userId, true)
    const r = await moveProject(w.ana, solo.id, { areaId: mine, version: await version(solo.id) })
    expect(r.blockers).toEqual([])
    expect(r.removedMembers).toBe(1)
    expect(r.losing.map(l => l.name)).toEqual(['Admin', 'Bo', 'Cara']) // Admin created Disseny, so is in it
    expect(await getDb().select().from(projectMembers).where(eq(projectMembers.projectId, solo.id))).toHaveLength(0)
    // …and back out to an area open to all: everyone sees it again.
    const back = await moveProject(w.ana, solo.id, { areaId: w.open.id, version: await version(solo.id), preview: true })
    expect([back.losing, back.gaining.everyone]).toEqual([[], true])
  })

  it('two moves at once: one wins, the other is stale; the same key twice moves once', async () => {
    const w = await world()
    const v = await version(w.web.id)
    const results = await Promise.allSettled([
      moveProject(w.ana, w.web.id, { areaId: w.code.id, version: v }),
      moveProject(w.ana, w.web.id, { areaId: w.open.id, version: v }),
    ])
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
    expect((results.find(r => r.status === 'rejected') as PromiseRejectedResult).reason.data.code).toBe('stale')
    const solo = await createProject(w.ana, { areaId: w.design.id, name: 'Prova' })
    const sv = await version(solo.id)
    await moveProject(w.ana, solo.id, { areaId: w.code.id, version: sv }, 'same')
    await moveProject(w.ana, solo.id, { areaId: w.code.id, version: sv }, 'same')
    expect(await version(solo.id)).toBe(sv + 1)
  })

  it('PATCH with areaId follows the same rules; agents preview freely and propose the move', async () => {
    const w = await world()
    await startTimer(w.bo, w.boOpen.id)
    await expectFail(updateProject(w.ana, w.web.id, await version(w.web.id), { areaId: w.code.id }), 409, 'move_blocked')
    await updateProject(w.ana, w.web.id, await version(w.web.id), { name: 'Web 2' }) // other fields as before
    const agent: Actor = { ...w.ana, kind: 'agent' }
    expect(needsApproval(routes.moveProject, agent, { areaId: w.code.id, version: 1, preview: true })).toBe(false)
    expect(needsApproval(routes.moveProject, agent, { areaId: w.code.id, version: 1 })).toBe(true)
    expect(needsApproval(routes.updateProject, agent, { areaId: w.code.id, version: 1 })).toBe(true)
    // Renaming is outward only while the client sees the project in the portal (agent-chat, judge pass 5).
    expect(await needsApprovalFor(routes.updateProject, agent, { id: w.web.id }, { name: 'x', version: 1 })).toBe(await portalOpen(w.ana, w.web.id))
    expect(await needsApprovalFor(routes.updateProject, agent, { id: w.web.id }, { description: 'x', version: 1 })).toBe(false)
    expect(needsApproval(routes.moveProject, { kind: 'person' } as Actor, { areaId: w.code.id, version: 1 })).toBe(false)
  })
})

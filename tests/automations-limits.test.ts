// v0.9.0 OR-4 (automatitzacions): no rule can run away or stay broken in silence.
import { and, eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents, automationEvents, automationMarks, automationRuns, notifications, tasks } from '../server/database/schema'
import type { Actor } from '../server/services/access/actor'
import { createArea, setAreaMember } from '../server/services/areas'
import { createRule, getRule, listRuns, setRuleStatus } from '../server/services/automations/rules'
import { purgeAutomations, runAutomations } from '../server/services/automations/runner'
import type { RuleInputT } from '../server/services/automations/schemas'
import { createProject } from '../server/services/projects'
import { createTask, createTasksFromLines, updateTask } from '../server/services/tasks'
import { updateUser } from '../server/services/users'
import { makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const other = await makeUser('admin', 'Altra admin') // not in the area: cannot see the project or its rules
  const ana = await makeUser('member', 'Ana')
  const bru = await makeUser('member', 'Bru')
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  for (const id of [ana.userId, bru.userId]) await setAreaMember(admin, area.id, id, true)
  await setAreaMember(admin, area.id, admin.userId, true)
  const web = await createProject(admin, { areaId: area.id, name: 'Web', ownerId: ana.userId })
  return { admin, other, ana, bru, web }
}
async function enabled(actor: Actor, input: RuleInputT) {
  const r = await createRule(actor, input)
  return setRuleStatus(actor, r.id, (await getRule(actor, r.id)).version, 'enabled')
}
const kinds = async (userId: string, kind: string) => (await getDb().select().from(notifications).where(and(eq(notifications.userId, userId), eq(notifications.kind, kind as never)))).map(n => [n.title, n.path])

describe('pauses, limits and retention (automatitzacions OR-4)', () => {
  it('ten failed runs in a row pause the rule; creator and the admins who see it are told; re-enabling replays nothing', async () => {
    const { admin, other, ana, bru, web } = await setup()
    const r = await enabled(ana, {
      name: 'Reassigna', scope: 'project', projectId: web.id, trigger: { type: 'task.status_changed', params: {} },
      conditions: [{ field: 'data.to', op: 'in', values: ['in_review'] }],
      actions: [{ kind: 'task.update', assigneeId: bru.userId }],
    })
    await updateUser(admin, bru.userId, { active: false }) // every run now fails with invalid_user
    let t = await createTask(ana, web.id, { title: 'Logo' })
    for (let i = 0; i < 11; i++) {
      t = await updateTask(ana, t.id, t.version, { status: 'in_review' })
      t = await updateTask(ana, t.id, t.version, { status: 'in_progress' })
    }
    await runAutomations()
    const runs = await listRuns(ana, r.id)
    expect(runs.map(x => x.status)).toEqual(Array(10).fill('failed')) // the 11th never ran
    expect(await getRule(ana, r.id)).toMatchObject({ status: 'paused', pausedReason: 'too_many_failures' })
    expect(await kinds(ana.userId, 'automation_paused')).toEqual([['Reassigna', `/projects/${web.id}`]])
    expect(await kinds(admin.userId, 'automation_paused')).toEqual([['Reassigna', `/projects/${web.id}`]])
    expect(await kinds(other.userId, 'automation_paused')).toEqual([]) // cannot see that project
    expect((await getDb().select().from(auditEvents).where(and(eq(auditEvents.resourceId, r.id), eq(auditEvents.action, 'automation.pause')))).map(a => a.changes)).toEqual([{ reason: 'too_many_failures' }])
    // Fixed and re-enabled: the failure count restarts and events from while it was paused are not replayed.
    await updateUser(admin, bru.userId, { active: true })
    const on = await setRuleStatus(ana, r.id, (await getRule(ana, r.id)).version, 'enabled')
    expect(on).toMatchObject({ status: 'enabled', pausedReason: null })
    await runAutomations()
    expect(await listRuns(ana, r.id)).toHaveLength(10)
    t = await updateTask(ana, t.id, t.version, { status: 'in_review' })
    await runAutomations()
    expect((await listRuns(ana, r.id))[0]).toMatchObject({ status: 'succeeded' })
    expect((await getDb().select().from(tasks).where(eq(tasks.id, t.id)))[0]!.assigneeId).toBe(bru.userId)
  })

  it('more than 100 runs in an hour: the extra run is throttled, the rule pauses and says why', async () => {
    const { ana, web } = await setup()
    const r = await enabled(ana, {
      name: 'Cada tasca', scope: 'project', projectId: web.id, trigger: { type: 'task.created', params: {} }, conditions: [],
      actions: [{ kind: 'notify', userIds: [ana.userId], roles: [], text: '{data.title}' }],
    })
    await createTasksFromLines(ana, web.id, Array.from({ length: 103 }, (_, i) => `T${i}`))
    await runAutomations(30)
    const runs = await listRuns(ana, r.id, { limit: 200 })
    expect(runs.filter(x => x.status === 'succeeded')).toHaveLength(100)
    expect(runs.filter(x => x.status === 'throttled').map(x => x.errorCode)).toEqual(['rate_limited'])
    expect(await getRule(ana, r.id)).toMatchObject({ status: 'paused', pausedReason: 'rate_limited' })
    expect(await kinds(ana.userId, 'automation')).toHaveLength(100)
    expect(await kinds(ana.userId, 'automation_paused')).toHaveLength(1)
  }, 60_000) // 103 tasks and 101 runs: under a second alone, but over the default 20 s on a very loaded machine

  it('daily clean-up: runs after 90 days, processed events after 7, old schedule and due marks; threshold marks stay', async () => {
    const { ana, web } = await setup()
    const r = await enabled(ana, {
      name: 'R', scope: 'project', projectId: web.id, trigger: { type: 'task.created', params: {} }, conditions: [],
      actions: [{ kind: 'notify', userIds: [ana.userId], roles: [], text: 'x' }],
    })
    await createTask(ana, web.id, { title: 'A' })
    await runAutomations()
    const db = getDb()
    const now = new Date('2027-06-01T00:00:00Z')
    const old = new Date('2027-01-01T00:00:00Z')
    await db.update(automationRuns).set({ createdAt: old })
    await db.update(automationEvents).set({ processedAt: old })
    await db.insert(automationMarks).values([
      { ruleId: r.id, key: 'schedule:2026-12-01 09:00', createdAt: old },
      { ruleId: r.id, key: 'due:x:2026-12-01', createdAt: old },
      { ruleId: r.id, key: 'threshold:1:80', createdAt: old },
      { ruleId: r.id, key: 'schedule:2027-05-31 09:00', createdAt: new Date('2027-05-31T07:00:00Z') },
    ])
    expect(await purgeAutomations(now)).toEqual({ runs: 1, events: 1, marks: 2 })
    expect((await db.select().from(automationMarks)).map(m => m.key).sort()).toEqual(['schedule:2027-05-31 09:00', 'threshold:1:80'])
    expect(await listRuns(ana, r.id)).toEqual([])
  })
})

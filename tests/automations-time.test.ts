// v0.9.0 OR-3 (automatitzacions): scheduled rules, due dates and the hours threshold, with a controlled clock.
import { and, asc, eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { automationEvents, automationRules, notifications } from '../server/database/schema'
import type { Actor } from '../server/services/access/actor'
import { createArea, setAreaMember } from '../server/services/areas'
import { reviseBudget } from '../server/services/budgets'
import { createRule, getRule, listRuns, setRuleStatus } from '../server/services/automations/rules'
import { runAutomations } from '../server/services/automations/runner'
import { runDueRules, runScheduledRules, runsOn, runThresholdRules, slotInstant } from '../server/services/automations/schedule'
import type { RuleInputT } from '../server/services/automations/schemas'
import { createProject, getProject } from '../server/services/projects'
import { createTask, updateTask } from '../server/services/tasks'
import { createEntry } from '../server/services/time'
import { fromZoned } from '../shared/utils/tz'
import { makeUser, resetDb } from './helpers'

beforeEach(resetDb)
const TZ = 'Europe/Andorra'
const local = (date: string, hm: string) => fromZoned(date, Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3)), TZ)

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  await setAreaMember(admin, area.id, ana.userId, true)
  const web = await createProject(admin, { areaId: area.id, name: 'Web', ownerId: ana.userId, budgetMinutes: 600 })
  return { admin, ana, web }
}

/** Creates and enables a rule, then dates its last change back so the controlled clock is "after" it. */
async function rule(actor: Actor, input: Partial<RuleInputT> & Pick<RuleInputT, 'trigger'>, since = '2026-01-01T00:00:00Z') {
  const r = await createRule(actor, { name: 'R', scope: 'project', conditions: [], actions: [{ kind: 'notify', userIds: [actor.userId], roles: [], text: 'x' }], ...input } as RuleInputT)
  await setRuleStatus(actor, r.id, (await getRule(actor, r.id)).version, 'enabled')
  await getDb().update(automationRules).set({ updatedAt: new Date(since) }).where(eq(automationRules.id, r.id))
  return r
}
const firedEvents = async (type: string) => (await getDb().select().from(automationEvents).where(eq(automationEvents.type, type)).orderBy(asc(automationEvents.occurredAt))).map(e => e.data)
const notices = (userId: string) => getDb().select().from(notifications).where(and(eq(notifications.userId, userId), eq(notifications.kind, 'automation')))

describe('time-based rules (automatitzacions OR-3)', () => {
  it('calendar helpers: last day of short months, ISO weekdays, DST gaps and repeats', () => {
    const monthly = { frequency: 'monthly' as const, time: '09:00', dayOfMonth: 31 }
    expect(['2026-02-27', '2026-02-28', '2026-04-30', '2026-05-30', '2026-05-31'].map(d => runsOn(monthly, d))).toEqual([false, true, true, false, true])
    expect(['2026-11-16', '2026-11-17'].map(d => runsOn({ frequency: 'weekly', time: '09:00', weekdays: [1] }, d))).toEqual([true, false])
    // 29 March 2026: 02:00 → 03:00 in Andorra. 02:30 does not exist: the first valid minute is 03:00 local (01:00 UTC).
    expect(slotInstant('2026-03-29', 150, TZ)!.toISOString()).toBe('2026-03-29T01:00:00.000Z')
    // 25 October 2026: 03:00 → 02:00. 02:30 happens twice: the first one (00:30 UTC).
    expect(slotInstant('2026-10-25', 150, TZ)!.toISOString()).toBe('2026-10-25T00:30:00.000Z')
  })

  it('a daily schedule fires once per slot, catches up at most once within 24 h, and never fires before it was enabled', async () => {
    const { ana, web } = await setup()
    await rule(ana, { projectId: web.id, trigger: { type: 'schedule.fired', params: { frequency: 'daily', time: '09:00' } }, actions: [{ kind: 'notify', userIds: [ana.userId], roles: [], text: 'Bon dia {project.name} ({data.scheduledFor})' }] }, '2026-03-01T00:00:00Z')
    expect(await runScheduledRules(local('2026-03-10', '08:59'))).toBe(1) // yesterday's 09:00 is < 24 h old: one catch-up
    expect(await runScheduledRules(local('2026-03-10', '08:59'))).toBe(0)
    expect(await runScheduledRules(local('2026-03-10', '09:00'))).toBe(1)
    expect(await runScheduledRules(local('2026-03-10', '20:00'))).toBe(0)
    // Down for two days: only the latest slot, once.
    expect(await runScheduledRules(local('2026-03-13', '10:00'))).toBe(1)
    expect((await firedEvents('schedule.fired')).map(d => d.scheduledFor)).toEqual(['2026-03-09 09:00', '2026-03-10 09:00', '2026-03-13 09:00'])
    await runAutomations()
    expect((await notices(ana.userId)).map(n => n.title)).toEqual(['Bon dia Web (2026-03-09 09:00)', 'Bon dia Web (2026-03-10 09:00)', 'Bon dia Web (2026-03-13 09:00)'])
    // A rule enabled after today's slot does not fire it.
    const late = await rule(ana, { projectId: web.id, trigger: { type: 'schedule.fired', params: { frequency: 'daily', time: '09:00' } } }, '2026-03-13T12:00:00Z')
    expect(await runScheduledRules(local('2026-03-13', '14:00'))).toBe(0)
    expect(await runScheduledRules(local('2026-03-14', '09:01'))).toBe(2) // both rules, once each
    expect((await listRuns(ana, late.id)).map(r => r.status)).toEqual(['pending']) // queued for the worker
  })

  it('across DST changes a schedule fires exactly once per local day', async () => {
    const { ana, web } = await setup()
    await rule(ana, { projectId: web.id, trigger: { type: 'schedule.fired', params: { frequency: 'daily', time: '02:30' } } }, '2026-03-28T00:00:00Z')
    expect(await runScheduledRules(new Date('2026-03-29T00:59:00Z'))).toBe(1) // 28th's slot (catch-up)
    expect(await runScheduledRules(new Date('2026-03-29T01:00:00Z'))).toBe(1) // 29th: 03:00 local
    await getDb().update(automationRules).set({ updatedAt: new Date('2026-10-24T00:00:00Z') })
    expect(await runScheduledRules(new Date('2026-10-25T00:31:00Z'))).toBe(1) // the first 02:30 (only the latest slot ever fires)
    expect(await runScheduledRules(new Date('2026-10-25T01:31:00Z'))).toBe(0) // the repeated 02:30
  })

  it('due soon and overdue: from 08:00, once per task and due date; moving the date fires again', async () => {
    const { ana, web } = await setup()
    await rule(ana, { projectId: web.id, trigger: { type: 'task.due_soon', params: { days: 1 } }, actions: [{ kind: 'notify', userIds: [], roles: ['task_assignee'], text: 'Venç demà: {data.title} ({data.dueDate})' }] })
    await rule(ana, { projectId: web.id, trigger: { type: 'task.overdue', params: {} }, actions: [{ kind: 'notify', userIds: [ana.userId], roles: [], text: 'Vençuda: {data.title}' }] })
    const soon = await createTask(ana, web.id, { title: 'Logo', assigneeId: ana.userId, dueDate: '2026-11-17' })
    await createTask(ana, web.id, { title: 'Fet', status: 'done', dueDate: '2026-11-17' })
    await createTask(ana, web.id, { title: 'Ahir', dueDate: '2026-11-15' })
    await createTask(ana, web.id, { title: 'Fa dies', dueDate: '2026-11-01' })
    expect(await runDueRules(local('2026-11-16', '07:59'))).toBe(0)
    expect(await runDueRules(local('2026-11-16', '08:00'))).toBe(2) // Logo (tomorrow) + Ahir (yesterday)
    expect(await runDueRules(local('2026-11-16', '12:00'))).toBe(0)
    await updateTask(ana, soon.id, soon.version, { dueDate: '2026-11-18' })
    expect(await runDueRules(local('2026-11-17', '08:00'))).toBe(1) // the new date, tomorrow again
    await runAutomations()
    expect((await notices(ana.userId)).map(n => n.title).sort()).toEqual(['Vençuda: Ahir', 'Venç demà: Logo (2026-11-17)', 'Venç demà: Logo (2026-11-18)'].sort())
  })

  it('hours threshold: once per revision when the closed hours reach it; no hours budget, never', async () => {
    const { admin, ana, web } = await setup()
    const nobudget = await createProject(admin, { areaId: web.areaId, name: 'Sense', ownerId: ana.userId })
    await rule(admin, { scope: 'installation', trigger: { type: 'project.hours_threshold_crossed', params: { percent: 80 } }, actions: [{ kind: 'notify', userIds: [], roles: ['project_owner'], text: '{project.name}: {data.percent}% ({data.closedHours} de {data.budgetHours} h)' }] })
    const t = await createTask(ana, web.id, { title: 'Feina' })
    const t2 = await createTask(ana, nobudget.id, { title: 'Feina' })
    const work = (task: string, day: string, minutes: number) => createEntry(ana, { taskId: task, startedAt: local(day, '09:00'), endedAt: new Date(local(day, '09:00').getTime() + minutes * 60_000) })
    await work(t.id, '2026-11-02', 470)
    await work(t2.id, '2026-11-01', 600)
    expect(await runThresholdRules()).toBe(0) // 470 / 600 = 78%
    await work(t.id, '2026-11-03', 20)
    expect(await runThresholdRules()).toBe(1) // 490 / 600 = 81%
    await work(t.id, '2026-11-04', 60)
    expect(await runThresholdRules()).toBe(0) // still revision 1
    await reviseBudget(admin, web.id, { version: (await getProject(admin, web.id)).version, budgetMinutes: 1000, reason: 'Ampliació' })
    expect(await runThresholdRules()).toBe(0) // 550 / 1000
    await work(t.id, '2026-11-05', 260)
    expect(await runThresholdRules()).toBe(1) // 810 / 1000, revision 2
    await runAutomations()
    expect((await notices(ana.userId)).map(n => n.title)).toEqual(['Web: 80% (8,2 de 10 h)', 'Web: 80% (13,5 de 16,7 h)'])
    expect((await firedEvents('project.hours_threshold_crossed')).every(d => !JSON.stringify(d).includes('amount'))).toBe(true)
  })

  it('validation of trigger parameters', async () => {
    const { admin, ana, web } = await setup()
    const bad = async (who: Actor, input: Partial<RuleInputT>, path: string) => {
      const err = await createRule(who, { name: 'x', scope: 'project', projectId: web.id, conditions: [], actions: [{ kind: 'notify', userIds: [ana.userId], roles: [], text: 'x' }], ...input } as RuleInputT).then(() => null, e => e)
      expect(err?.data).toMatchObject({ code: 'automation_invalid', path })
    }
    await bad(ana, { trigger: { type: 'schedule.fired', params: {} } }, 'trigger.params')
    await bad(ana, { trigger: { type: 'schedule.fired', params: { frequency: 'weekly', time: '09:00' } } }, 'trigger.params.weekdays')
    await bad(ana, { trigger: { type: 'task.due_soon', params: {} } }, 'trigger.params.days')
    await bad(ana, { trigger: { type: 'task.created', params: { days: 1 } } }, 'trigger.params')
    await bad(ana, { trigger: { type: 'schedule.fired', params: { frequency: 'daily', time: '09:00' } }, actions: [{ kind: 'task.update', status: 'done' }] }, 'actions.0')
    await bad(admin, { scope: 'installation', projectId: null, trigger: { type: 'schedule.fired', params: { frequency: 'daily', time: '09:00' } }, actions: [{ kind: 'task.create', title: 'x' }] }, 'actions.0.projectId')
  })
})

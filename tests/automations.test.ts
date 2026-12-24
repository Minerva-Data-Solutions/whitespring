// v0.9.0 OR-1 (automatitzacions): rules on task events with notices, task actions, the run log and the dry run.
import { and, eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents, automationEvents, automationRules, automationRuns, notifications, tasks } from '../server/database/schema'
import { loadActor, personalAreaId, type Actor } from '../server/services/access/actor'
import { createAgent } from '../server/services/agents'
import { createArea, setAreaMember } from '../server/services/areas'
import { catalog } from '../server/services/automations/catalog'
import { createRule, getRule, listRules, listRuns, setRuleStatus, testRule, updateRule } from '../server/services/automations/rules'
import { runAutomations } from '../server/services/automations/runner'
import type { RuleInputT } from '../server/services/automations/schemas'
import { createProject, updateProject } from '../server/services/projects'
import { createTask, createTasksFromLines, updateTask } from '../server/services/tasks'
import { updateUser } from '../server/services/users'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const bru = await makeUser('member', 'Bru')
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  for (const id of [ana.userId, bru.userId]) await setAreaMember(admin, area.id, id, true)
  const web = await createProject(admin, { areaId: area.id, name: 'Web', ownerId: ana.userId })
  return { admin, ana, bru, area, web }
}

const blockedRule = (projectId: string, extra: Partial<RuleInputT> = {}): RuleInputT => ({
  name: 'Bloquejades', scope: 'project', projectId,
  trigger: { type: 'task.status_changed', params: {} },
  conditions: [{ field: 'data.to', op: 'in', values: ['blocked'] }],
  actions: [{ kind: 'notify', userIds: [], roles: ['project_owner'], text: 'Bloquejada: {data.title} a {project.name} ({data.from} → {data.to})' }],
  ...extra,
})

const enable = async (actor: Actor, id: string) => setRuleStatus(actor, id, (await getRule(actor, id)).version, 'enabled')
const automationNotices = (userId: string) => getDb().select().from(notifications).where(and(eq(notifications.userId, userId), eq(notifications.kind, 'automation')))

describe('automation rules (automatitzacions OR-1)', () => {
  it('a project owner creates a rule, it is born disabled, and once enabled it notifies on the matching event', async () => {
    const { ana, bru, web } = await setup()
    const rule = await createRule(ana, blockedRule(web.id))
    expect(rule).toMatchObject({ status: 'disabled', scope: 'project', projectId: web.id, createdBy: ana.userId, projectName: 'Web', createdByName: 'Ana', version: 1 })
    const t = await createTask(bru, web.id, { title: 'Logo' })
    await updateTask(bru, t.id, t.version, { status: 'blocked' })
    await runAutomations()
    expect(await automationNotices(ana.userId)).toEqual([]) // disabled: nothing
    expect(await listRuns(ana, rule.id)).toEqual([])

    await enable(ana, rule.id)
    const t2 = await createTask(bru, web.id, { title: 'Menú', status: 'in_progress' })
    await updateTask(bru, t2.id, t2.version, { status: 'blocked' })
    await updateTask(bru, t2.id, t2.version + 1, { priority: 'high' }) // not a status change: no event
    await runAutomations()
    const notes = await automationNotices(ana.userId)
    expect(notes.map(n => [n.title, n.path, n.resourceId])).toEqual([['Bloquejada: Menú a Web (En curs → Bloquejada)', `/projects/${web.id}`, t2.id]])
    const runs = await listRuns(ana, rule.id)
    expect(runs).toHaveLength(1)
    expect(runs[0]).toMatchObject({ status: 'succeeded', eventType: 'task.status_changed', taskId: t2.id, taskTitle: 'Menú', ruleVersion: 2, steps: [{ kind: 'notify', status: 'done', result: 1 }] })
    // A status change that does not match the conditions is not logged.
    await updateTask(bru, t2.id, t2.version + 2, { status: 'done' })
    await runAutomations()
    expect(await listRuns(ana, rule.id)).toHaveLength(1)
  })

  it('who may manage rules: admin anywhere, the project owner on their project; others and agents may not', async () => {
    const { admin, ana, bru, web } = await setup()
    await expectFail(createRule(bru, blockedRule(web.id)), 403, 'automation_scope_forbidden')
    await expectFail(createRule(ana, { ...blockedRule(web.id), scope: 'installation', projectId: null }), 403, 'automation_scope_forbidden')
    const bot = await createAgent(admin, { name: 'Bot', scope: 'write', expiresInDays: null })
    await expectFail(createRule(await loadActor(bot.agent.id), blockedRule(web.id)), 403, 'agent_not_allowed')
    const outsider = await makeUser('member', 'Out')
    await expectFail(createRule(outsider, blockedRule(web.id)), 404)
    const mine = await createRule(ana, blockedRule(web.id))
    const global = await createRule(admin, { ...blockedRule(web.id), name: 'Global', scope: 'installation', projectId: null })
    // Reading: Ana sees her project's rules, not installation ones; Bru (member, not owner) sees none; admin both.
    expect((await listRules(ana)).map(r => r.id)).toEqual([mine.id])
    expect(await listRules(bru)).toEqual([])
    expect((await listRules(admin)).map(r => r.id).sort()).toEqual([mine.id, global.id].sort())
    await expectFail(getRule(bru, mine.id), 404)
    await expectFail(updateRule(bru, mine.id, { version: 1, name: 'x' }), 404)
    // Editing: optimistic version, audited; archived rules are frozen.
    const renamed = await updateRule(ana, mine.id, { version: 1, name: 'Bloquejades (web)' })
    expect(renamed).toMatchObject({ name: 'Bloquejades (web)', version: 2 })
    await expectFail(updateRule(ana, mine.id, { version: 1, name: 'y' }), 409, 'stale')
    await setRuleStatus(ana, mine.id, 2, 'archived')
    await expectFail(enable(ana, mine.id), 409, 'automation_archived')
    expect((await listRules(ana)).map(r => r.id)).toEqual([])
    const trail = await getDb().select({ action: auditEvents.action }).from(auditEvents).where(eq(auditEvents.resourceId, mine.id))
    expect(trail.map(a => a.action).sort()).toEqual(['automation.archive', 'automation.create', 'automation.update'])
  })

  it('validation against the catalogue: unknown fields, values, placeholders and impossible actions are 400 with the path', async () => {
    const { ana, web } = await setup()
    const bad = async (patch: Partial<RuleInputT>, path: string) => {
      const err = await createRule(ana, blockedRule(web.id, patch)).then(() => null, e => e)
      expect(err?.data).toMatchObject({ code: 'automation_invalid', path })
    }
    await bad({ conditions: [{ field: 'data.description', op: 'in', values: ['x'] }] }, 'conditions.0.field')
    await bad({ conditions: [{ field: 'data.to', op: 'in', values: ['blocked', 'stuck'] }] }, 'conditions.0.values.1')
    await bad({ conditions: [{ field: 'data.assigneeId', op: 'in', values: ['nobody'] }] }, 'conditions.0.values.0')
    await bad({ actions: [{ kind: 'notify', userIds: [], roles: ['project_owner'], text: 'Hola {data.description}' }] }, 'actions.0.text')
    await bad({ actions: [{ kind: 'notify', userIds: [], roles: [], text: 'Hola' }] }, 'actions.0.userIds')
    await bad({ actions: [{ kind: 'task.update' }] }, 'actions.0')
    const other = await createProject(ana, { areaId: web.areaId, name: 'Altre', ownerId: ana.userId })
    await bad({ actions: [{ kind: 'task.create', projectId: other.id, title: 'x' }] }, 'actions.0.projectId')
    // The catalogue lists what the editor and agents may use.
    const c = catalog()
    // The 14 types of the catalogue (decision 03), in five groups, plus the 5 client events of v0.10.0.
    expect(c.events.map(e => e.type).sort()).toEqual(['client.activity_logged', 'client.next_step_due', 'client.next_step_overdue', 'client.stage_changed', 'client_ask.answered', 'client_comment.created', 'client_document.uploaded', 'client_request.created', 'client_request.status_changed', 'deliverable.version.approved', 'deliverable.version.changes_requested', 'goal.closed', 'goal.target_reached', 'planned_project.status_changed', 'project.health_worsened', 'project.hours_threshold_crossed', 'proposal.resolved', 'schedule.fired', 'task.assignee_changed', 'task.created', 'task.due_soon', 'task.overdue', 'task.status_changed'])
    expect(c.events[1]!.placeholders).toContain('{data.title}')
    expect(c.events[1]!.fields.find(f => f.field === 'data.to')!.options).toContain('blocked')
  })

  it('task actions run as the creator; nothing an automation does triggers another rule (no chaining)', async () => {
    const { ana, bru, web } = await setup()
    // On every new task, create a follow-up task assigned to whoever was assigned the first one.
    const r = await createRule(ana, {
      name: 'Seguiment', scope: 'project', projectId: web.id, trigger: { type: 'task.created', params: {} }, conditions: [],
      actions: [{ kind: 'task.create', title: 'Revisar {data.title}', assigneeRole: 'task_assignee', priority: 'high', dueInDays: 2 }],
    })
    await enable(ana, r.id)
    await createTask(bru, web.id, { title: 'Logo', assigneeId: bru.userId })
    await runAutomations()
    await runAutomations()
    const all = await getDb().select().from(tasks).where(eq(tasks.projectId, web.id))
    expect(all.map(t => t.title).sort()).toEqual(['Logo', 'Revisar Logo'])
    const follow = all.find(t => t.title === 'Revisar Logo')!
    expect(follow).toMatchObject({ assigneeId: bru.userId, priority: 'high' })
    expect(follow.dueDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    // One event (the person's), none for the automation's own task.
    expect((await getDb().select().from(automationEvents)).map(e => e.type)).toEqual(['task.created'])
    const created = await getDb().select().from(auditEvents).where(eq(auditEvents.resourceId, r.id))
    expect(created.length).toBeGreaterThan(0)
    // Bulk paste emits one event per task.
    await createTasksFromLines(bru, web.id, ['A', 'B'])
    await runAutomations()
    expect((await getDb().select().from(tasks).where(eq(tasks.projectId, web.id))).map(t => t.title).sort()).toEqual(['A', 'B', 'Logo', 'Revisar A', 'Revisar B', 'Revisar Logo'])
  })

  it('a failing action stops the following ones (no undo); the failure is logged with its code', async () => {
    const { admin, ana, bru, web } = await setup()
    const r = await createRule(admin, {
      name: 'Reassigna', scope: 'installation', trigger: { type: 'task.status_changed', params: {} },
      conditions: [{ field: 'data.to', op: 'in', values: ['in_review'] }],
      actions: [
        { kind: 'notify', userIds: [ana.userId], roles: [], text: 'Revisió: {data.title}' },
        { kind: 'task.update', assigneeId: bru.userId },
        { kind: 'notify', userIds: [bru.userId], roles: [], text: 'Ara és teva: {data.title}' },
      ],
    })
    await enable(admin, r.id)
    await updateUser(admin, bru.userId, { active: false }) // the named assignee can no longer receive tasks
    const t = await createTask(ana, web.id, { title: 'Text' })
    await updateTask(ana, t.id, t.version, { status: 'in_review' })
    await runAutomations()
    const [run] = await listRuns(admin, r.id)
    expect(run).toMatchObject({ status: 'failed', failedStep: 1, errorCode: 'invalid_user', steps: [{ kind: 'notify', status: 'done' }, { kind: 'task.update', status: 'failed', code: 'invalid_user' }, { kind: 'notify', status: 'skipped' }] })
    expect(await automationNotices(ana.userId)).toHaveLength(1)
    const [row] = await getDb().select().from(automationRules).where(eq(automationRules.id, r.id))
    expect(row!.consecutiveFailures).toBe(1)
  })

  it('the creator is checked on every run: losing ownership pauses the rule before anything runs', async () => {
    const { admin, ana, bru, web } = await setup()
    const r = await createRule(ana, blockedRule(web.id))
    await enable(ana, r.id)
    await updateProject(admin, web.id, web.version, { ownerId: bru.userId })
    const t = await createTask(bru, web.id, { title: 'Logo' })
    await updateTask(bru, t.id, t.version, { status: 'blocked' })
    await runAutomations()
    expect(await automationNotices(ana.userId)).toEqual([])
    expect(await automationNotices(bru.userId)).toEqual([])
    const paused = await getRule(admin, r.id)
    expect(paused).toMatchObject({ status: 'paused', pausedReason: 'creator_not_owner' })
    expect(await getDb().select().from(automationRuns)).toEqual([])
    // Ana can no longer manage it; re-enabling as admin checks the creator again.
    await expectFail(enable(ana, r.id), 403, 'automation_scope_forbidden')
    await expectFail(enable(admin, r.id), 409, 'automation_creator_not_allowed')
  })

  it('an installation rule only sees projects its creator sees (private areas, personal areas)', async () => {
    const { admin, ana, web } = await setup()
    const r = await createRule(admin, { ...blockedRule(web.id), scope: 'installation', projectId: null, actions: [{ kind: 'notify', userIds: [admin.userId], roles: [], text: '{data.title}' }] })
    await enable(admin, r.id)
    // Admin is not a member of Ana's private area, nor of her personal area.
    const secret = await createArea(admin, { name: 'Privada', visibility: 'members' })
    await setAreaMember(admin, secret.id, ana.userId, true)
    await setAreaMember(admin, secret.id, admin.userId, false)
    const hidden = await createProject(ana, { areaId: secret.id, name: 'Secret', ownerId: ana.userId })
    const t = await createTask(ana, hidden.id, { title: 'Secret' })
    await updateTask(ana, t.id, t.version, { status: 'blocked' })
    const mine = await createProject(ana, { areaId: (await personalAreaId(getDb(), ana.userId))!, name: 'Personal', ownerId: ana.userId })
    const t3 = await createTask(ana, mine.id, { title: 'Personal' })
    await updateTask(ana, t3.id, t3.version, { status: 'blocked' })
    const t2 = await createTask(ana, web.id, { title: 'Visible' })
    await updateTask(ana, t2.id, t2.version, { status: 'blocked' })
    await runAutomations()
    expect((await automationNotices(admin.userId)).map(n => n.title)).toEqual(['Visible'])
    // The run log of a rule never reveals events the reader cannot see either.
    expect((await listRuns(admin, r.id)).map(x => x.taskTitle)).toEqual(['Visible'])
  })

  it('runs once per rule and event even with overlapping workers; a rolled-back change emits nothing', async () => {
    const { ana, bru, web } = await setup()
    const r = await createRule(ana, blockedRule(web.id))
    await enable(ana, r.id)
    const t = await createTask(bru, web.id, { title: 'Logo' })
    await updateTask(bru, t.id, t.version, { status: 'blocked' })
    await expectFail(updateTask(bru, t.id, t.version, { status: 'done' }), 409, 'stale') // stale: no event
    await Promise.all([runAutomations(), runAutomations(), runAutomations()])
    expect(await automationNotices(ana.userId)).toHaveLength(1)
    expect(await listRuns(ana, r.id)).toHaveLength(1)
    expect((await getDb().select().from(automationEvents)).map(e => e.type).sort()).toEqual(['task.created', 'task.status_changed'])
  })

  it('dry run: conditions and texts on the last real event (or a sample), with no effect', async () => {
    const { ana, bru, web } = await setup()
    const r = await createRule(ana, blockedRule(web.id, { actions: [
      { kind: 'notify', userIds: [], roles: ['project_owner'], text: 'Bloquejada: {data.title}' },
      { kind: 'task.create', title: 'Desbloquejar {data.title}' },
    ] }))
    const sample = await testRule(ana, r.id)
    expect(sample).toMatchObject({ source: 'sample', passed: true, actions: [{ kind: 'notify', text: 'Bloquejada: Tasca d\'exemple' }, { kind: 'task.create', text: 'Desbloquejar Tasca d\'exemple' }], creatorProblem: null })
    const t = await createTask(bru, web.id, { title: 'Logo' })
    await updateTask(bru, t.id, t.version, { status: 'in_review' })
    const real = await testRule(ana, r.id)
    expect(real.source).toBe('event')
    expect(real.passed).toBe(false)
    expect(real.conditions).toEqual([{ field: 'data.to', op: 'in', values: ['blocked'], actual: 'in_review', passed: false }])
    expect(await automationNotices(ana.userId)).toEqual([])
    expect((await getDb().select().from(tasks).where(eq(tasks.projectId, web.id))).map(x => x.title)).toEqual(['Logo'])
    // Events never carry the task description.
    await createTask(bru, web.id, { title: 'Amb text', description: 'Privat' })
    const evs = await getDb().select().from(automationEvents)
    expect(JSON.stringify(evs)).not.toContain('Privat')
  })
})

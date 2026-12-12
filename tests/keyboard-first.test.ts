// v0.33.0 keyboard-first OR-1 (bulk task changes) and OR-2 (accent-free search, suggestions, shortcut preference).
import { and, eq, inArray } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { authorize } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, automationEvents, notifications } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createAgent } from '../server/services/agents'
import { createArea, listAreas, setAreaMember } from '../server/services/areas'
import { listNotifications } from '../server/services/notifications'
import { createBlock } from '../server/services/planning'
import { createProject } from '../server/services/projects'
import { search, searchSuggestions } from '../server/services/search'
import { bulkUpdateTasks, createTask, getTask, updateTask } from '../server/services/tasks'
import { createEntry } from '../server/services/time'
import { getMe, updateMyPreferences } from '../server/services/users'
import { toolsFor, DEFAULT_TOOLSETS } from '../server/mcp/tools'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const mia = await makeUser('member', 'Mia')
  const area = await createArea(admin, { name: 'Studio', visibility: 'all_internal' })
  const web = await createProject(admin, { areaId: area.id, name: 'Web' })
  return { admin, ana, mia, area, web }
}

async function agentActor(admin: Actor, scope: 'read' | 'write') {
  const bot = await createAgent(admin, { name: `Bot ${scope}`, scope, expiresInDays: null })
  return { ...(await loadActor(bot.agent.id)), tokenId: bot.id, scope } as Actor
}

describe('OR-1 bulk task changes', () => {
  it('applies one change to each task, each with its own version, and says what happened per task', async () => {
    const { ana, mia, web } = await setup()
    const a = await createTask(ana, web.id, { title: 'A' })
    const b = await createTask(ana, web.id, { title: 'B' })
    const r = await bulkUpdateTasks(ana, { items: [{ id: a.id, version: a.version }, { id: b.id, version: b.version }], set: { assigneeId: mia.userId, priority: 'high' } })
    expect(r).toEqual({ results: [{ id: a.id, ok: true, version: a.version + 1 }, { id: b.id, ok: true, version: b.version + 1 }] })
    for (const t of [a, b]) expect(await getTask(ana, t.id)).toMatchObject({ assigneeId: mia.userId, priority: 'high' })
    // The person assigned is told once per task, like with one change at a time.
    expect((await listNotifications(mia, {})).map(n => [n.kind, n.title]).sort()).toEqual([['task_assigned', 'A'], ['task_assigned', 'B']])
  })

  it('a stale task does not stop the others and nothing is retried', async () => {
    const { ana, web } = await setup()
    const a = await createTask(ana, web.id, { title: 'A' })
    const b = await createTask(ana, web.id, { title: 'B' })
    const c = await createTask(ana, web.id, { title: 'C' })
    await updateTask(ana, b.id, b.version, { title: 'B2' })
    const r = await bulkUpdateTasks(ana, { items: [a, b, c].map(t => ({ id: t.id, version: t.version })), set: { status: 'done' } })
    expect(r.results).toEqual([{ id: a.id, ok: true, version: 2 }, { id: b.id, ok: false, code: 'stale' }, { id: c.id, ok: true, version: 2 }])
    expect((await getTask(ana, b.id)).status).toBe('pending')
  })

  it('an invisible task is not_found (never revealing it exists), also a personal area of someone else', async () => {
    const { admin, ana, web } = await setup()
    const secret = await createArea(admin, { name: 'Secret', visibility: 'members' })
    await setAreaMember(admin, secret.id, admin.userId, true)
    const hidden = await createTask(admin, (await createProject(admin, { areaId: secret.id, name: 'Hidden' })).id, { title: 'Hidden' })
    const personal = (await listAreas(admin)).find(x => x.kind === 'personal')!
    const diary = await createTask(admin, (await createProject(admin, { areaId: personal.id, name: 'Diary' })).id, { title: 'Diary' })
    const mine = await createTask(ana, web.id, { title: 'Mine' })
    const missing = '00000000-0000-4000-8000-000000000000'
    const r = await bulkUpdateTasks(ana, { items: [hidden, diary, mine].map(t => ({ id: t.id, version: t.version })).concat({ id: missing, version: 1 }), set: { status: 'done' } })
    expect(r.results.map(x => x.code ?? 'ok')).toEqual(['not_found', 'not_found', 'ok', 'not_found'])
    expect((await getTask(admin, hidden.id)).status).toBe('pending')
    expect((await getTask(admin, diary.id)).status).toBe('pending')
  })

  it('an unknown or client person is invalid_user for every task, and nothing changes', async () => {
    const { ana, web } = await setup()
    const a = await createTask(ana, web.id, { title: 'A' })
    const r = await bulkUpdateTasks(ana, { items: [{ id: a.id, version: a.version }], set: { assigneeId: 'nobody' } })
    expect(r.results).toEqual([{ id: a.id, ok: false, code: 'invalid_user' }])
    expect((await getTask(ana, a.id)).version).toBe(a.version)
  })

  it('the same Idempotency-Key returns the same answer and applies nothing again (no events, no notifications)', async () => {
    const { ana, mia, web } = await setup()
    const a = await createTask(ana, web.id, { title: 'A' })
    const body = { items: [{ id: a.id, version: a.version }], set: { assigneeId: mia.userId, status: 'in_progress' as const } }
    const first = await bulkUpdateTasks(ana, body, 'kb-1')
    const again = await bulkUpdateTasks(ana, body, 'kb-1')
    expect(again).toEqual(first)
    expect((await getTask(ana, a.id)).version).toBe(a.version + 1)
    const events = await getDb().select().from(automationEvents).where(inArray(automationEvents.type, ['task.status_changed', 'task.assignee_changed']))
    expect(events.map(e => e.type).sort()).toEqual(['task.assignee_changed', 'task.status_changed'])
    expect(await getDb().select().from(notifications).where(eq(notifications.userId, mia.userId))).toHaveLength(1)
    // Without a key, the same body is a new request: the version is stale now.
    expect((await bulkUpdateTasks(ana, body)).results).toEqual([{ id: a.id, ok: false, code: 'stale' }])
    await expectFail(bulkUpdateTasks(ana, body, 'x'.repeat(201)), 400, 'invalid_idempotency_key')
  })

  it('leaves the same trail as one change at a time: automation events and audit', async () => {
    const { ana, web } = await setup()
    const one = await createTask(ana, web.id, { title: 'One' })
    const two = await createTask(ana, web.id, { title: 'Two' })
    await updateTask(ana, one.id, one.version, { status: 'blocked' })
    await bulkUpdateTasks(ana, { items: [{ id: two.id, version: two.version }], set: { status: 'blocked' } })
    const trail = async (id: string) => {
      const ev = await getDb().select({ type: automationEvents.type, actorId: automationEvents.actorId, data: automationEvents.data }).from(automationEvents)
        .where(and(eq(automationEvents.type, 'task.status_changed')))
      const au = await getDb().select({ action: auditEvents.action, actorId: auditEvents.actorId, changes: auditEvents.changes }).from(auditEvents)
        .where(and(eq(auditEvents.resourceId, id), eq(auditEvents.action, 'task.update')))
      return { ev: ev.filter(e => e.data.taskId === id).map(e => ({ ...e, data: { from: e.data.from, to: e.data.to } })), au }
    }
    expect(await trail(two.id)).toEqual(await trail(one.id))
    expect((await trail(two.id)).au).toEqual([{ action: 'task.update', actorId: ana.userId, changes: { fields: ['status'] } }])
  })

  it('the contract: 1 to 100 tasks, one change at least, no repeated task; cancelling waits for confirmation', () => {
    const body = routes.bulkUpdateTasks.body
    const item = (i: number) => ({ id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, version: 1 })
    const ok = (n: number, set: object = { status: 'done' }) => body.safeParse({ items: Array.from({ length: n }, (_, i) => item(i)), set }).success
    expect([ok(1), ok(100), ok(0), ok(101), ok(1, {})]).toEqual([true, true, false, false, false])
    expect(body.safeParse({ items: [item(1), item(1)], set: { status: 'done' } }).success).toBe(false)
    expect(body.safeParse({ items: [item(1)], set: { dueDate: null } }).success).toBe(true)
    expect(body.safeParse({ items: [item(1)], set: { title: 'x' } }).success).toBe(false)
    expect(routes.bulkUpdateTasks.confirmIf!({ set: { status: 'cancelled' } })).toBe(true)
    expect(routes.bulkUpdateTasks.confirmIf!({ set: { status: 'done' } })).toBe(false)
    expect(routes.bulkUpdateTasks).toMatchObject({ method: 'patch', path: '/tasks', auth: 'any', idempotencyKey: true })
    expect((routes.bulkUpdateTasks as { approval?: string }).approval).toBeUndefined()
  })

  it('agents: a read token is refused; a write token gets the MCP tool and the same per-task answers', async () => {
    const { admin, ana, area, web } = await setup()
    const reader = await agentActor(admin, 'read')
    expect(() => authorize(routes.bulkUpdateTasks, reader)).toThrow(expect.objectContaining({ data: { code: 'insufficient_scope' } }))
    expect(toolsFor(reader, DEFAULT_TOOLSETS).map(t => t.name)).not.toContain('bulkUpdateTasks')
    const writer = await agentActor(admin, 'write')
    authorize(routes.bulkUpdateTasks, writer)
    expect(toolsFor(writer, DEFAULT_TOOLSETS).map(t => t.name)).toContain('bulkUpdateTasks')
    const a = await createTask(ana, web.id, { title: 'A' })
    expect((await bulkUpdateTasks(writer, { items: [{ id: a.id, version: a.version }], set: { dueDate: '2026-12-24' } })).results).toEqual([{ id: a.id, ok: true, version: 2 }])
    expect(area.id).toBeTruthy()
  })
})

describe('OR-2 search, suggestions and the shortcut preference', () => {
  it('finds titles and names without accents or case, and says state, person, due date and priority', async () => {
    const { ana, mia, web, admin } = await setup()
    const t = await createTask(ana, web.id, { title: 'Maquetació de la portada', assigneeId: mia.userId, dueDate: '2026-12-20', priority: 'high' })
    const p = await createProject(admin, { areaId: (await listAreas(admin)).find(x => x.name === 'Studio')!.id, name: 'Àlbum Ñandú' })
    expect((await search(ana, 'maquetacio')).tasks).toEqual([{ id: t.id, title: 'Maquetació de la portada', projectId: web.id, projectName: 'Web', status: 'pending', assigneeName: 'Mia', dueDate: '2026-12-20', priority: 'high' }])
    expect((await search(ana, 'MAQUETACIÓ')).tasks.map(x => x.id)).toEqual([t.id])
    expect((await search(ana, 'album nandu')).projects.map(x => x.id)).toEqual([p.id])
    // Wildcards stay literal after removing accents too (a short word, so no typo tolerance either: fast-search v0.36.6).
    expect((await search(ana, 'maq_')).tasks).toEqual([])
  })

  it('mine: my open tasks by due date then priority (8); recent: where I logged time, planned or changed something, newest first', async () => {
    const { ana, mia, web } = await setup()
    const mk = (title: string, extra: object = {}) => createTask(mia, web.id, { title, assigneeId: ana.userId, ...extra })
    const late = await mk('Late', { dueDate: '2026-01-01', priority: 'low' })
    const urgent = await mk('Urgent', { dueDate: '2026-02-01', priority: 'urgent' })
    const normal = await mk('Normal', { dueDate: '2026-02-01', priority: 'normal' })
    const none = await mk('No date', { priority: 'urgent' })
    const done = await mk('Done', { status: 'done' })
    for (let i = 0; i < 6; i++) await mk(`Filler ${i}`, { dueDate: '2027-01-01' })
    const s = await searchSuggestions(ana)
    expect(s.mine).toHaveLength(8)
    expect(s.mine.slice(0, 3).map(x => x.id)).toEqual([late.id, urgent.id, normal.id])
    expect(s.mine.map(x => x.id)).not.toContain(done.id)
    expect(s.mine.map(x => x.id)).not.toContain(none.id)
    expect(s.mine[0]).toMatchObject({ assigneeName: 'Ana', status: 'pending', projectName: 'Web' })

    const timed = await createTask(mia, web.id, { title: 'Timed' })
    const planned = await createTask(mia, web.id, { title: 'Planned' })
    const changed = await createTask(mia, web.id, { title: 'Changed' })
    const old = await createTask(mia, web.id, { title: 'Old' })
    const now = Date.now()
    await createEntry(ana, { taskId: old.id, startedAt: new Date(now - 20 * 86400_000), endedAt: new Date(now - 20 * 86400_000 + 3600_000) })
    await createEntry(ana, { taskId: timed.id, startedAt: new Date(now - 3 * 3600_000), endedAt: new Date(now - 2 * 3600_000) })
    await createBlock(ana, { taskId: planned.id, startsAt: new Date(now - 5 * 3600_000), endsAt: new Date(now - 4 * 3600_000) })
    await updateTask(ana, changed.id, changed.version, { priority: 'high' })
    expect((await searchSuggestions(ana)).recent.map(x => x.title)).toEqual(['Changed', 'Timed', 'Planned'])
    // Mia created them (audited), so they are hers too; not Ana's time.
    expect((await searchSuggestions(mia)).recent.map(x => x.title)).toContain('Old')
  })

  it('recent never shows what I cannot see now: someone else\'s personal area or a private area I left', async () => {
    const { admin, ana } = await setup()
    const secret = await createArea(admin, { name: 'Secret', visibility: 'members' })
    await setAreaMember(admin, secret.id, admin.userId, true)
    await setAreaMember(admin, secret.id, ana.userId, true)
    const t = await createTask(ana, (await createProject(admin, { areaId: secret.id, name: 'Hidden' })).id, { title: 'Was mine' })
    await updateTask(ana, t.id, t.version, { status: 'in_progress', assigneeId: ana.userId })
    expect((await searchSuggestions(ana)).recent.map(x => x.title)).toEqual(['Was mine'])
    await setAreaMember(admin, secret.id, ana.userId, false)
    expect(await searchSuggestions(ana)).toEqual({ mine: [], recent: [] })

    const personal = (await listAreas(admin)).find(x => x.kind === 'personal')!
    const diary = await createTask(admin, (await createProject(admin, { areaId: personal.id, name: 'Diary' })).id, { title: 'Diary', assigneeId: ana.userId })
    await updateTask(admin, diary.id, diary.version, { priority: 'high' })
    expect(await searchSuggestions(ana)).toEqual({ mine: [], recent: [] })
    expect((await searchSuggestions(admin)).recent.map(x => x.title)).toContain('Diary')
    await expectFail(searchSuggestions({ ...ana, role: 'client' }), 403, 'forbidden')
  })

  it('agents get suggestions too: tasks assigned to them and what they changed', async () => {
    const { admin, ana, web } = await setup()
    const bot = await agentActor(admin, 'write')
    const t = await createTask(ana, web.id, { title: 'For the bot', assigneeId: bot.userId })
    await updateTask(bot, t.id, t.version, { status: 'in_progress' })
    expect(await searchSuggestions(bot)).toMatchObject({ mine: [{ id: t.id }], recent: [{ id: t.id }] })
  })

  it('single-key shortcuts are on by default; a person turns them off; agents have no preference to change', async () => {
    const { admin, ana } = await setup()
    expect((await getMe(ana)).singleKeyShortcuts).toBe(true)
    expect((await updateMyPreferences(ana, { singleKeyShortcuts: false })).singleKeyShortcuts).toBe(false)
    expect((await getMe(ana)).singleKeyShortcuts).toBe(false)
    expect((await updateMyPreferences(ana, { workdayStart: '08:00' })).singleKeyShortcuts).toBe(false)
    expect((await getMe(admin)).singleKeyShortcuts).toBe(true)
    expect(routes.updateMyPreferences.body.safeParse({ singleKeyShortcuts: 'no' }).success).toBe(false)
    const bot = await agentActor(admin, 'write')
    await expectFail(updateMyPreferences(bot, { singleKeyShortcuts: false }), 403, 'agent_not_allowed')
  })
})

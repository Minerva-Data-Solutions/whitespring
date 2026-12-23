// v0.5.0 OR-2: notifications (product/specs/us-diari.md, us-diari ticket 02).
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { addDays } from '../shared/utils/tz'
import { getDb } from '../server/database'
import { emailOutbox, notifications, timeEntries } from '../server/database/schema'
import { createAgent, updateAgent } from '../server/services/agents'
import { createArea, setAreaMember } from '../server/services/areas'
import { inviteClientUser } from '../server/services/client-access'
import { saveClient } from '../server/services/clients'
import { createComment } from '../server/services/comments'
import { addVersion, createDeliverable, publishVersion } from '../server/services/deliverables'
import { acceptInvitation } from '../server/services/invitations'
import {
  getNotificationPreferences, listNotifications, markRead, runDueDigest, runLongSessionCheck, setNotificationPreference, unreadNotifications,
} from '../server/services/notifications'
import { portalComment } from '../server/services/portal'
import { createProject, getProject } from '../server/services/projects'
import { setProjectPortal } from '../server/services/publishing'
import { createTask, updateTask } from '../server/services/tasks'
import { startTimer } from '../server/services/time'
import { loadActor } from '../server/services/access/actor'
import { routes } from '../server/contracts/routes'
import { makeUser, resetDb } from './helpers'

beforeEach(resetDb)
afterEach(() => { delete process.env.SMTP_HOST })

async function team() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const outsider = await makeUser('member', 'Out')
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  await setAreaMember(admin, area.id, admin.userId, true)
  await setAreaMember(admin, area.id, ana.userId, true)
  const project = await createProject(admin, { areaId: area.id, name: 'Web' })
  return { admin, ana, outsider, area, project }
}
const kinds = async (userId: string) => (await listNotifications({ userId } as never, {})).map(n => n.kind)

describe('OR-2 notifications', () => {
  it('task assigned: notifies the assignee (never self-assignment, never someone who cannot see the task)', async () => {
    const { admin, ana, outsider, project } = await team()
    const t = await createTask(admin, project.id, { title: 'Design the logo', assigneeId: ana.userId })
    const [n] = await listNotifications(ana, {})
    expect(n).toMatchObject({ kind: 'task_assigned', title: 'Design the logo', resourceType: 'task', resourceId: t.id, readAt: null, actor: { name: 'Admin', kind: 'person' } })
    await createTask(admin, project.id, { title: 'Mine', assigneeId: admin.userId })
    expect(await kinds(admin.userId)).toEqual([])
    await createTask(admin, project.id, { title: 'SECRET', assigneeId: outsider.userId })
    expect(await kinds(outsider.userId)).toEqual([]) // no visibility, no notification (and no title leak)
    const t2 = await createTask(admin, project.id, { title: 'Later' })
    await updateTask(admin, t2.id, t2.version, { assigneeId: ana.userId })
    expect(await kinds(ana.userId)).toEqual(['task_assigned', 'task_assigned'])
  })

  it('says who did it: a person, an agent by its current name, a client, or nobody for a schedule or a rule', async () => {
    const { admin, ana, project } = await team()
    const by = async () => (await listNotifications(ana, {}))[0]!.actor
    const { agent } = await createAgent(admin, { name: 'Franky', scope: 'write', expiresInDays: null })
    await setAreaMember(admin, project.areaId, agent.id, true)
    const bot = await loadActor(agent.id)
    await createTask(bot, project.id, { title: 'By an agent', assigneeId: ana.userId })
    expect(await by()).toEqual({ name: 'Franky', kind: 'agent' })
    await updateAgent(admin, agent.id, { name: 'Robin' })
    expect(await by()).toEqual({ name: 'Robin', kind: 'agent' })
    await createTask({ ...admin, automation: { ruleId: 'x' } }, project.id, { title: 'By a rule', assigneeId: ana.userId })
    expect(await by()).toBeNull()
    await createTask(admin, project.id, { title: 'Due', assigneeId: ana.userId, dueDate: addDays(new Date().toISOString().slice(0, 10), 1) })
    await runDueDigest()
    expect((await listNotifications(ana, {})).find(n => n.kind === 'due_soon')!.actor).toBeNull()
  })

  it('client comment: notifies the project owner and internal participants of that deliverable who still see it', async () => {
    const { admin, ana, project } = await team()
    const acme = await saveClient(admin, { name: 'Acme', locale: 'ca', status: 'active' })
    const p = await createProject(admin, { areaId: project.areaId, name: 'Acme web', clientId: acme.id })
    const full = await getProject(admin, p.id)
    await setProjectPortal(admin, p.id, { version: full.version, enabled: true })
    const d = await createDeliverable(ana, p.id, { title: 'Brand book' })
    const v = await addVersion(ana, d.id, { note: 'v1' })
    await publishVersion(admin, v.id)
    await createComment(ana, d.id, { audience: 'internal', body: 'ready' })
    const { token } = await inviteClientUser(admin, acme.id, { allProjects: true })
    const { userId } = await acceptInvitation({ token, name: 'Carla', email: 'carla@acme.test', password: 'client-password-1' })
    await portalComment(await loadActor(userId!), d.id, { body: 'Can the logo be bigger?' })
    expect(await kinds(admin.userId)).toEqual(['client_comment']) // owner
    expect(await kinds(ana.userId)).toEqual(['client_comment']) // participant
    const [n] = await listNotifications(ana, {})
    expect(n!.title).toContain('Brand book')
    expect(JSON.stringify(n)).not.toContain('bigger') // the comment body is not copied into notifications
  })

  it('due digest: one per person per local day, only open tasks due within 7 days', async () => {
    const { admin, ana, project } = await team()
    // One fixed clock, on purpose where the UTC day and the installation's day differ: 23:30 UTC is already
    // 00:30 of the 16th in Europe/Andorra. The digest and its key go by the installation's day.
    const now = new Date('2030-01-15T23:30:00Z')
    const today = '2030-01-16'
    const inDays = (n: number) => addDays(today, n)
    await createTask(admin, project.id, { title: 'Soon', assigneeId: ana.userId, dueDate: inDays(2) })
    await createTask(admin, project.id, { title: 'Far', assigneeId: ana.userId, dueDate: inDays(30) })
    await createTask(admin, project.id, { title: 'Done', assigneeId: ana.userId, dueDate: inDays(1), status: 'done' })
    await getDb().delete(notifications)
    expect(await runDueDigest(now)).toBe(1)
    expect(await runDueDigest(now)).toBe(0) // idempotent for the day
    const [n] = await listNotifications(ana, {})
    expect(n).toMatchObject({ kind: 'due_soon', dedupeKey: `due:${today}` })
    expect(n!.title).toContain('1')
  })

  it('long session: notified once per running session past the threshold', async () => {
    const { ana, project, admin } = await team()
    const t = await createTask(admin, project.id, { title: 'Work' })
    await startTimer(ana, t.id)
    expect(await runLongSessionCheck()).toBe(0)
    await getDb().update(timeEntries).set({ startedAt: new Date(Date.now() - 11 * 3600_000) }).where(eq(timeEntries.userId, ana.userId))
    expect(await runLongSessionCheck()).toBe(1)
    expect(await runLongSessionCheck()).toBe(0)
    expect(await kinds(ana.userId)).toEqual(['long_session'])
  })

  it('inbox: own notifications only, unread filter, mark read; email follows preferences and needs SMTP', async () => {
    const { admin, ana, project } = await team()
    process.env.SMTP_HOST = 'smtp.test'
    await createTask(admin, project.id, { title: 'A', assigneeId: ana.userId })
    expect((await getDb().select().from(emailOutbox)).map(m => m.kind)).toEqual(['notification'])
    await setNotificationPreference(ana, 'task_assigned', { email: false })
    await createTask(admin, project.id, { title: 'B', assigneeId: ana.userId })
    expect(await getDb().select().from(emailOutbox)).toHaveLength(1) // in-app only now
    expect((await getNotificationPreferences(ana)).find(p => p.kind === 'task_assigned')).toMatchObject({ email: false })

    const all = await listNotifications(ana, {})
    expect(all).toHaveLength(2)
    expect(await listNotifications(admin, {})).toEqual([])
    await markRead(admin, { ids: all.map(n => n.id) }) // someone else's: no effect
    expect(await listNotifications(ana, { unread: true })).toHaveLength(2)
    await markRead(ana, { ids: [all[0]!.id] })
    expect(await listNotifications(ana, { unread: true })).toHaveLength(1)
    await markRead(ana, { all: true })
    expect(await listNotifications(ana, { unread: true })).toEqual([])
  })

  it('the unread count is the total, not what fits in a page of the list: older unread notices still count', async () => {
    const { admin, ana } = await team()
    const base = Date.now()
    // Five unread notices from long ago, then forty read ones on top: no page of 30 shows an unread one.
    await getDb().insert(notifications).values(Array.from({ length: 45 }, (_, i) => ({
      userId: ana.userId, kind: 'task_assigned' as const, title: `T${i}`, resourceType: 'task', resourceId: `r${i}`, path: '/tasks',
      createdAt: new Date(base - (45 - i) * 60_000), readAt: i < 5 ? null : new Date(base),
    })))
    expect((await listNotifications(ana, { limit: 30 })).filter(n => !n.readAt)).toEqual([])
    expect(await unreadNotifications(ana)).toEqual({ unread: 5 })
    // Each person's own; reading them all brings it to zero.
    expect(await unreadNotifications(admin)).toEqual({ unread: 0 })
    await markRead(ana, { all: true })
    expect(await unreadNotifications(ana)).toEqual({ unread: 0 })
  })

  it('v0.36.3 order: recent by default; unread_first puts the unread ones first, each group newest first, then limits', async () => {
    const { admin, ana } = await team()
    const base = Date.now()
    // Oldest to newest: u0 unread, r1 read, u2 unread, r3 read, r4 read.
    const rows = [['u0', null], ['r1', base], ['u2', null], ['r3', base], ['r4', base]] as const
    await getDb().insert(notifications).values(rows.map(([title, read], i) => ({
      userId: ana.userId, kind: 'task_assigned' as const, title, resourceType: 'task', resourceId: title, path: '/tasks',
      createdAt: new Date(base - (rows.length - i) * 60_000), readAt: read === null ? null : new Date(read),
    })))
    const titles = async (f: Parameters<typeof listNotifications>[1]) => (await listNotifications(ana, f)).map(n => n.title)
    expect(await titles({})).toEqual(['r4', 'r3', 'u2', 'r1', 'u0']) // unchanged default
    expect(await titles({ order: 'recent' })).toEqual(['r4', 'r3', 'u2', 'r1', 'u0'])
    expect(await titles({ order: 'unread_first' })).toEqual(['u2', 'u0', 'r4', 'r3', 'r1'])
    expect(await titles({ order: 'unread_first', limit: 3 })).toEqual(['u2', 'u0', 'r4']) // the limit cuts after ordering
    expect(await titles({ order: 'unread_first', unread: true })).toEqual(['u2', 'u0'])
    expect(await listNotifications(admin, { order: 'unread_first' })).toEqual([]) // still each person's own
    // The contract: optional, two values, the same for the team and the portal; anything else is a 400.
    for (const q of [routes.listNotifications.query!, routes.portalNotifications.query!]) {
      expect(q.parse({}).order).toBeUndefined()
      expect(q.parse({ order: 'unread_first', limit: '30' })).toMatchObject({ order: 'unread_first', limit: 30 })
      expect(q.safeParse({ order: 'unread' }).success).toBe(false)
    }
  })
})

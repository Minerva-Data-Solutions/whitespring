// v0.3.0 economia-i-portal: client access and portal (product/specs/economia-i-portal.md).
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { authorize } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, clientAccess, session, user } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
import { createArea, setAreaMember } from '../server/services/areas'
import {
  inviteClientUser, listClientAccess, portalMe, revokeClientAccess, revokeClientInvitation, setClientAccess,
} from '../server/services/client-access'
import { saveClient } from '../server/services/clients'
import { acceptInvitation, listPendingInvitations, peekInvitation } from '../server/services/invitations'
import { createProject, listProjects } from '../server/services/projects'
import { listTasks } from '../server/services/tasks'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function setup() {
  const admin = await makeUser('admin', 'Admin') // canPublish by default
  const ana = await makeUser('member', 'Ana') // no publish permission
  const area = await createArea(admin, { name: 'Studio', visibility: 'all_internal' })
  await setAreaMember(admin, area.id, ana.userId, true)
  const acme = await saveClient(admin, { name: 'Acme', locale: 'ca', status: 'active' })
  const other = await saveClient(admin, { name: 'Globex', locale: 'ca', status: 'active' })
  const web = await createProject(admin, { areaId: area.id, name: 'Acme web', clientId: acme.id })
  const app = await createProject(admin, { areaId: area.id, name: 'Acme app', clientId: acme.id })
  const foreign = await createProject(admin, { areaId: area.id, name: 'Globex site', clientId: other.id })
  return { admin, ana, area, acme, other, web, app, foreign }
}

async function invited(admin: Awaited<ReturnType<typeof makeUser>>, clientId: string, opts: { allProjects: boolean, projectIds?: string[] }, email = 'carla@acme.test') {
  const { token } = await inviteClientUser(admin, clientId, { email, ...opts })
  const { userId } = await acceptInvitation({ token, name: 'Carla', password: 'a-long-password-1' })
  return { token, client: await loadActor(userId!) }
}

describe('OR-4 client access', () => {
  it('P17 a client invitation creates a client user and its grant in one go; the link is single-use', async () => {
    const { admin, acme, web } = await setup()
    const { token } = await inviteClientUser(admin, acme.id, { email: 'carla@acme.test', allProjects: false, projectIds: [web.id] })
    expect(await peekInvitation(token)).toMatchObject({ role: 'client', clientName: 'Acme' })
    const { userId } = await acceptInvitation({ token, name: 'Carla', password: 'a-long-password-1' })
    const [u] = await getDb().select().from(user).where(eq(user.id, userId!))
    expect(u).toMatchObject({ role: 'client', kind: 'person' })
    const access = await listClientAccess(admin, acme.id)
    expect(access.users).toEqual([expect.objectContaining({ userId, name: 'Carla', allProjects: false, projects: [{ id: web.id, name: 'Acme web' }], revokedAt: null })])
    await expectFail(acceptInvitation({ token, name: 'Again', password: 'a-long-password-1' }), 400, 'invitation_invalid')
    // Internal invitation lists never show client invitations (and vice versa).
    expect(await listPendingInvitations(admin)).toEqual([])
    const trail = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'client_access.grant'))
    expect(trail).toHaveLength(1)
  })

  it('P17 grants only cover projects of that client the inviter can see, and need the publish permission', async () => {
    const { admin, ana, acme, foreign } = await setup()
    await expectFail(inviteClientUser(admin, acme.id, { allProjects: false, projectIds: [foreign.id] }), 400, 'invalid_project')
    await expectFail(inviteClientUser(admin, acme.id, { allProjects: false, projectIds: [] }), 400, 'projects_required')
    await expectFail(inviteClientUser(ana, acme.id, { allProjects: true }), 403, 'forbidden')
    const { listAreas } = await import('../server/services/areas')
    const personal = (await listAreas(admin)).find(a => a.kind === 'personal')!
    const mine = await createProject(admin, { areaId: personal.id, name: 'Private', clientId: acme.id })
    await expectFail(inviteClientUser(admin, acme.id, { allProjects: false, projectIds: [mine.id] }), 400, 'invalid_project')
  })

  it('P18 a client user cannot reach any internal route, even knowing the URL; internal people cannot use portal routes', async () => {
    const { admin, acme } = await setup()
    const { client } = await invited(admin, acme.id, { allProjects: true })
    expect(client.role).toBe('client')
    for (const [name, c] of Object.entries(routes)) {
      if (c.auth === 'public') continue
      const audience = (c as { audience?: string }).audience ?? 'internal'
      if (audience === 'internal') expect(() => authorize(c, client), name).toThrow(expect.objectContaining({ statusCode: 403 }))
      if (audience === 'portal') expect(() => authorize(c, admin), name).toThrow(expect.objectContaining({ statusCode: 403 }))
    }
    authorize(routes.me, client)
    authorize(routes.portalMe, client)
    // Defence in depth: even if a service were called directly, the client sees nothing internal (area is all_internal).
    expect(await listProjects(client)).toEqual([])
    expect(await listTasks(client)).toEqual([])
  })

  it('P4 revoking access cuts the next request: sessions are closed and the actor no longer loads; history is kept', async () => {
    const { admin, acme } = await setup()
    const { client } = await invited(admin, acme.id, { allProjects: true })
    expect(await portalMe(client)).toMatchObject({ client: { id: acme.id, name: 'Acme' } })
    await getDb().insert(session).values({ id: 's1', token: 't1', userId: client.userId, expiresAt: new Date(Date.now() + 86400_000) })
    await revokeClientAccess(admin, acme.id, client.userId)
    expect(await getDb().select().from(session).where(eq(session.userId, client.userId))).toEqual([])
    await expectFail(loadActor(client.userId), 401, 'unauthenticated')
    const [row] = await getDb().select().from(clientAccess).where(eq(clientAccess.userId, client.userId))
    expect(row!.revokedAt).not.toBeNull()
    expect((await listClientAccess(admin, acme.id)).users[0]!.revokedAt).not.toBeNull()

    // Re-granting restores it (audited), with the new scope.
    await setClientAccess(admin, acme.id, client.userId, { allProjects: true })
    expect((await loadActor(client.userId)).role).toBe('client')
    const actions = (await getDb().select().from(auditEvents).where(eq(auditEvents.resourceId, client.userId))).map(e => e.action)
    expect(actions).toEqual(expect.arrayContaining(['client_access.grant', 'client_access.revoke', 'client_access.update']))
  })

  it('access of one client account cannot be managed through another', async () => {
    const { admin, acme, other } = await setup()
    const { client } = await invited(admin, acme.id, { allProjects: true })
    await expectFail(revokeClientAccess(admin, other.id, client.userId), 404, 'not_found')
    await expectFail(setClientAccess(admin, other.id, client.userId, { allProjects: true }), 404, 'not_found')
    expect((await listClientAccess(admin, other.id)).users).toEqual([])
  })

  it('pending client invitations are listed with the client and can be revoked', async () => {
    const { admin, acme } = await setup()
    const { id, token } = await inviteClientUser(admin, acme.id, { email: 'x@acme.test', allProjects: true })
    expect((await listClientAccess(admin, acme.id)).invitations.map(i => i.id)).toEqual([id])
    await revokeClientInvitation(admin, acme.id, id)
    await expectFail(peekInvitation(token), 400, 'invitation_invalid')
  })
})

// ---------------------------------------------------------------------------------------------------------------------
// OR-5 portal: projects and follow-up (P1–P3, P8)
import { portalProject, portalProjects } from '../server/services/portal'
import { publishProjectInfo, setMilestoneSharing, setProjectPortal } from '../server/services/publishing'
import { getProject, saveMilestone } from '../server/services/projects'
import { createTask } from '../server/services/tasks'
import { createEntry } from '../server/services/time'

describe('OR-5 portal projects', () => {
  async function published() {
    const s = await setup()
    const { admin, web, app } = s
    // Internal-only material that must never reach the portal.
    await createTask(admin, web.id, { title: 'INTERNAL-TASK fix the logo', estimateMinutes: 120 })
    const task = await createTask(admin, web.id, { title: 'Build' })
    const past = new Date(Date.now() - 5 * 3600_000)
    await createEntry(admin, { taskId: task.id, startedAt: past, endedAt: new Date(past.getTime() + 3600_000), note: 'INTERNAL-NOTE' })
    const shared = await saveMilestone(admin, web.id, { title: 'Design approved', dueDate: '2026-12-01' })
    await saveMilestone(admin, web.id, { title: 'INTERNAL-MILESTONE' })
    await setMilestoneSharing(admin, web.id, shared.id, true)
    let p = await getProject(admin, web.id)
    await setProjectPortal(admin, web.id, { version: p.version, enabled: true, clientObjective: 'A faster, clearer website', clientStatus: 'in_progress' })
    p = await getProject(admin, web.id)
    await publishProjectInfo(admin, web.id, p.version)
    p = await getProject(admin, app.id)
    await setProjectPortal(admin, app.id, { version: p.version, enabled: true, clientObjective: 'DRAFT-OBJECTIVE not published yet' })
    return { ...s, shared }
  }

  it('P1 a client sees only portal-enabled projects of its account, and only the granted ones when restricted', async () => {
    const { admin, acme, web, app, foreign } = await published()
    const pf = await getProject(admin, foreign.id)
    await setProjectPortal(admin, foreign.id, { version: pf.version, enabled: true })
    const all = (await invited(admin, acme.id, { allProjects: true })).client
    expect((await portalProjects(all)).map(p => p.name).sort()).toEqual(['Acme app', 'Acme web'])
    const some = (await invited(admin, acme.id, { allProjects: false, projectIds: [web.id] }, 'dani@acme.test')).client
    expect((await portalProjects(some)).map(p => p.id)).toEqual([web.id])
    await expectFail(portalProject(some, app.id), 404, 'not_found')
  })

  it('P2 another client project, a disabled one and a made-up id all answer the same 404', async () => {
    const { admin, acme, app, foreign } = await published()
    const { client } = await invited(admin, acme.id, { allProjects: true })
    const pf = await getProject(admin, foreign.id)
    await setProjectPortal(admin, foreign.id, { version: pf.version, enabled: true })
    await expectFail(portalProject(client, foreign.id), 404, 'not_found')
    await expectFail(portalProject(client, '00000000-0000-4000-8000-000000000000'), 404, 'not_found')
    const pa = await getProject(admin, app.id)
    await setProjectPortal(admin, app.id, { version: pa.version, enabled: false })
    await expectFail(portalProject(client, app.id), 404, 'not_found')
  })

  it('P3 portal responses carry only explicit projections: no tasks, hours, amounts, internal ids, notes or drafts', async () => {
    const { admin, acme, web, app, shared } = await published()
    const { client } = await invited(admin, acme.id, { allProjects: true })
    const list = await portalProjects(client)
    const detail = await portalProject(client, web.id)
    const draftOnly = await portalProject(client, app.id)
    for (const p of list) expect(Object.keys(p).sort()).toEqual(['closed', 'id', 'name', 'objective', 'publishedAt', 'status'])
    expect(Object.keys(detail).sort()).toEqual(['alsoSeenBy', 'closed', 'contact', 'contactEmail', 'currentMilestoneId', 'id', 'links', 'milestones', 'name', 'objective', 'publishedAt', 'status'])
    expect(detail).toMatchObject({ objective: 'A faster, clearer website', status: 'in_progress', milestones: [{ id: shared.id, title: 'Design approved', dueDate: '2026-12-01', done: false }] })
    expect(Object.keys(detail.milestones[0]!).sort()).toEqual(['done', 'dueDate', 'id', 'title'])
    expect(draftOnly).toMatchObject({ objective: null, status: null, publishedAt: null, milestones: [] })
    const text = JSON.stringify({ list, detail, draftOnly })
    for (const leak of ['INTERNAL-TASK', 'INTERNAL-NOTE', 'INTERNAL-MILESTONE', 'DRAFT-OBJECTIVE', '1000', admin.userId, 'agreed', 'budget', 'estimate', 'ownerId', 'areaId', 'currency', 'version'])
      expect(text, leak).not.toContain(leak)
  })

  it('P8 a personal-area project or one without client cannot enable the portal; publishing needs the publish permission', async () => {
    const { admin, ana, area, acme, web } = await setup()
    const { listAreas } = await import('../server/services/areas')
    const personal = (await listAreas(admin)).find(a => a.kind === 'personal')!
    const mine = await createProject(admin, { areaId: personal.id, name: 'Mine', clientId: acme.id })
    await expectFail(setProjectPortal(admin, mine.id, { version: mine.version, enabled: true }), 400, 'portal_not_allowed')
    const internal = await createProject(admin, { areaId: area.id, name: 'No client' })
    await expectFail(setProjectPortal(admin, internal.id, { version: internal.version, enabled: true }), 400, 'portal_not_allowed')
    const p = await getProject(admin, web.id)
    await expectFail(setProjectPortal(ana, web.id, { version: p.version, enabled: true }), 403, 'forbidden')
    await expectFail(publishProjectInfo(ana, web.id, p.version), 403, 'forbidden')
    // Moving an enabled project to another client hides it from the first client at read time.
  })

  it('publishing is explicit, records author and date, and later draft edits stay private until republished', async () => {
    const { admin, acme, web } = await published()
    const { client } = await invited(admin, acme.id, { allProjects: true })
    let p = await getProject(admin, web.id)
    expect(p.portal).toMatchObject({ enabled: true, published: { objective: 'A faster, clearer website', byName: 'Admin' } })
    await setProjectPortal(admin, web.id, { version: p.version, clientObjective: 'NEW-DRAFT' })
    expect((await portalProject(client, web.id)).objective).toBe('A faster, clearer website')
    p = await getProject(admin, web.id)
    await publishProjectInfo(admin, web.id, p.version)
    expect((await portalProject(client, web.id)).objective).toBe('NEW-DRAFT')
    const actions = (await getDb().select().from(auditEvents).where(eq(auditEvents.resourceId, web.id))).map(e => e.action)
    expect(actions).toEqual(expect.arrayContaining(['portal.enable', 'portal.publish_info', 'portal.milestone_share']))
  })
})

describe('portal boundary', () => {
  it('handlers under /api/v1/portal only import the portal read services', async () => {
    const { readdirSync, readFileSync, statSync } = await import('node:fs')
    const { join } = await import('node:path')
    const dir = join(__dirname, '../server/api/v1/portal')
    const walk = (d: string): string[] => readdirSync(d).flatMap(f => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]))
    for (const f of walk(dir)) {
      const services = [...readFileSync(f, 'utf8').matchAll(/from '[./]*services\/([\w/-]+)'/g)].map(m => m[1])
      expect(services.every(s => s === 'portal' || s === 'client-access'), f).toBe(true)
    }
  })
})

// ---------------------------------------------------------------------------------------------------------------------
// OR-6 published project updates (P4 withdrawal, P5 updates, P20)
import { renderMarkdown } from '../server/services/markdown'
import { portalUpdates } from '../server/services/portal'
import { createUpdate, editUpdate, listUpdates, publishUpdate, withdrawUpdate } from '../server/services/updates'

describe('OR-6 project updates', () => {
  async function ready() {
    const s = await setup()
    const p = await getProject(s.admin, s.web.id)
    await setProjectPortal(s.admin, s.web.id, { version: p.version, enabled: true })
    const { client } = await invited(s.admin, s.acme.id, { allProjects: true })
    return { ...s, client }
  }

  it('P5 a new update is private until published; publishing records author and date and publishes nothing else', async () => {
    const { admin, ana, web, client } = await ready()
    const a = await createUpdate(ana, web.id, { title: 'Week 45', body: 'Design **approved**.' }) // any internal member can draft
    const b = await createUpdate(admin, web.id, { body: 'Second draft' })
    expect(await portalUpdates(client, web.id)).toEqual([])
    await expectFail(publishUpdate(ana, a.id, a.version), 403, 'forbidden') // publishing needs the permission
    await publishUpdate(admin, a.id, a.version)
    const visible = await portalUpdates(client, web.id)
    expect(visible).toEqual([{ id: a.id, title: 'Week 45', bodyHtml: '<p>Design <strong>approved</strong>.</p>\n', publishedAt: expect.any(Date) }])
    const internal = await listUpdates(admin, web.id)
    expect(internal.find(u => u.id === a.id)).toMatchObject({ status: 'published', authorName: 'Ana', publishedByName: 'Admin' })
    expect(internal.find(u => u.id === b.id)).toMatchObject({ status: 'draft', publishedAt: null })
    // Published text is immutable.
    await expectFail(editUpdate(admin, a.id, { version: a.version + 1, body: 'changed' }), 409, 'not_draft')
  })

  it('P4 withdrawing removes the update from the portal at the next read, with no trace in lists or counters', async () => {
    const { admin, web, client } = await ready()
    const u = await createUpdate(admin, web.id, { title: 'SECRET-TITLE', body: 'x' })
    const pub = await publishUpdate(admin, u.id, u.version)
    expect(await portalUpdates(client, web.id)).toHaveLength(1)
    await withdrawUpdate(admin, u.id, pub.version)
    expect(await portalUpdates(client, web.id)).toEqual([])
    expect(JSON.stringify(await portalProject(client, web.id))).not.toContain('SECRET-TITLE')
    const actions = (await getDb().select().from(auditEvents).where(eq(auditEvents.resourceId, u.id))).map(e => e.action)
    expect(actions).toEqual(['update.publish', 'update.withdraw'])
  })

  it('updates of a project the client cannot see answer 404', async () => {
    const { admin, foreign, client } = await ready()
    const pf = await getProject(admin, foreign.id)
    await setProjectPortal(admin, foreign.id, { version: pf.version, enabled: true })
    const u = await createUpdate(admin, foreign.id, { body: 'Other client' })
    await publishUpdate(admin, u.id, u.version)
    await expectFail(portalUpdates(client, foreign.id), 404, 'not_found')
  })

  it('P20 Markdown is rendered without raw HTML, scripts, event handlers, javascript: links or remote images', () => {
    const html = renderMarkdown([
      '<script>alert(1)</script>',
      '<img src=x onerror=alert(1)>',
      '[click](javascript:alert(1))',
      '![tracker](https://evil.example/pixel.png)',
      '[ok](https://example.com)',
    ].join('\n\n'))
    expect(html).not.toMatch(/<script|<img|<[^>]*\son\w+=|href="javascript:/i) // escaped text like &lt;img onerror&gt; is inert
    expect(html).toContain('&lt;script&gt;')
    expect(html).toContain('<a href="https://example.com" rel="noopener noreferrer nofollow" target="_blank">ok</a>')
  })
})

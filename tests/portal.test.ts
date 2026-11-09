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

// v0.6.0 portal-client OR-2: client requests — states, separate threads, linked tasks, visibility.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents, internalMemberships } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
import { createArea, setAreaMember } from '../server/services/areas'
import { inviteClientUser } from '../server/services/client-access'
import { saveClient } from '../server/services/clients'
import {
  commentOnRequest, createRequestForClient, createTaskFromRequest, getRequest, linkRequestTask, listRequests, setRequestStatus, unlinkRequestTask,
} from '../server/services/client-requests'
import { acceptInvitation } from '../server/services/invitations'
import { listNotifications } from '../server/services/notifications'
import { portalCreateRequest, portalReplyRequest, portalRequest, portalRequests } from '../server/services/portal'
import { createProject, getProject, updateProject } from '../server/services/projects'
import { setProjectPortal } from '../server/services/publishing'
import { createTask } from '../server/services/tasks'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function setup() {
  const admin = await makeUser('admin', 'Admin') // publisher
  const ana = await makeUser('member', 'Ana') // owner, no publish permission
  const outsider = await makeUser('member', 'Out')
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  await setAreaMember(admin, area.id, ana.userId, true)
  const acme = await saveClient(admin, { name: 'Acme', locale: 'ca', status: 'active' })
  const other = await saveClient(admin, { name: 'Globex', locale: 'ca', status: 'active' })
  const web = await createProject(admin, { areaId: area.id, name: 'Acme web', clientId: acme.id, ownerId: ana.userId })
  const app = await createProject(admin, { areaId: area.id, name: 'Acme app', clientId: acme.id })
  for (const p of [web, app]) await setProjectPortal(admin, p.id, { version: (await getProject(admin, p.id)).version, enabled: true })
  const client = async (email: string, clientId: string, grant: { allProjects: boolean, projectIds?: string[] }) => {
    const { token } = await inviteClientUser(admin, clientId, grant)
    const { userId } = await acceptInvitation({ token, name: email.split('@')[0]!, email, password: 'a-long-password-1' })
    return loadActor(userId!)
  }
  return {
    admin, ana, outsider, web, app,
    carla: await client('carla@acme.test', acme.id, { allProjects: true }),
    pere: await client('pere@acme.test', acme.id, { allProjects: false, projectIds: [app.id] }),
    gina: await client('gina@globex.test', other.id, { allProjects: true }),
  }
}

describe('client requests (portal-client 02)', () => {
  it('a client opens a request; the team talks in two threads; the client only sees its own thread', async () => {
    const { admin, ana, web, carla } = await setup()
    const r = await portalCreateRequest(carla, web.id, { kind: 'change', title: 'Canviar el logo', body: 'El **nou** logo' })
    expect((await listNotifications(ana, {})).map(n => [n.kind, n.title, n.path])).toEqual([['client_request', 'Canviar el logo', `/requests/${r.id}`]])
    await commentOnRequest(ana, r.id, { audience: 'internal', body: 'INTERNAL-NOTE' })
    await expectFail(commentOnRequest(ana, r.id, { audience: 'client', body: 'x' }), 403, 'forbidden') // replying needs publish
    await commentOnRequest(admin, r.id, { audience: 'client', body: 'Ho mirem' })
    await portalReplyRequest(carla, r.id, { body: 'Gràcies' })
    // The reply notifies the owner and the team members who wrote in it.
    for (const who of [ana, admin]) expect((await listNotifications(who, {})).some(n => n.kind === 'client_request_reply')).toBe(true)
    const seen = await portalRequest(carla, r.id)
    expect(seen.bodyHtml).toContain('<strong>nou</strong>')
    expect(seen.comments.map(c => [c.authorName, c.fromTeam])).toEqual([['Admin', true], ['carla', false]])
    expect(JSON.stringify(seen)).not.toContain('INTERNAL-NOTE')
    expect(Object.keys(seen).sort()).toEqual(['attachments', 'bodyHtml', 'canReply', 'closedReason', 'comments', 'createdAt', 'createdByName', 'follows', 'fromTeam', 'id', 'kind', 'mine', 'projectId', 'status', 'title', 'updatedAt'])
    const inside = await getRequest(ana, r.id)
    expect(inside.comments.map(c => c.audience)).toEqual(['internal', 'client', 'client'])
  })

  it('states move by the team with version; discarding needs a reason; closed requests take no client replies', async () => {
    const { admin, ana, web, carla } = await setup()
    const r = await portalCreateRequest(carla, web.id, { kind: 'issue', title: 'Error al formulari', body: 'No envia' })
    const row = (await listRequests(admin, { projectId: web.id }))[0]!
    await expectFail(setRequestStatus(ana, r.id, { version: row.version, status: 'in_progress' }), 403, 'forbidden')
    const moved = await setRequestStatus(admin, r.id, { version: row.version, status: 'in_progress' })
    await expectFail(setRequestStatus(admin, r.id, { version: row.version, status: 'resolved' }), 409, 'stale')
    await expectFail(setRequestStatus(admin, r.id, { version: moved.version, status: 'discarded' }), 400, 'reason_required')
    const closed = await setRequestStatus(admin, r.id, { version: moved.version, status: 'discarded', reason: 'Duplicada de la #1' })
    expect((await portalRequests(carla, web.id))[0]).toMatchObject({ status: 'discarded', closedReason: 'Duplicada de la #1' })
    expect((await portalRequest(carla, r.id)).canReply).toBe(false)
    await expectFail(portalReplyRequest(carla, r.id, { body: 'però…' }), 409, 'request_closed')
    // The team may reopen.
    await setRequestStatus(admin, r.id, { version: closed.version, status: 'in_progress' })
    await portalReplyRequest(carla, r.id, { body: 'Ara sí' })
    expect((await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'client_request.status'))).length).toBe(3)
  })

  it('tasks are created and linked from a request without changing it; the client never sees them', async () => {
    const { admin, ana, web, app, carla } = await setup()
    const r = await portalCreateRequest(carla, web.id, { kind: 'change', title: 'Canviar el logo', body: '…' })
    const t = await createTaskFromRequest(ana, r.id, {})
    expect(t).toMatchObject({ title: 'Canviar el logo', projectId: web.id })
    const other = await createTask(admin, app.id, { title: 'Another project' })
    await expectFail(linkRequestTask(ana, r.id, other.id), 400, 'invalid_relation')
    const same = await createTask(admin, web.id, { title: 'Revisar colors' })
    await linkRequestTask(ana, r.id, same.id)
    expect((await getRequest(ana, r.id)).tasks.map(x => x.title)).toEqual(['Canviar el logo', 'Revisar colors'])
    await unlinkRequestTask(ana, r.id, same.id)
    expect((await getRequest(ana, r.id)).status).toBe('new')
    expect(JSON.stringify(await portalRequest(carla, r.id))).not.toContain('Revisar colors')
  })

  it('visibility: the whole account sees the project\'s requests; other projects, clients and outsiders do not', async () => {
    const { admin, outsider, web, app, carla, pere, gina } = await setup()
    const onWeb = await portalCreateRequest(carla, web.id, { kind: 'question', title: 'Quan?', body: '…' })
    const onApp = await portalCreateRequest(carla, app.id, { kind: 'question', title: 'I l\'app?', body: '…' })
    expect((await portalRequests(pere, app.id)).map(r => r.id)).toEqual([onApp.id]) // same account, granted project
    await expectFail(portalRequest(pere, onWeb.id), 404) // project not granted to Pere
    await expectFail(portalRequest(gina, onApp.id), 404)
    await expectFail(portalCreateRequest(gina, web.id, { kind: 'issue', title: 'x', body: 'y' }), 404)
    await expectFail(getRequest(outsider, onWeb.id), 404)
    expect(await listRequests(outsider)).toEqual([])
    // Team-registered request: visible to the client, marked as created by the team.
    const byTeam = await createRequestForClient(admin, web.id, { kind: 'change', title: 'Per telèfon', body: 'Ens ho van dir' })
    expect(byTeam.createdByTeam).toBe(true)
    expect((await portalRequests(carla, web.id)).map(r => r.title)).toContain('Per telèfon')
    await getDb().update(internalMemberships).set({ canPublish: false }).where(eq(internalMemberships.userId, admin.userId))
    await expectFail(createRequestForClient(await loadActor(admin.userId), web.id, { kind: 'change', title: 'x', body: 'y' }), 403)
  })

  it('finished projects: no new requests or replies', async () => {
    const { admin, web, carla } = await setup()
    const r = await portalCreateRequest(carla, web.id, { kind: 'question', title: 'Q', body: '…' })
    await updateProject(admin, web.id, (await getProject(admin, web.id)).version, { status: 'archived' })
    await expectFail(portalCreateRequest(carla, web.id, { kind: 'question', title: 'Q2', body: '…' }), 409, 'project_closed')
    await expectFail(portalReplyRequest(carla, r.id, { body: 'hi' }), 409, 'project_closed')
    expect((await portalRequest(carla, r.id)).canReply).toBe(false)
  })
})

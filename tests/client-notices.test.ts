// v0.6.0 portal-client OR-5: notices for client users — portal inbox, email per kind, team replies.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { emailOutbox } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
import { createArea, setAreaMember } from '../server/services/areas'
import { inviteClientUser, revokeClientAccess } from '../server/services/client-access'
import { commentOnRequest, createRequestForClient, listRequests, setRequestStatus } from '../server/services/client-requests'
import { saveClient } from '../server/services/clients'
import { getNotificationPreferences, setNotificationPreference } from '../server/services/notifications'
import { acceptInvitation } from '../server/services/invitations'
import {
  portalCreateRequest, portalMarkRead, portalNotificationPreferences, portalNotifications, portalUnreadNotifications, portalReplyRequest, portalSetNotificationPreference,
} from '../server/services/portal'
import { createProject, getProject } from '../server/services/projects'
import { setProjectPortal } from '../server/services/publishing'
import { createUpdate, publishUpdate } from '../server/services/updates'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)
const SMTP = { SMTP_HOST: 'smtp.test', SMTP_PORT: '2525', SMTP_FROM: 'Whitespring <no-reply@example.test>' }
afterEach(() => { for (const k of Object.keys(SMTP)) delete process.env[k] })

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  await setAreaMember(admin, area.id, ana.userId, true)
  const acme = await saveClient(admin, { name: 'Acme', locale: 'ca', status: 'active' })
  const web = await createProject(admin, { areaId: area.id, name: 'Acme web', clientId: acme.id, ownerId: ana.userId })
  await setProjectPortal(admin, web.id, { version: (await getProject(admin, web.id)).version, enabled: true })
  const client = async (email: string) => {
    const { token } = await inviteClientUser(admin, acme.id, { allProjects: true })
    const { userId } = await acceptInvitation({ token, name: email.split('@')[0]!, email, password: 'a-long-password-1' })
    return loadActor(userId!)
  }
  const carla = await client('carla@acme.test')
  const pere = await client('pere@acme.test')
  Object.assign(process.env, SMTP)
  return { admin, ana, acme, web, carla, pere }
}
const mails = async () => (await getDb().select().from(emailOutbox)).map(m => [m.to, m.kind])

describe('client notices (portal-client 05)', () => {
  it('a publication reaches every client user who sees the project, in the portal and by email', async () => {
    const { admin, web, carla, pere } = await setup()
    const up = await createUpdate(admin, web.id, { title: 'Setmana 1', body: 'INTERNAL-BODY' })
    await publishUpdate(admin, up.id, up.version)
    for (const who of [carla, pere]) {
      const n = await portalNotifications(who, {})
      expect(n[0]).not.toHaveProperty('actor') // never who in the team published it
      expect(n.map(x => [x.kind, x.title, x.path])).toEqual([['portal_published', 'Acme web', `/portal/projects/${web.id}`]]) // one notice per publication (v0.48.0)
      expect(JSON.stringify(n)).not.toContain('INTERNAL')
    }
    expect((await mails()).sort()).toEqual([['carla@acme.test', 'clientPublished'], ['pere@acme.test', 'clientPublished']])
  })

  it('a team reply tells whoever opened the request and the client users who replied, not the whole account', async () => {
    const { admin, ana, web, carla, pere } = await setup()
    const r = await portalCreateRequest(carla, web.id, { kind: 'question', title: 'Quan?', body: '…' })
    await commentOnRequest(ana, r.id, { audience: 'internal', body: 'nota' }) // internal: nobody outside
    expect(await portalNotifications(carla, {})).toEqual([])
    await commentOnRequest(admin, r.id, { audience: 'client', body: 'Dilluns' })
    expect((await portalNotifications(carla, {})).map(n => [n.kind, n.title, n.path])).toEqual([['request_reply', 'Quan?', `/portal/requests/${r.id}`]])
    expect(await portalNotifications(pere, {})).toEqual([])
    await portalReplyRequest(pere, r.id, { body: 'Perfecte' })
    // Resolving with a message is an answer too: both now.
    const row = (await listRequests(admin, { projectId: web.id }))[0]!
    await setRequestStatus(admin, r.id, { version: row.version, status: 'resolved', reason: 'Fet' })
    expect((await portalNotifications(pere, {})).map(n => n.kind)).toEqual(['request_reply'])
    expect((await portalNotifications(carla, {})).length).toBe(2)
    expect((await mails()).filter(m => m[1] === 'clientReply').length).toBe(3)
    // A request the team registered has no client author to tell.
    const byTeam = await createRequestForClient(admin, web.id, { kind: 'change', title: 'Per telèfon', body: '…' })
    await commentOnRequest(admin, byTeam.id, { audience: 'client', body: 'Ho fem' })
    expect((await portalNotifications(carla, {})).length).toBe(2)
  })

  it('email per kind can be turned off; the portal still shows the notice; read state is mine', async () => {
    const { admin, web, carla, pere } = await setup()
    expect((await portalNotificationPreferences(carla)).map(p => p.kind)).toEqual(['portal_published', 'portal_reminder', 'request_reply'])
    await portalSetNotificationPreference(carla, 'portal_published', { email: false })
    await expectFail(setNotificationPreference(carla, 'task_assigned', { email: false }), 400, 'invalid_kind')
    const up = await createUpdate(admin, web.id, { title: 'Setmana 2', body: '…' })
    await publishUpdate(admin, up.id, up.version)
    expect(await mails()).toEqual([['pere@acme.test', 'clientPublished']])
    expect((await portalNotifications(carla, {})).length).toBe(1)
    expect(await portalUnreadNotifications(carla)).toEqual({ unread: 1, conversations: {} })
    await portalMarkRead(carla, { all: true })
    expect((await portalNotifications(carla, { unread: true }))).toEqual([])
    expect(await portalUnreadNotifications(carla)).toEqual({ unread: 0, conversations: {} })
    expect((await portalNotifications(pere, { unread: true })).length).toBe(1)
    expect(await portalUnreadNotifications(pere)).toEqual({ unread: 1, conversations: {} })
    // The team does not see client kinds among its preferences, and can now turn off the v0.6.0 team kinds.
    const teamKinds = (await getNotificationPreferences(admin)).map(p => p.kind)
    expect(teamKinds).not.toContain('portal_published')
    await setNotificationPreference(admin, 'client_request', { email: false })
  })

  it('revoked access: no more notices', async () => {
    const { admin, acme, web, carla } = await setup()
    await revokeClientAccess(admin, acme.id, carla.userId)
    const up = await createUpdate(admin, web.id, { title: 'S3', body: '…' })
    await publishUpdate(admin, up.id, up.version)
    expect((await mails()).map(m => m[0])).toEqual(['pere@acme.test'])
    await expectFail(portalNotifications(carla, {}), 401)
    await expectFail(portalUnreadNotifications(carla), 401)
  })

  it('v0.36.3: the portal inbox takes order=unread_first too, and still only for someone with access', async () => {
    const { admin, acme, web, carla } = await setup()
    const oldestFirst: string[] = []
    for (const title of ['Setmana 1', 'Setmana 2']) {
      const up = await createUpdate(admin, web.id, { title, body: '…' })
      await publishUpdate(admin, up.id, up.version)
      oldestFirst.push((await portalNotifications(carla, {}))[0]!.id)
    }
    const [first, second] = oldestFirst
    await portalMarkRead(carla, { ids: [second!] })
    expect((await portalNotifications(carla, {})).map(n => n.id)).toEqual([second, first])
    expect((await portalNotifications(carla, { order: 'unread_first' })).map(n => n.id)).toEqual([first, second])
    await revokeClientAccess(admin, acme.id, carla.userId)
    await expectFail(portalNotifications(carla, { order: 'unread_first' }), 401)
  })
})

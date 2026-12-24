// v0.6.0 portal-client OR-4: documents clients bring to a project or a request.
import { Readable } from 'node:stream'
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { files } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
import { createArea, setAreaMember } from '../server/services/areas'
import { inviteClientUser } from '../server/services/client-access'
import { archiveClientDocument, linkDocumentTask, listClientDocuments, reviewClientDocument, unlinkDocumentTask } from '../server/services/client-documents'
import { setClientQuota } from '../server/services/client-quota'
import { setRequestStatus, listRequests } from '../server/services/client-requests'
import { saveClient } from '../server/services/clients'
import { internalFile } from '../server/services/deliverables'
import { acceptInvitation } from '../server/services/invitations'
import { listNotifications } from '../server/services/notifications'
import {
  portalBeginUpload, portalCreateRequest, portalDocumentFile, portalDocuments, portalRequest, portalStoreDocument, portalWithdrawDocument,
} from '../server/services/portal'
import { createProject, getProject, updateProject } from '../server/services/projects'
import { setProjectPortal } from '../server/services/publishing'
import { createTask } from '../server/services/tasks'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)
const PDF = Buffer.from('%PDF-1.4\n% client\n')

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana') // owner
  const outsider = await makeUser('member', 'Out')
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  await setAreaMember(admin, area.id, ana.userId, true)
  const acme = await saveClient(admin, { name: 'Acme', locale: 'ca', status: 'active' })
  const other = await saveClient(admin, { name: 'Globex', locale: 'ca', status: 'active' })
  const web = await createProject(admin, { areaId: area.id, name: 'Acme web', clientId: acme.id, ownerId: ana.userId })
  await setProjectPortal(admin, web.id, { version: (await getProject(admin, web.id)).version, enabled: true })
  const client = async (email: string, clientId: string) => {
    const { token } = await inviteClientUser(admin, clientId, { allProjects: true })
    const { userId } = await acceptInvitation({ token, name: email.split('@')[0]!, email, password: 'a-long-password-1' })
    return loadActor(userId!)
  }
  return { admin, ana, outsider, acme, web, carla: await client('carla@acme.test', acme.id), pere: await client('pere@acme.test', acme.id), gina: await client('gina@globex.test', other.id) }
}
type Who = Awaited<ReturnType<typeof loadActor>>
const upload = async (who: Who, projectId: string, name: string, data: Buffer = PDF, requestId: string | null = null) =>
  portalStoreDocument(who, await portalBeginUpload(who, projectId, requestId, data.length), Readable.from([data]), name)

describe('client documents (portal-client 03/04)', () => {
  it('a client uploads to the project and to a request; the account sees them; the team sees them pending review', async () => {
    const { ana, web, carla, pere } = await setup()
    const d1 = await upload(carla, web.id, 'brief.pdf')
    const req = await portalCreateRequest(carla, web.id, { kind: 'change', title: 'Logo nou', body: 'Adjunt' })
    await upload(carla, web.id, 'logo.png', Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 2]), req.id)
    expect(d1).toMatchObject({ name: 'brief.pdf', type: 'application/pdf', reviewStatus: 'pending' })
    const seen = await portalDocuments(pere, web.id) // same account, other user
    expect(seen.map(d => [d.name, d.uploadedByName, d.canWithdraw])).toEqual([['logo.png', 'carla', false], ['brief.pdf', 'carla', false]])
    expect(Object.keys(seen[0]!).sort()).toEqual(['canWithdraw', 'createdAt', 'id', 'mine', 'name', 'reviewStatus', 'size', 'type', 'uploadedByName'])
    expect((await portalRequest(carla, req.id)).attachments.map(a => a.name)).toEqual(['logo.png'])
    const inside = await listClientDocuments(ana, web.id)
    expect(inside.map(d => [d.name, d.reviewStatus, d.scanStatus, d.requestTitle])).toEqual([['logo.png', 'pending', 'not_scanned', 'Logo nou'], ['brief.pdf', 'pending', 'not_scanned', null]])
    // Two uploads within minutes: one notice for the owner.
    expect((await listNotifications(ana, {})).filter(n => n.kind === 'client_files').map(n => n.title)).toEqual(['Acme web'])
    expect((await internalFile(ana, inside[1]!.fileId)).name).toBe('brief.pdf')
  })

  it('only the client policy applies: no generic ZIP; files count to the account quota and nothing is kept on refusal', async () => {
    const { admin, acme, web, carla } = await setup()
    const zip = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), Buffer.alloc(26), Buffer.from('x')])
    await expectFail(upload(carla, web.id, 'pack.zip', zip), 400, 'file_type_not_allowed')
    await setClientQuota(admin, acme.id, PDF.length * 2)
    await upload(carla, web.id, 'a.pdf')
    await upload(carla, web.id, 'b.pdf')
    await expectFail(upload(carla, web.id, 'c.pdf'), 413, 'quota_exceeded')
    expect((await getDb().select().from(files).where(eq(files.clientAccountId, acme.id))).length).toBe(2)
  })

  it('review, links to tasks of the same project, archive and withdraw; archived documents leave the portal and are kept', async () => {
    const { admin, ana, outsider, web, carla, pere } = await setup()
    const d = await upload(carla, web.id, 'brief.pdf')
    await reviewClientDocument(ana, d.id)
    expect((await portalDocuments(carla, web.id))[0]!.reviewStatus).toBe('reviewed')
    const t = await createTask(ana, web.id, { title: 'Llegir el briefing' })
    await linkDocumentTask(ana, d.id, t.id)
    expect((await listClientDocuments(ana, web.id))[0]!.tasks.map(x => x.title)).toEqual(['Llegir el briefing'])
    await unlinkDocumentTask(ana, d.id, t.id)
    await expectFail(reviewClientDocument(outsider, d.id), 404)
    await expectFail(portalWithdrawDocument(pere, d.id), 404) // not the uploader
    await portalWithdrawDocument(carla, d.id)
    expect(await portalDocuments(carla, web.id)).toEqual([])
    await expectFail(portalDocumentFile(carla, d.id), 404)
    expect((await listClientDocuments(ana, web.id, { archived: true }))[0]!.archivedAt).toBeInstanceOf(Date)
    // Taken back stays taken back; what the team archived can be brought back.
    await expectFail(archiveClientDocument(admin, d.id, false), 409, 'file_withdrawn')
    const kept = await upload(carla, web.id, 'logo.pdf')
    await archiveClientDocument(admin, kept.id, true)
    expect(await portalDocuments(carla, web.id)).toEqual([])
    await archiveClientDocument(admin, kept.id, false)
    expect((await portalDocuments(carla, web.id)).length).toBe(1)
  })

  it('other clients, finished projects and closed requests cannot receive uploads', async () => {
    const { admin, web, carla, gina } = await setup()
    await expectFail(portalBeginUpload(gina, web.id, null, 10), 404)
    const req = await portalCreateRequest(carla, web.id, { kind: 'question', title: 'Q', body: '…' })
    const row = (await listRequests(admin, { projectId: web.id }))[0]!
    await setRequestStatus(admin, req.id, { version: row.version, status: 'resolved' })
    await expectFail(portalBeginUpload(carla, web.id, req.id, 10), 409, 'request_closed')
    await updateProject(admin, web.id, (await getProject(admin, web.id)).version, { status: 'completed' })
    await expectFail(portalBeginUpload(carla, web.id, null, 10), 409, 'project_closed')
  })
})

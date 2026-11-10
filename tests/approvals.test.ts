// v0.6.0 portal-client OR-1: client decisions on deliverable versions and read-only finished projects.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents, comments, versionDecisions } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
import { createArea, setAreaMember } from '../server/services/areas'
import { inviteClientUser } from '../server/services/client-access'
import { saveClient } from '../server/services/clients'
import { addVersion, createDeliverable, listDecisions, listDeliverables, publishVersion, withdrawVersion } from '../server/services/deliverables'
import { acceptInvitation } from '../server/services/invitations'
import { listNotifications } from '../server/services/notifications'
import { portalComment, portalDecide, portalDeliverables, portalProjects } from '../server/services/portal'
import { createProject, getProject, updateProject } from '../server/services/projects'
import { setProjectPortal } from '../server/services/publishing'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function setup() {
  const admin = await makeUser('admin', 'Admin') // publisher
  const ana = await makeUser('member', 'Ana') // project owner
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  await setAreaMember(admin, area.id, ana.userId, true)
  const acme = await saveClient(admin, { name: 'Acme', locale: 'ca', status: 'active' })
  const other = await saveClient(admin, { name: 'Globex', locale: 'ca', status: 'active' })
  const web = await createProject(admin, { areaId: area.id, name: 'Acme web', clientId: acme.id, ownerId: ana.userId })
  const foreign = await createProject(admin, { areaId: area.id, name: 'Globex site', clientId: other.id })
  for (const p of [web, foreign]) await setProjectPortal(admin, p.id, { version: (await getProject(admin, p.id)).version, enabled: true })
  const client = async (email: string, clientId = acme.id) => {
    const { token } = await inviteClientUser(admin, clientId, { allProjects: true })
    const { userId } = await acceptInvitation({ token, name: email.split('@')[0]!, email, password: 'a-long-password-1' })
    return loadActor(userId!)
  }
  const d = await createDeliverable(admin, web.id, { title: 'Brand book' })
  const v1 = await addVersion(admin, d.id, { note: 'First' })
  await publishVersion(admin, v1.id)
  return { admin, ana, web, foreign, d, v1, carla: await client('carla@acme.test'), pere: await client('pere@acme.test'), gina: await client('gina@globex.test', other.id) }
}
const state = async (actor: Awaited<ReturnType<typeof loadActor>>, projectId: string) => (await portalDeliverables(actor, projectId))[0]!.versions.map(v => [v.number, v.decision.state, v.canDecide])

describe('version decisions (portal-client 01)', () => {
  it('one state per version: the latest decision wins, history is kept, comment goes to the client thread', async () => {
    const { admin, web, d, v1, carla, pere } = await setup()
    expect(await state(carla, web.id)).toEqual([[1, 'pending', true]])
    await expectFail(portalDecide(carla, v1.id, { decision: 'changes_requested', comment: '  ' }), 400, 'comment_required')
    await portalDecide(carla, v1.id, { decision: 'changes_requested', comment: 'Bigger logo, please' })
    await portalDecide(pere, v1.id, { decision: 'approved' })
    expect(await state(carla, web.id)).toEqual([[1, 'approved', true]])
    const [first] = (await portalDeliverables(carla, web.id))[0]!.versions
    expect(first!.decision.decidedByName).toBe('pere')
    expect((await listDecisions(admin, d.id)).map(x => [x.decision, x.decidedByName, x.comment])).toEqual([['approved', 'pere', null], ['changes_requested', 'carla', 'Bigger logo, please']])
    const thread = await getDb().select().from(comments).where(eq(comments.resourceId, d.id))
    expect(thread.map(c => [c.audience, c.body])).toEqual([['client', 'Bigger logo, please']])
    expect((await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'deliverable_version.decision'))).length).toBe(2)
    // Append-only: a trigger refuses any change or deletion, even by SQL.
    await expect(getDb().update(versionDecisions).set({ decision: 'approved' })).rejects.toThrow()
    await expect(getDb().delete(versionDecisions)).rejects.toThrow()
  })

  it('only the latest published version can be decided; a new version starts pending and old decisions stay', async () => {
    const { admin, web, d, v1, carla } = await setup()
    await portalDecide(carla, v1.id, { decision: 'approved' })
    const v2 = await addVersion(admin, d.id, { note: 'Second' })
    await publishVersion(admin, v2.id)
    expect(await state(carla, web.id)).toEqual([[2, 'pending', true], [1, 'approved', false]])
    await expectFail(portalDecide(carla, v1.id, { decision: 'approved' }), 409, 'not_latest_version')
    await withdrawVersion(admin, v2.id)
    await expectFail(portalDecide(carla, v2.id, { decision: 'approved' }), 404) // withdrawn: not in the portal any more
    expect((await listDeliverables(admin, web.id))[0]!.versions.map(v => [v.number, v.status, v.decision?.state])).toEqual([[2, 'withdrawn', 'pending'], [1, 'published', 'approved']])
  })

  it('other clients and drafts are 404; the team is told without the comment', async () => {
    const { admin, ana, web, d, v1, carla, gina } = await setup()
    await expectFail(portalDecide(gina, v1.id, { decision: 'approved' }), 404)
    const draft = await addVersion(admin, d.id, { note: 'Draft' })
    await expectFail(portalDecide(carla, draft.id, { decision: 'approved' }), 404)
    await portalDecide(carla, v1.id, { decision: 'changes_requested', comment: 'SECRET-COMMENT' })
    for (const who of [ana, admin]) {
      const n = (await listNotifications(who, {})).filter(x => x.kind === 'version_changes_requested')
      expect(n.map(x => [x.title, x.path])).toEqual([['Brand book v1', `/projects/${web.id}`]])
      expect(JSON.stringify(n)).not.toContain('SECRET')
    }
  })

  it('finished projects are read-only in the portal', async () => {
    const { admin, web, d, v1, carla } = await setup()
    await updateProject(admin, web.id, (await getProject(admin, web.id)).version, { status: 'completed' })
    expect((await portalProjects(carla)).find(p => p.id === web.id)?.closed).toBe(true)
    expect(await state(carla, web.id)).toEqual([[1, 'pending', false]])
    await expectFail(portalDecide(carla, v1.id, { decision: 'approved' }), 409, 'project_closed')
    await expectFail(portalComment(carla, d.id, { body: 'hi' }), 409, 'project_closed')
    await updateProject(admin, web.id, (await getProject(admin, web.id)).version, { status: 'active' })
    await portalDecide(carla, v1.id, { decision: 'approved' })
  })
})

// v0.48.0 client-portal: what reaches the client is what a person reviewed, taking it back undoes it, and nothing is
// lost or told to whoever may not see it while the team works on it.
import { existsSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { eq } from 'drizzle-orm'
import type { PoolClient } from 'pg'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { needsApprovalFor } from '../server/contracts/authorize'
import { routes, type Contract } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { deliverableVersions, files, projects, proposals } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createAgent } from '../server/services/agents'
import { createArea, setAreaMember } from '../server/services/areas'
import { inviteClientUser } from '../server/services/client-access'
import { saveClient } from '../server/services/clients'
import { addVersion, copyVersion, createDeliverable, publishVersion, updateDeliverable, updateVersion } from '../server/services/deliverables'
import { filePath } from '../server/services/files'
import { acceptInvitation } from '../server/services/invitations'
import { portalAsks, portalDeliverables, portalOpenAnswer, portalProject, portalSubmitAnswer } from '../server/services/portal'
import { createClientAsk, updateClientAsk } from '../server/services/portal/asks'
import { contactChoices, findContact } from '../server/services/portal/contact'
import { createProjectLink, updateProjectLink, withdrawProjectLink } from '../server/services/portal/links'
import { getProjectPortal } from '../server/services/portal/overview'
import { discardPortalDraft, listPortalPublications, publishPortal, withdrawPortalItem } from '../server/services/portal/publications'
import { createProject, getProject, saveMilestone } from '../server/services/projects'
import { approveProposal, createProposal, type ProposalInput } from '../server/services/proposals'
import { setMilestoneShareDraft, setProjectPortal } from '../server/services/publishing'
import { createUpdate, editUpdate } from '../server/services/updates'
import { cutText } from '../shared/utils/cut-text'
import { preselectedDrafts } from '../shared/utils/portal-drafts'
import { expectFail, makeUser, resetDb } from './helpers'
import { serviceExecutor } from './route-runner'

/** Files the file system refuses to remove, while they can still be read. */
const stuck = vi.hoisted(() => new Set<string>())
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof import('node:fs/promises')>()
  const rm: typeof real.rm = async (path, options) => {
    if (stuck.has(String(path))) throw Object.assign(new Error('stuck'), { code: 'EPERM' })
    return real.rm(path, options)
  }
  return { ...real, rm, default: { ...real, rm } }
})

beforeEach(resetDb)

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana') // no publish permission
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  const bot = await createAgent(admin, { name: 'Redactor', scope: 'write', expiresInDays: null })
  for (const id of [ana.userId, bot.agent.id]) await setAreaMember(admin, area.id, id, true)
  const agent: Actor = { ...(await loadActor(bot.agent.id)), tokenId: bot.id, scope: 'write' }
  const acme = await saveClient(admin, { name: 'Acme', locale: 'ca', status: 'active' })
  const web = await createProject(admin, { areaId: area.id, name: 'Acme web', clientId: acme.id })
  await setProjectPortal(admin, web.id, { version: (await getProject(admin, web.id)).version, enabled: true })
  const { token } = await inviteClientUser(admin, acme.id, { allProjects: true })
  const { userId } = await acceptInvitation({ token, name: 'Carla', email: 'carla@acme.test', password: 'a-long-password-1' })
  return { admin, ana, agent, area, acme, web, carla: await loadActor(userId!) }
}
type World = Awaited<ReturnType<typeof setup>>
type Person = World['admin']

const versionOf = async (actor: Person, projectId: string) => (await getProject(actor, projectId)).version
const say = async (w: World, clientObjective: string, by = w.admin) => setProjectPortal(by, w.web.id, { version: await versionOf(by, w.web.id), clientObjective })
const name = async (w: World, contactId: string | null, by = w.admin) => setProjectPortal(by, w.web.id, { version: await versionOf(by, w.web.id), contactId })
const drafts = async (w: World, by = w.admin) => (await getProjectPortal(by, w.web.id)).drafts
const draft = async (w: World, kind: string) => (await drafts(w)).find(d => d.kind === kind)!
const publishAll = async (w: World) => publishPortal(w.admin, w.web.id, (await drafts(w)).map(({ kind, id, revision }) => ({ kind, id, revision })))
const history = async (w: World) => (await listPortalPublications(w.admin, w.web.id)).items
const textFile = (name: string) => ({ data: Buffer.from('hello'), name })
const oauth = (a: Person): Actor => ({ ...a, tokenId: 'token', scope: 'write', oauth: { grantId: 'grant', clientName: 'Assistant' } })

const propose = (w: World, operations: ProposalInput['operations']) => createProposal(w.agent, { title: 'Publica', reason: 'És llest', operations })
const approve = (w: World, p: { id: string, version: number }) => approveProposal(w.admin, p.id, { version: p.version }, serviceExecutor)
const outcome = (p: Awaited<ReturnType<typeof approve>>) => [p.status, ...p.operations.map(o => (o.result as { code?: string, status: string }).code ?? o.result!.status)]

/** Holds a row lock on a connection of its own while `work` starts, and says whether `work` had to wait for it. */
async function behindLock(lock: [sql: string, id: string], work: () => Promise<unknown>, whileHeld?: (db: PoolClient) => Promise<void>) {
  const client = await getDb().$client.connect()
  try {
    await client.query('begin')
    await client.query(lock[0], [lock[1]])
    let settled = false
    const done = work().finally(() => { settled = true })
    done.catch(() => {})
    await sleep(400)
    const waited = !settled
    await whileHeld?.(client)
    await client.query('commit')
    return { waited, done }
  }
  finally { client.release() }
}
const PROJECT_LOCK = 'select 1 from projects where id = $1 for update'

describe('a proposed publication publishes what was reviewed', () => {
  it('a file version edited after it was proposed is not published, and the approver is told why', async () => {
    const w = await setup()
    const logo = await createDeliverable(w.admin, w.web.id, { title: 'Logo' })
    const v = await addVersion(w.admin, logo.id, { note: 'El que vas revisar' })
    const p = await propose(w, [{ operation: 'publishVersion', params: { id: v.id } }])
    expect(p.operations[0]!.query).toEqual({ revision: 1 })

    await updateVersion(w.ana, v.id, { revision: v.revision, note: 'Una altra cosa' })

    expect(outcome(await approve(w, p))).toEqual(['failed', 'stale'])
    expect(await portalDeliverables(w.carla, w.web.id)).toEqual([])
  })

  it('the same for a news item, «Com va» and a milestone', async () => {
    const w = await setup()
    const news = await createUpdate(w.admin, w.web.id, { title: 'Setmana 1', body: 'El que vas revisar' })
    const first = await propose(w, [{ operation: 'publishUpdate', params: { id: news.id }, body: {} }])
    await editUpdate(w.ana, news.id, { version: news.version, body: 'Una altra cosa' })
    expect(outcome(await approve(w, first))).toEqual(['failed', 'stale'])

    await say(w, 'El que vas revisar')
    const second = await propose(w, [{ operation: 'publishProjectInfo', params: { id: w.web.id }, body: {} }])
    await say(w, 'Una altra cosa', w.ana)
    expect(outcome(await approve(w, second))).toEqual(['failed', 'stale'])

    const m = await saveMilestone(w.admin, w.web.id, { title: 'Llançament', status: 'open', position: 0 })
    const third = await propose(w, [{ operation: 'setMilestoneSharing', params: { id: w.web.id, mid: m.id }, body: { shared: true } }])
    await sleep(5)
    await saveMilestone(w.agent, w.web.id, { title: 'Una altra cosa', status: 'open', position: 0 }, m.id)
    expect(outcome(await approve(w, third))).toEqual(['failed', 'stale'])
    expect((await portalProject(w.carla, w.web.id)).milestones).toEqual([])
  })

  it('a proposal that edits and then publishes still works; one bound to a revision not written yet is refused', async () => {
    const w = await setup()
    const logo = await createDeliverable(w.admin, w.web.id, { title: 'Logo' })
    const v = await addVersion(w.admin, logo.id, { note: 'v1' })
    const news = await createUpdate(w.admin, w.web.id, { title: 'Setmana 1', body: 'text' })

    const p = await propose(w, [
      { operation: 'updateVersion', params: { id: v.id }, body: { revision: v.revision, note: 'Retocada' } },
      { operation: 'publishVersion', params: { id: v.id } },
      { operation: 'editUpdate', params: { id: news.id }, body: { version: news.version, body: 'Retocat' } },
      { operation: 'publishUpdate', params: { id: news.id }, body: {} },
    ])
    expect(outcome(await approve(w, p))).toEqual(['approved', 'done', 'done', 'done', 'done'])

    const next = await addVersion(w.admin, logo.id, { note: 'v2' })
    await expectFail(propose(w, [{ operation: 'publishVersion', params: { id: next.id }, query: { revision: 2 } }]), 409, 'stale')
    const ask = await createClientAsk(w.admin, w.web.id, { kind: 'text', title: 'Lema' })
    await expectFail(propose(w, [{ operation: 'publishPortal', params: { id: w.web.id }, body: { items: [{ kind: 'ask', id: ask.id, revision: ask.version + 1 }] } }]), 409, 'stale')
  })

  it('a person publishing directly needs no revision; a proposal that never recorded one only publishes an untouched draft', async () => {
    const w = await setup()
    const logo = await createDeliverable(w.admin, w.web.id, { title: 'Logo' })
    const v1 = await addVersion(w.admin, logo.id, { note: 'v1' })
    await updateVersion(w.admin, v1.id, { revision: v1.revision, note: 'v1 bis' })
    await publishVersion(w.admin, v1.id)

    const v2 = await addVersion(w.admin, logo.id, { note: 'v2' })
    const p = await propose(w, [{ operation: 'publishVersion', params: { id: v2.id } }])
    // As proposals made before revisions were recorded are stored.
    await getDb().update(proposals).set({ operations: [{ operation: 'publishVersion', params: { id: v2.id } }] }).where(eq(proposals.id, p.id))
    await updateVersion(w.ana, v2.id, { revision: v2.revision, note: 'Una altra cosa' })
    expect(outcome(await approve(w, p))).toEqual(['failed', 'stale'])
  })

  it('publishing moves the revision, so a date change checked against the draft does not apply to the published version', async () => {
    const w = await setup()
    const logo = await createDeliverable(w.admin, w.web.id, { title: 'Logo' })
    const v = await addVersion(w.admin, logo.id, { note: 'v1' })
    const assistant = oauth(w.admin)
    expect(await needsApprovalFor(routes.updateVersion, assistant, { id: v.id }, { revision: v.revision })).toBe(false)

    const published = await publishVersion(w.admin, v.id)

    await expectFail(updateVersion(assistant, v.id, { revision: v.revision, dueDate: '2027-01-15' }), 403, 'approval_required')
    await expectFail(updateVersion(w.admin, v.id, { revision: v.revision, dueDate: '2027-01-15' }), 409, 'stale')
    expect(published.revision).toBe(v.revision + 1)
    expect((await portalDeliverables(w.carla, w.web.id))[0]!.versions[0]!.dueDate).toBeNull()
  })
})

describe('what the client sees of a file changes only with the publish permission', () => {
  async function shown() {
    const w = await setup()
    const logo = await createDeliverable(w.admin, w.web.id, { title: 'Logo' })
    await publishVersion(w.admin, (await addVersion(w.admin, logo.id, { note: 'v1' })).id)
    return { ...w, logo }
  }
  const titles = async (w: World) => (await portalDeliverables(w.carla, w.web.id)).map(d => d.title)

  it('renaming, archiving or bringing back a published file is refused to whoever cannot publish, and proposed by agents', async () => {
    const w = await shown()
    await expectFail(updateDeliverable(w.ana, w.logo.id, { title: 'Un altre' }), 403, 'forbidden')
    await expectFail(updateDeliverable(w.ana, w.logo.id, { archived: true }), 403, 'forbidden')
    await expectFail(updateDeliverable(oauth(w.admin), w.logo.id, { title: 'Un altre' }), 403, 'approval_required')
    for (const body of [{ title: 'x' }, { archived: true }, { archived: false }]) {
      expect(await needsApprovalFor(routes.updateDeliverable, w.agent, { id: w.logo.id }, body)).toBe(true)
    }
    await updateDeliverable(w.ana, w.logo.id, { description: 'Nota interna', title: 'Logo' })
    expect(await titles(w)).toEqual(['Logo'])

    await updateDeliverable(w.admin, w.logo.id, { archived: true })
    await expectFail(updateDeliverable(w.ana, w.logo.id, { archived: false }), 403, 'forbidden')
    await updateDeliverable(w.admin, w.logo.id, { archived: false, title: 'Logotip' })
    expect(await titles(w)).toEqual(['Logotip'])
  })

  it('anyone renames a file the client has not seen, and a review made before the rename no longer publishes', async () => {
    const w = await setup()
    const logo = await createDeliverable(w.admin, w.web.id, { title: 'Logo' })
    const v = await addVersion(w.admin, logo.id, { note: 'v1' })
    const reviewed = { kind: 'version' as const, id: v.id, revision: v.revision }

    await updateDeliverable(w.ana, logo.id, { title: 'Un altre nom' })

    await expectFail(publishPortal(w.admin, w.web.id, [reviewed]), 409, 'publication_stale')
  })

  it('a rename takes its turn behind a publication', async () => {
    const w = await setup()
    const logo = await createDeliverable(w.admin, w.web.id, { title: 'Logo' })
    const { waited, done } = await behindLock([PROJECT_LOCK, w.web.id], () => updateDeliverable(w.ana, logo.id, { title: 'Un altre' }))
    await done
    expect(waited).toBe(true)
  })
})

describe('taking «Com va» or the contact back', () => {
  const sentence = async (w: World) => (await portalProject(w.carla, w.web.id)).objective
  const back = (w: World, kind: 'info' | 'contact', publicationId?: string) => withdrawPortalItem(w.admin, w.web.id, { kind, id: w.web.id, publicationId })
  const states = async (w: World, kind: string) => (await history(w)).filter(e => e.kind === kind).map(e => e.state)

  it('goes back one publication at a time, never to a withdrawn value, and ends with nothing', async () => {
    const w = await setup()
    for (const text of ['A', 'B', 'A']) {
      await say(w, text)
      await publishAll(w)
    }
    const seen = []
    for (const _ of [1, 2, 3]) {
      await back(w, 'info')
      seen.push(await sentence(w))
    }
    expect(seen).toEqual(['B', 'A', null])
    expect(await states(w, 'info')).toEqual(['withdrawn', 'withdrawn', 'withdrawn'])
    await expectFail(back(w, 'info'), 409, 'not_published')

    await say(w, 'C')
    await publishAll(w)
    expect(await states(w, 'info')).toEqual(['published', 'withdrawn', 'withdrawn', 'withdrawn'])
  })

  it('each of the two has its own steps', async () => {
    const w = await setup()
    await say(w, 'A')
    await name(w, w.ana.userId)
    await publishAll(w)
    await name(w, w.admin.userId)
    await publishAll(w)
    await name(w, w.ana.userId)
    await publishAll(w)
    const contact = async () => (await portalProject(w.carla, w.web.id)).contact?.name ?? null

    await back(w, 'contact')
    expect([await contact(), await sentence(w)]).toEqual(['Admin', 'A'])
    await back(w, 'contact')
    await back(w, 'contact')
    expect([await contact(), await sentence(w)]).toEqual([null, 'A'])
    await expectFail(back(w, 'contact'), 409, 'not_published')
    expect(await states(w, 'info')).toEqual(['published'])
  })

  it('from a history that is no longer current takes nothing back', async () => {
    const w = await setup()
    await say(w, 'A')
    await publishAll(w)
    const [old] = await history(w)
    await say(w, 'B')
    await publishAll(w)

    await expectFail(back(w, 'info', old!.publicationId), 409, 'stale')

    expect(await sentence(w)).toBe('B')
    await back(w, 'info', (await history(w))[0]!.publicationId)
    expect(await sentence(w)).toBe('A')
  })
})

describe('discarding a draft', () => {
  it('takes the draft that was looked at: one changed since is kept, whatever its kind', async () => {
    const w = await setup()
    const logo = await createDeliverable(w.admin, w.web.id, { title: 'Logo' })
    const v = await addVersion(w.admin, logo.id, { note: 'v1' })
    const news = await createUpdate(w.admin, w.web.id, { title: 'Setmana 1', body: 'text' })
    const ask = await createClientAsk(w.admin, w.web.id, { kind: 'text', title: 'Lema' })
    const link = await createProjectLink(w.admin, w.web.id, { title: 'Proves', url: 'https://acme.test' })
    const m = await saveMilestone(w.admin, w.web.id, { title: 'Fita', status: 'open', position: 0 })
    await setMilestoneShareDraft(w.admin, w.web.id, m.id, true)
    await say(w, 'Frase')
    await name(w, w.admin.userId)
    const looked = await drafts(w)
    expect(looked.map(d => d.kind).sort()).toEqual(['ask', 'contact', 'info', 'link', 'milestone', 'update', 'version'])

    await updateVersion(w.ana, v.id, { revision: v.revision, note: 'v1 bis' })
    await editUpdate(w.ana, news.id, { version: news.version, body: 'més text' })
    await updateClientAsk(w.ana, ask.id, { version: ask.version, title: 'El lema' })
    await updateProjectLink(w.ana, link.id, { version: link.version, title: 'Web de proves' })
    await sleep(5)
    await saveMilestone(w.ana, w.web.id, { title: 'Fita final', status: 'open', position: 0 }, m.id)
    await say(w, 'Una altra frase', w.ana)

    for (const d of looked) await expectFail(discardPortalDraft(w.admin, w.web.id, d), 409, 'stale')
    expect(await drafts(w)).toHaveLength(7)
    for (const kind of looked.map(d => d.kind)) await discardPortalDraft(w.admin, w.web.id, await draft(w, kind))
    expect(await drafts(w)).toEqual([])
  })

  it('that meets an edit of the same file version waits for it and leaves no file without owner', async () => {
    const w = await setup()
    const logo = await createDeliverable(w.admin, w.web.id, { title: 'Logo' })
    const v = await addVersion(w.admin, logo.id, { note: 'v1' })
    const d = await draft(w, 'version')

    const { done } = await behindLock(
      ['update deliverable_versions set revision = revision + 1 where id = $1', v.id],
      () => discardPortalDraft(w.admin, w.web.id, d),
      async (editor) => {
        await editor.query(`insert into files (storage_key, original_name, mime_type, size_bytes, sha256, owner_type, owner_id, created_by)
          values ($1, 'nou.txt', 'text/plain', 5, $2, 'deliverable_version', $3, $4)`, ['a'.repeat(32), 'b'.repeat(64), v.id, w.ana.userId])
      },
    )

    await expectFail(done, 409, 'stale')
    expect(await getDb().select({ id: deliverableVersions.id }).from(deliverableVersions)).toHaveLength(1)
    expect(await getDb().select({ owner: files.ownerId }).from(files)).toEqual([{ owner: v.id }])
  })
})

describe('an old file that cannot be removed', () => {
  async function jam(versionId: string) {
    const [f] = await getDb().select().from(files).where(eq(files.ownerId, versionId))
    stuck.add(filePath(f!.storageKey))
  }
  const stored = async (versionId: string) => {
    const [f] = await getDb().select().from(files).where(eq(files.ownerId, versionId))
    return existsSync(filePath(f!.storageKey))
  }

  it('costs neither the new one of an edit or a moved draft, nor a discard', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const w = await setup()
    const logo = await createDeliverable(w.admin, w.web.id, { title: 'Logo' })
    const edited = await addVersion(w.admin, logo.id, { file: textFile('v1.txt') })
    await jam(edited.id)
    const { storeFile } = await import('../server/services/files')
    const next = await updateVersion(w.admin, edited.id, { revision: edited.revision, stored: await storeFile(Buffer.from('two'), 'v1-bis.txt') })
    expect(await stored(next.id)).toBe(true)

    const newer = await addVersion(w.admin, logo.id, { file: textFile('v2.txt') })
    await publishVersion(w.admin, newer.id)
    await jam(edited.id)
    const moved = await copyVersion(w.admin, edited.id)
    expect(await stored(moved.id)).toBe(true)

    await jam(moved.id)
    await discardPortalDraft(w.admin, w.web.id, await draft(w, 'version'))
    expect(await drafts(w)).toEqual([])
    expect(log).toHaveBeenCalledTimes(3)
    log.mockRestore()
  })
})

describe('asking for approval says nothing about what the agent cannot see', () => {
  async function hidden() {
    const w = await setup()
    const boss = await makeUser('admin', 'Boss')
    const area = await createArea(boss, { name: 'Closed', visibility: 'members' })
    const secret = await createProject(boss, { areaId: area.id, name: 'Secret', clientId: w.acme.id })
    await setProjectPortal(boss, secret.id, { version: await versionOf(boss, secret.id), enabled: true })
    const logo = await createDeliverable(boss, secret.id, { title: 'Logo' })
    const version = await publishVersion(boss, (await addVersion(boss, logo.id, { note: 'v1' })).id)
    const ask = await createClientAsk(boss, secret.id, { kind: 'text', title: 'Lema' })
    await publishPortal(boss, secret.id, [{ kind: 'ask', id: ask.id, revision: ask.version }])
    const m = await saveMilestone(boss, secret.id, { title: 'Fita', status: 'open', position: 0 })
    await setMilestoneShareDraft(boss, secret.id, m.id, true)
    await publishPortal(boss, secret.id, (await getProjectPortal(boss, secret.id)).drafts.map(({ kind, id, revision }) => ({ kind, id, revision })))
    return { ...w, secret, logo, version, ask, m }
  }

  it('a published record of a hidden project answers like one that does not exist', async () => {
    const w = await hidden()
    const checks: [Contract, Record<string, string>, unknown][] = [
      [routes.updateDeliverable, { id: w.logo.id }, { title: 'x' }],
      [routes.updateVersion, { id: w.version.id }, { revision: 1 }],
      [routes.updateClientAsk, { id: w.ask.id }, { version: 1 }],
      [routes.updateProject, { id: w.secret.id }, { name: 'x', version: 1 }],
      [routes.updateMilestone, { id: w.secret.id, mid: w.m.id }, { title: 'x' }],
    ]
    for (const [route, params, body] of checks) expect(await needsApprovalFor(route, w.agent, params, body), route.path).toBe(false)
  })

  it('a response still being prepared cannot be named in a proposal', async () => {
    const w = await setup()
    const ask = await createClientAsk(w.admin, w.web.id, { kind: 'text', title: 'Lema' })
    await publishPortal(w.admin, w.web.id, [{ kind: 'ask', id: ask.id, revision: ask.version }])
    const { id } = await portalOpenAnswer(w.carla, ask.id, { body: 'Encara hi penso' })
    const review = (answerId: string) => propose(w, [{ operation: 'reviewAskAnswer', params: { id: answerId } }])
    const refusal = (p: Promise<unknown>) => p.then(() => 'accepted', (e: { statusCode: number, data: unknown }) => ({ status: e.statusCode, data: e.data }))

    expect(await refusal(review(id))).toEqual(await refusal(review(crypto.randomUUID())))

    await portalSubmitAnswer(w.carla, id)
    expect((await portalAsks(w.carla, w.web.id))[0]!.state).toBe('sent')
    await expect(review(id)).resolves.toMatchObject({ status: 'pending' })
  })
})

describe('replacing a fixed link', () => {
  async function replacing() {
    const w = await setup()
    const link = await createProjectLink(w.admin, w.web.id, { title: 'Proves', url: 'https://acme.test' })
    await publishAll(w)
    const published = (await history(w))[0]!.link!
    const next = await updateProjectLink(w.admin, link.id, { version: published.version, url: 'https://acme.test/2' })
    return { ...w, link, next }
  }

  it('whose target was taken back meanwhile is no longer the one reviewed', async () => {
    const w = await replacing()
    const reviewed = await draft(w, 'link')

    await withdrawProjectLink(w.admin, w.link.id)

    await expectFail(publishPortal(w.admin, w.web.id, [reviewed]), 409, 'publication_stale')
    expect(await draft(w, 'link')).toMatchObject({ id: w.next.id, replacesId: null })
  })

  it('takes its turn behind a publication before it touches either link', async () => {
    const w = await replacing()
    const version = (await history(w))[0]!.link!.version
    const { waited, done } = await behindLock([PROJECT_LOCK, w.web.id], () => updateProjectLink(w.admin, w.link.id, { version, title: 'Web' }), async (publication) => {
      await publication.query('select 1 from project_links where project_id = $1 for update nowait', [w.web.id])
    })
    await done
    expect(waited).toBe(true)
  })

  it('from the published one does not write over a later change of the replacement', async () => {
    const w = await replacing()
    const read = (await history(w))[0]!.link!.version
    await updateProjectLink(w.ana, w.next.id, { version: w.next.version, url: 'https://acme.test/3' })

    await expectFail(updateProjectLink(w.admin, w.link.id, { version: read, url: 'https://acme.test/4' }), 409, 'stale')
  })
})

describe('the review says who changed each thing', () => {
  it('naming the contact does not make a colleague\'s sentence yours', async () => {
    const w = await setup()
    await say(w, 'La frase de l\'Ana', w.ana)
    await name(w, w.admin.userId)
    await name(w, null)

    expect(await drafts(w)).toMatchObject([{ kind: 'info', authorName: 'Ana', mine: false }])
    expect(preselectedDrafts(await drafts(w))).toEqual([])
  })
})

describe('text cut for the history', () => {
  it('never splits a character, so a news item with one at the cut can be published', async () => {
    expect(cutText('ab😀cd', 3)).toBe('ab')
    expect(cutText('abc', 10)).toBe('abc')
    const w = await setup()
    await createUpdate(w.admin, w.web.id, { title: 'Setmana 1', body: `${'a'.repeat(279)}😀 i més` })

    await publishAll(w)

    expect((await history(w))[0]!.text).toBe('a'.repeat(279))
  })
})

describe('a long history', () => {
  it('keeps every live thing reachable a page at a time, without splitting a publication', async () => {
    const w = await setup()
    await createProjectLink(w.admin, w.web.id, { title: 'Proves', url: 'https://acme.test' })
    const m = await saveMilestone(w.admin, w.web.id, { title: 'Fita', status: 'open', position: 0 })
    await setMilestoneShareDraft(w.admin, w.web.id, m.id, true)
    await publishAll(w)
    await setMilestoneShareDraft(w.admin, w.web.id, m.id, false)
    await publishAll(w)
    await setMilestoneShareDraft(w.admin, w.web.id, m.id, true)
    await publishAll(w)
    for (const n of [1, 2]) await createUpdate(w.admin, w.web.id, { title: `Novetat ${n}`, body: 'text' })
    await publishAll(w)

    const pages = []
    let cursor: string | undefined
    do {
      const page = await listPortalPublications(w.admin, w.web.id, { cursor, limit: 2 })
      pages.push(page.items.map(e => `${e.kind}:${e.state}`))
      cursor = page.nextCursor ?? undefined
    } while (cursor)

    expect(pages).toEqual([
      ['update:published', 'update:published', 'milestone:published'],
      ['milestone:replaced', 'link:published', 'milestone:replaced'],
    ])
    await expectFail(listPortalPublications(w.admin, w.web.id, { cursor: crypto.randomUUID() }), 400, 'invalid_cursor')
  })
})

describe('who can be chosen as contact', () => {
  it('is whoever the single check accepts, read at once', async () => {
    const w = await setup()
    const outsider = await makeUser('member', 'Out')
    const banned = await makeUser('member', 'Gone')
    const participant = await makeUser('member', 'Part')
    await setAreaMember(w.admin, w.area.id, banned.userId, true)
    await getDb().$client.query('update "user" set banned = true where id = $1', [banned.userId])
    await getDb().$client.query('insert into project_members (project_id, user_id) values ($1, $2)', [w.web.id, participant.userId])
    const everyone = [w.admin, w.ana, w.agent, w.carla, outsider, banned, participant]
    const accepted = []
    for (const p of everyone) if (await findContact(getDb(), w.web.id, p.userId)) accepted.push(p.userId)

    const queries = vi.spyOn(getDb().$client, 'query')
    const chosen = await contactChoices(getDb(), w.web.id)

    expect(queries).toHaveBeenCalledTimes(1)
    queries.mockRestore()
    expect(chosen.map(c => c.id).sort()).toEqual(accepted.sort())
    expect(chosen.map(c => c.name)).toEqual(['Admin', 'Ana', 'Part'])
  })
})

describe('discarding a draft of the project itself', () => {
  it('G4 discarding «Com va» or the contact moves the project on: an editor opened before gets 409 stale', async () => {
    const w = await setup()
    const row = async () => (await getDb().select({ version: projects.version, updatedAt: projects.updatedAt }).from(projects).where(eq(projects.id, w.web.id)))[0]!
    for (const [kind, draft] of [['info', { clientObjective: 'Anem bé' }], ['contact', { contactId: w.ana.userId }]] as const) {
      await setProjectPortal(w.ana, w.web.id, { version: (await row()).version, ...draft })
      const open = await row()
      const { revision } = (await getProjectPortal(w.admin, w.web.id)).drafts.find(d => d.kind === kind)!

      await discardPortalDraft(w.admin, w.web.id, { kind, id: w.web.id, revision })

      const now = await row()
      expect(now.version, kind).toBe(open.version + 1)
      expect(+now.updatedAt, kind).toBeGreaterThanOrEqual(+open.updatedAt)
      await expectFail(setProjectPortal(w.ana, w.web.id, { version: open.version, ...draft }), 409, 'stale')
    }
    // Withdrawing still moves it once.
    await setProjectPortal(w.ana, w.web.id, { version: (await row()).version, clientObjective: 'Publicat' })
    const [info] = (await getProjectPortal(w.admin, w.web.id)).drafts
    await publishPortal(w.admin, w.web.id, [{ kind: 'info', id: w.web.id, revision: info!.revision }])
    const before = await row()
    await withdrawPortalItem(w.admin, w.web.id, { kind: 'info', id: w.web.id })
    expect((await row()).version).toBe(before.version + 1)
  })
})

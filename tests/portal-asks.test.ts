// v0.48.0 client-portal OR-3: what the team asks the client for, what comes back, and reminders.
import { readdir } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { needsApprovalFor } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, automationEvents, clientAskAnswers, clientDocuments, emailOutbox, files, notifications } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
import { createArea, setAreaMember } from '../server/services/areas'
import { inviteClientUser, revokeClientAccess } from '../server/services/client-access'
import { archiveClientDocument, linkDocumentTask, listClientDocuments, reviewClientDocument } from '../server/services/client-documents'
import { CLIENT_UPLOADS_PER_HOUR, getClientQuota } from '../server/services/client-quota'
import { saveClient } from '../server/services/clients'
import { addVersion, createDeliverable, internalFile, listDeliverables, publishVersion } from '../server/services/deliverables'
import { acceptInvitation } from '../server/services/invitations'
import { getClientOverview } from '../server/services/pipeline/client-overview'
import { portalDecide, portalDocumentFile, portalDocuments, portalNotifications, portalWithdrawDocument } from '../server/services/portal'
import {
  ANSWER_FILES_MAX, createClientAsk, listClientAsks, portalAddAskFile, portalAsks, portalBeginAskUpload, portalOpenAnswer, portalSubmitAnswer,
  portalWithdrawAnswer, reviewAskAnswer, runUnsentAnswerCleanup, storeAskFile, updateClientAsk, withdrawClientAsk,
} from '../server/services/portal/asks'
import { createProposal } from '../server/services/proposals'
import { getProjectPortal } from '../server/services/portal/overview'
import { discardPortalDraft, listPortalPublications, publishPortal } from '../server/services/portal/publications'
import { remindClient } from '../server/services/portal/reminders'
import { createProject, getProject, updateProject } from '../server/services/projects'
import { setProjectPortal } from '../server/services/publishing'
import { createTask } from '../server/services/tasks'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)
const SMTP = { SMTP_HOST: 'smtp.test', SMTP_PORT: '2525', SMTP_FROM: 'Whitespring <no-reply@example.test>' }
afterEach(() => { for (const k of Object.keys(SMTP)) delete process.env[k] })

const PDF = Buffer.from('%PDF-1.4\n% client\n')
const PNG = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 2])
type Who = Awaited<ReturnType<typeof loadActor>>

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana') // owner, no publish permission
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  await setAreaMember(admin, area.id, ana.userId, true)
  const acme = await saveClient(admin, { name: 'Acme', locale: 'ca', status: 'active' })
  const globex = await saveClient(admin, { name: 'Globex', locale: 'ca', status: 'active' })
  const web = await createProject(admin, { areaId: area.id, name: 'Acme web', clientId: acme.id, ownerId: ana.userId })
  await setProjectPortal(admin, web.id, { version: (await getProject(admin, web.id)).version, enabled: true })
  Object.assign(process.env, SMTP)
  const client = async (email: string, clientId = acme.id) => {
    const { token } = await inviteClientUser(admin, clientId, { allProjects: true })
    const { userId } = await acceptInvitation({ token, name: email.split('@')[0]!, email, password: 'a-long-password-1' })
    return loadActor(userId!)
  }
  return { admin, ana, acme, globex, area, web, client, carla: await client('carla@acme.test'), jordi: await client('jordi@acme.test'), gina: await client('gina@globex.test', globex.id) }
}
type World = Awaited<ReturnType<typeof setup>>

/** A published ask. */
async function asked(w: World, kind: 'files' | 'photos' | 'text' | 'answer' = 'photos', title = 'Fotos del taller') {
  const a = await createClientAsk(w.ana, w.web.id, { kind, title, detail: 'Amb llum de dia', dueDate: '2027-01-15' })
  await publishPortal(w.admin, w.web.id, [{ kind: 'ask', id: a.id, revision: a.version }])
  return a
}
const add = async (who: Who, answerId: string, name: string, data: Buffer = PNG) => {
  const upload = await portalBeginAskUpload(who, answerId, data.length)
  return portalAddAskFile(who, upload, await storeAskFile(who, Readable.from([data]), name))
}
/** Opens a response with these files, not sent. */
async function preparing(who: Who, askId: string, names = ['a.png']) {
  const { id } = await portalOpenAnswer(who, askId, {})
  const added = []
  for (const n of names) added.push(await add(who, id, n))
  return { id, files: added }
}
async function answered(who: Who, askId: string, names = ['a.png']) {
  const r = await preparing(who, askId, names)
  await portalSubmitAnswer(who, r.id)
  return r
}
const onDisk = async () => (await readdir(process.env.FILES_DIR!, { recursive: true }).catch(() => [])).filter(f => /[0-9a-f]{32}(\.part)?$/.test(String(f))).length
const teamAsk = async (w: World, id: string) => (await listClientAsks(w.ana, w.web.id)).find(a => a.id === id)!
const clientSide = async (who: Who, w: World, id: string) => (await portalAsks(who, w.web.id)).find(a => a.id === id)!
const notices = async (kind: string) => getDb().select().from(notifications).where(eq(notifications.kind, kind))
const reminderMails = async () => getDb().select().from(emailOutbox).where(eq(emailOutbox.kind, 'clientReminder'))
const events = async (type: string) => getDb().select().from(automationEvents).where(eq(automationEvents.type, type))

describe('OR-3 asks: preparing and publishing', () => {
  it('an ask is a draft the client does not see until published; publishing tells them its title; withdrawing takes it back', async () => {
    const w = await setup()
    const a = await createClientAsk(w.ana, w.web.id, { kind: 'photos', title: 'Fotos del taller', detail: 'Secret detail' })
    expect(a).toMatchObject({ state: 'draft', status: 'draft', authorName: 'Ana', answer: null })
    expect(await portalAsks(w.carla, w.web.id)).toEqual([])
    await expectFail(portalOpenAnswer(w.carla, a.id, {}), 404)
    const [draft] = (await getProjectPortal(w.admin, w.web.id)).drafts
    expect(draft).toMatchObject({ kind: 'ask', askKind: 'photos', title: 'Fotos del taller', text: 'Secret detail', needsReply: true, mine: false })

    await publishPortal(w.admin, w.web.id, [{ kind: 'ask', id: a.id, revision: draft!.revision }])

    const seen = await clientSide(w.carla, w, a.id)
    expect(Object.keys(seen).sort()).toEqual(['answer', 'canAnswer', 'detail', 'draft', 'dueDate', 'id', 'kind', 'publishedAt', 'state', 'title'])
    expect(seen).toMatchObject({ state: 'waiting', canAnswer: true, draft: null, answer: null })
    const mail = (await getDb().select().from(emailOutbox)).find(m => m.kind === 'clientPublished')!
    expect(mail.text).toContain('· Fotos del taller')
    expect(mail.text).not.toContain('Secret')
    expect((await listPortalPublications(w.admin, w.web.id)).items[0]).toMatchObject({ kind: 'ask', id: a.id, state: 'published' })

    await expectFail(withdrawClientAsk(w.ana, a.id), 403)
    await withdrawClientAsk(w.admin, a.id)
    expect(await portalAsks(w.carla, w.web.id)).toEqual([])
    expect((await teamAsk(w, a.id)).state).toBe('withdrawn')
    await expectFail(portalOpenAnswer(w.carla, a.id, {}), 409, 'ask_closed')
    await expectFail(withdrawClientAsk(w.admin, a.id), 409, 'not_published')
  })

  it('a draft changes in full and can be discarded; a published ask only changes its date, with publish permission', async () => {
    const w = await setup()
    const a = await createClientAsk(w.ana, w.web.id, { kind: 'text', title: 'Horari' })
    const b = await updateClientAsk(w.ana, a.id, { version: a.version, kind: 'answer', title: 'Horari d\'estiu' })
    expect(b).toMatchObject({ kind: 'answer', title: 'Horari d\'estiu', version: a.version + 1 })
    await expectFail(updateClientAsk(w.ana, a.id, { version: a.version, title: 'X' }), 409, 'stale')
    await discardPortalDraft(w.ana, w.web.id, { kind: 'ask', id: a.id, revision: b.version })
    expect(await listClientAsks(w.ana, w.web.id)).toEqual([])

    const p = await asked(w, 'text')
    const now = await teamAsk(w, p.id)
    await expectFail(updateClientAsk(w.admin, p.id, { version: now.version, title: 'Canviat' }), 409, 'not_draft')
    await expectFail(updateClientAsk(w.ana, p.id, { version: now.version, dueDate: '2027-02-01' }), 403)
    expect(await updateClientAsk(w.admin, p.id, { version: now.version, dueDate: null })).toMatchObject({ dueDate: null })
    await expectFail(discardPortalDraft(w.ana, w.web.id, { kind: 'ask', id: p.id, revision: now.version }), 404)
  })

  it('B30 an agent proposes publishing things: withdrawing, reminding and changing a published date need approval; preparing does not', async () => {
    const w = await setup()
    const draft = await createClientAsk(w.admin, w.web.id, { kind: 'text', title: 'Horari' })
    const published = await asked(w)
    const agent = { ...w.admin, kind: 'agent' as const }
    for (const route of [routes.withdrawClientAsk, routes.remindClientAsk, routes.remindDeliverableVersion])
      expect(await needsApprovalFor(route, agent, { id: published.id }, undefined)).toBe(true)
    expect(await needsApprovalFor(routes.updateClientAsk, agent, { id: published.id }, { version: 2 })).toBe(true)
    expect(await needsApprovalFor(routes.updateClientAsk, agent, { id: draft.id }, { version: 1 })).toBe(false)
    expect(await needsApprovalFor(routes.createClientAsk, agent, { id: w.web.id }, {})).toBe(false)
    // A proposal about an ask belongs to its project: whoever does not see it cannot make one.
    const outsider = { ...await makeUser('member', 'Bot'), kind: 'agent' as const }
    const propose = (operation: string, id: string) => createProposal(outsider, { title: 'Recorda-ho', reason: 'Cal', operations: [{ operation, params: { id } }] })
    await expectFail(propose('remindClientAsk', published.id), 400, 'operation_invalid')
    await expectFail(propose('withdrawClientAsk', published.id), 400, 'operation_invalid')
  })
})

describe('OR-3 asks: the client sends', () => {
  it('B14 the team sees nothing of a group before it is sent: no list, count, file, review, notice or event', async () => {
    const w = await setup()
    const a = await asked(w)
    const r = await preparing(w.carla, a.id, ['taller.png', 'secret.png'])
    const doc = r.files[0]!.id
    const [row] = await getDb().select().from(files).where(eq(files.ownerId, doc))

    expect(await listClientDocuments(w.admin, w.web.id)).toEqual([])
    expect(await listClientDocuments(w.admin, w.web.id, { archived: true })).toEqual([])
    expect((await teamAsk(w, a.id))).toMatchObject({ state: 'waiting', answer: null })
    expect((await getClientOverview(w.admin, w.acme.id)).projects[0]!.docsToReview).toBe(0)
    expect((await getClientQuota(w.admin, w.acme.id)).usedBytes).toBe(0)
    await expectFail(internalFile(w.admin, row!.id), 404)
    await expectFail(reviewClientDocument(w.admin, doc), 404)
    await expectFail(archiveClientDocument(w.admin, doc, true), 404)
    const task = await createTask(w.ana, w.web.id, { title: 'T' })
    await expectFail(linkDocumentTask(w.ana, doc, task.id), 404)
    await expectFail(reviewAskAnswer(w.admin, r.id), 404)
    expect(await notices('client_files')).toEqual([])
    expect(await notices('client_ask_answered')).toEqual([])
    expect(await events('client_document.uploaded')).toEqual([])
    expect(await events('client_ask.answered')).toEqual([])
    // Nor the rest of the client's account: it is only hers until sent.
    expect(await portalDocuments(w.jordi, w.web.id)).toEqual([])
    await expectFail(portalDocumentFile(w.jordi, doc), 404)
    expect(await clientSide(w.jordi, w, a.id)).toMatchObject({ draft: null, answer: null })
    expect((await portalDocumentFile(w.carla, doc)).name).toBe('taller.png')
    expect((await clientSide(w.carla, w, a.id)).draft!.files.map(f => f.name)).toEqual(['taller.png', 'secret.png'])
  })

  it('B14 what arrived is sent: the team sees the group, is told once, and the event carries no content', async () => {
    const w = await setup()
    const a = await asked(w)
    const r = await preparing(w.carla, a.id, ['taller.png'])
    await expectFail(add(w.carla, r.id, 'notes.txt', Buffer.from('hola')), 400, 'file_type_not_allowed')

    const first = await portalSubmitAnswer(w.carla, r.id, 'k1')
    expect(await portalSubmitAnswer(w.carla, r.id, 'k1')).toEqual({ ...first, sentAt: first.sentAt.toISOString() })
    await expectFail(portalSubmitAnswer(w.carla, r.id), 409, 'ask_closed')
    await expectFail(add(w.carla, r.id, 'more.png'), 409, 'ask_closed')

    const t = await teamAsk(w, a.id)
    expect(t).toMatchObject({ state: 'answered', answer: { sentByName: 'carla', files: [{ name: 'taller.png', type: 'image/png' }] } })
    expect((await internalFile(w.ana, t.answer!.files[0]!.fileId)).name).toBe('taller.png')
    expect((await listClientDocuments(w.ana, w.web.id)).map(d => d.name)).toEqual(['taller.png'])
    expect((await getClientQuota(w.admin, w.acme.id)).usedBytes).toBe(PNG.length)
    expect((await notices('client_ask_answered')).map(n => [n.userId, n.title, n.path]).sort())
      .toEqual([[w.ana.userId, 'Fotos del taller', `/projects/${w.web.id}?tab=portal`], [w.admin.userId, 'Fotos del taller', `/projects/${w.web.id}?tab=portal`]].sort())
    expect(await notices('client_files')).toEqual([])
    const [event, ...more] = await events('client_ask.answered')
    expect(more).toEqual([])
    expect(event!.data).toEqual({ askId: a.id, answerId: r.id, kind: 'photos', title: 'Fotos del taller' })
    expect(await clientSide(w.jordi, w, a.id)).toMatchObject({ state: 'sent', canAnswer: false, answer: { sentByName: 'carla', mine: false, canWithdraw: false, files: [{ name: 'taller.png' }] } })
    expect((await portalDocuments(w.jordi, w.web.id)).map(d => d.name)).toEqual(['taller.png'])
  })

  it('B14 a text is kept while written and cannot be sent empty; text asks take no files', async () => {
    const w = await setup()
    const a = await asked(w, 'text', 'Horari')
    const { id } = await portalOpenAnswer(w.carla, a.id, {})
    await expectFail(portalSubmitAnswer(w.carla, id), 409, 'answer_empty')
    await portalOpenAnswer(w.carla, a.id, { body: '   ' })
    await expectFail(portalSubmitAnswer(w.carla, id), 409, 'answer_empty')
    expect((await portalOpenAnswer(w.carla, a.id, { body: 'De 9 a 2' })).id).toBe(id)
    await expectFail(portalBeginAskUpload(w.carla, id, 10), 400, 'file_type_not_allowed')
    expect((await teamAsk(w, a.id)).answer).toBeNull()
    await portalSubmitAnswer(w.carla, id)
    expect((await teamAsk(w, a.id)).answer).toMatchObject({ body: 'De 9 a 2', files: [] })
    expect(JSON.stringify(await events('client_ask.answered'))).not.toContain('De 9 a 2')

    const files = await asked(w, 'files', 'Logotips')
    const empty = await portalOpenAnswer(w.carla, files.id, {})
    await expectFail(portalSubmitAnswer(w.carla, empty.id), 409, 'answer_empty')
  })

  it('G2 a text sent from a screen that was overtaken is refused; the one saved now is sent', async () => {
    const w = await setup()
    const a = await asked(w, 'text', 'Horari')
    const first = await portalOpenAnswer(w.carla, a.id, { body: 'First' })
    const second = await portalOpenAnswer(w.carla, a.id, { body: 'Second' }) // another tab

    await expectFail(portalSubmitAnswer(w.carla, first.id, undefined, { revision: first.revision }), 409, 'answer_changed')
    // H9: an empty revision is one too, not the lack of it.
    await expectFail(portalSubmitAnswer(w.carla, first.id, undefined, { revision: '' }), 409, 'answer_changed')
    expect((await teamAsk(w, a.id)).answer).toBeNull()
    await portalSubmitAnswer(w.carla, second.id, undefined, { revision: second.revision })

    expect((await teamAsk(w, a.id)).answer!.body).toBe('Second')
  })

  it('G9 repeating the creation of an ask since discarded answers 404, and creates nothing', async () => {
    const w = await setup()
    const input = { kind: 'text' as const, title: 'Horari' }
    const a = await createClientAsk(w.ana, w.web.id, input, 'k-ask')
    await discardPortalDraft(w.ana, w.web.id, { kind: 'ask', id: a.id, revision: a.version })

    await expectFail(createClientAsk(w.ana, w.web.id, input, 'k-ask'), 404, 'not_found')

    expect(await listClientAsks(w.ana, w.web.id)).toEqual([])
  })

  it('B14 a group never sent is deleted a day after its last change, rows and bytes; younger and sent ones stay', async () => {
    const w = await setup()
    const a = await asked(w)
    const b = await asked(w, 'files', 'Logotips')
    const sent = await answered(w.carla, b.id, ['logo.png'])
    const old = await preparing(w.carla, a.id, ['vella.png'])
    const young = await preparing(w.jordi, a.id, ['nova.png'])
    const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000)
    await getDb().update(clientAskAnswers).set({ updatedAt: hoursAgo(25) }).where(eq(clientAskAnswers.id, old.id))
    await getDb().update(clientAskAnswers).set({ updatedAt: hoursAgo(25) }).where(eq(clientAskAnswers.id, sent.id))
    await getDb().update(clientAskAnswers).set({ updatedAt: hoursAgo(23) }).where(eq(clientAskAnswers.id, young.id))
    const before = await onDisk()

    await runUnsentAnswerCleanup()

    expect((await getDb().select().from(clientAskAnswers)).map(x => x.id).sort()).toEqual([sent.id, young.id].sort())
    expect((await getDb().select().from(clientDocuments)).length).toBe(2)
    expect((await getDb().select().from(files)).length).toBe(2)
    expect(await onDisk()).toBe(before - 1)
  })

  it('B15 photos takes only pictures, by what the bytes are; refused files leave nothing', async () => {
    const w = await setup()
    const a = await asked(w)
    const { id } = await portalOpenAnswer(w.carla, a.id, {})
    const before = await onDisk()
    await expectFail(add(w.carla, id, 'foto.jpg', PDF), 400, 'file_type_not_allowed')
    await expectFail(add(w.carla, id, 'foto.png', Buffer.from('not a picture')), 400, 'file_type_not_allowed')
    await expectFail(add(w.carla, id, 'video.png', Buffer.from([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70])), 400, 'file_type_not_allowed')
    expect(await onDisk()).toBe(before)
    expect(await getDb().select().from(clientDocuments)).toEqual([])
    expect(await add(w.carla, id, 'foto.txt', PNG)).toMatchObject({ type: 'image/png' })

    const docs = await asked(w, 'files', 'Documents')
    const other = await portalOpenAnswer(w.carla, docs.id, {})
    expect(await add(w.carla, other.id, 'brief.pdf', PDF)).toMatchObject({ type: 'application/pdf' })
    const zip = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), Buffer.alloc(26), Buffer.from('x')])
    await expectFail(add(w.carla, other.id, 'pack.zip', zip), 400, 'file_type_not_allowed')
  })

  it('B15 group size, account quota and the hourly rate apply, also when files are taken back before sending', async () => {
    const w = await setup()
    const a = await asked(w)
    const r = await preparing(w.carla, a.id, Array.from({ length: ANSWER_FILES_MAX }, (_, i) => `${i}.png`))
    await expectFail(portalBeginAskUpload(w.carla, r.id, 10), 409, 'group_full')
    await portalWithdrawDocument(w.carla, r.files[0]!.id)
    await portalBeginAskUpload(w.carla, r.id, 10)
    const [upload] = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'client_document.upload')).limit(1)
    await getDb().insert(auditEvents).values(Array.from({ length: CLIENT_UPLOADS_PER_HOUR - ANSWER_FILES_MAX }, () => ({ ...upload!, id: undefined })))
    await expectFail(portalBeginAskUpload(w.carla, r.id, 10), 429, 'upload_rate_limited')

    const b = await asked(w, 'files', 'Logotips')
    const { id } = await portalOpenAnswer(w.jordi, b.id, {})
    await getDb().update((await import('../server/database/schema')).clientAccounts).set({ fileQuotaBytes: (ANSWER_FILES_MAX - 1) * PNG.length + 5 })
    const before = await onDisk()
    await expectFail(add(w.jordi, id, 'massa.png'), 413, 'quota_exceeded')
    expect(await onDisk()).toBe(before)
  })

  it('B16 a whole group or one file can be taken back while nobody has looked; with none left the ask is the client\'s again', async () => {
    const w = await setup()
    const a = await asked(w)
    const r = await answered(w.carla, a.id, ['1.png', '2.png'])
    await expectFail(portalWithdrawAnswer(w.jordi, r.id), 404)
    await expectFail(portalWithdrawDocument(w.jordi, r.files[0]!.id), 404)

    await portalWithdrawDocument(w.carla, r.files[0]!.id)
    expect((await teamAsk(w, a.id)).answer!.files.map(f => f.name)).toEqual(['2.png'])
    expect(await clientSide(w.carla, w, a.id)).toMatchObject({ state: 'sent', answer: { canWithdraw: true } })
    await portalWithdrawDocument(w.carla, r.files[1]!.id)
    expect(await clientSide(w.carla, w, a.id)).toMatchObject({ state: 'waiting', canAnswer: true, answer: null })
    expect(await teamAsk(w, a.id)).toMatchObject({ state: 'waiting', answer: null })

    const again = await answered(w.jordi, a.id, ['3.png'])
    await portalWithdrawAnswer(w.jordi, again.id)
    await portalWithdrawAnswer(w.jordi, again.id) // twice is once
    expect(await portalDocuments(w.carla, w.web.id)).toEqual([])
    expect((await clientSide(w.carla, w, a.id)).state).toBe('waiting')
  })

  it('B16 once the team has looked (the response or one file) it cannot be taken back', async () => {
    const w = await setup()
    const a = await asked(w)
    const r = await answered(w.carla, a.id, ['1.png', '2.png'])
    await reviewClientDocument(w.ana, r.files[0]!.id)
    await expectFail(portalWithdrawAnswer(w.carla, r.id), 409, 'answer_reviewed')
    await expectFail(portalWithdrawDocument(w.carla, r.files[1]!.id), 409, 'answer_reviewed')
    expect((await portalDocuments(w.carla, w.web.id)).map(d => d.canWithdraw)).toEqual([false, false])
    expect(await clientSide(w.carla, w, a.id)).toMatchObject({ state: 'reviewed', answer: { canWithdraw: false } })
    expect((await teamAsk(w, a.id)).state).toBe('answered')
    await reviewClientDocument(w.ana, r.files[1]!.id)
    expect((await teamAsk(w, a.id))).toMatchObject({ state: 'reviewed', answer: { reviewedByName: 'Ana' } })

    const t = await asked(w, 'text', 'Horari')
    const { id } = await portalOpenAnswer(w.carla, t.id, { body: 'De 9 a 2' })
    await portalSubmitAnswer(w.carla, id)
    await reviewAskAnswer(w.ana, id)
    await reviewAskAnswer(w.ana, id)
    await expectFail(portalWithdrawAnswer(w.carla, id), 409, 'answer_reviewed')
    expect((await teamAsk(w, t.id))).toMatchObject({ state: 'reviewed', answer: { reviewedByName: 'Ana' } })
  })

  it('B16 looking at the whole response marks every file as reviewed', async () => {
    const w = await setup()
    const a = await asked(w)
    const r = await answered(w.carla, a.id, ['1.png', '2.png'])
    await reviewAskAnswer(w.ana, r.id)
    expect((await listClientDocuments(w.ana, w.web.id)).map(d => d.reviewStatus)).toEqual(['reviewed', 'reviewed'])
  })

  it('J4 two files with the same name are two, with their time; taking one back does not touch the other', async () => {
    const w = await setup()
    const a = await asked(w)
    const r = await answered(w.carla, a.id, ['foto.png', 'foto.png'])
    const docs = await portalDocuments(w.carla, w.web.id)
    expect(docs.map(d => d.name)).toEqual(['foto.png', 'foto.png'])
    expect(docs.every(d => d.createdAt instanceof Date)).toBe(true)
    await portalWithdrawDocument(w.carla, r.files[0]!.id)
    expect((await portalDocuments(w.carla, w.web.id)).map(d => d.id)).toEqual([r.files[1]!.id])
  })

  it('two people of the account answering at once: one group each, one of them is sent', async () => {
    const w = await setup()
    const a = await asked(w)
    const [mine, theirs] = [await preparing(w.carla, a.id), await preparing(w.jordi, a.id)]
    const results = await Promise.allSettled([portalSubmitAnswer(w.carla, mine.id), portalSubmitAnswer(w.jordi, theirs.id)])
    expect(results.map(r => r.status).sort()).toEqual(['fulfilled', 'rejected'])
    expect(results.find(r => r.status === 'rejected')).toMatchObject({ reason: { data: { code: 'ask_closed' } } })
    expect(await events('client_ask.answered')).toHaveLength(1)
    const loser = results[0]!.status === 'rejected' ? { who: w.carla, r: mine } : { who: w.jordi, r: theirs }
    await expectFail(add(loser.who, loser.r.id, 'tard.png'), 409, 'ask_closed')
    expect((await clientSide(loser.who, w, a.id)).draft).toBeNull()

    const t = await asked(w, 'text', 'Horari')
    const opened = await Promise.all([portalOpenAnswer(w.carla, t.id, { body: 'a' }), portalOpenAnswer(w.carla, t.id, { body: 'b' })])
    expect(opened[0]!.id).toBe(opened[1]!.id)
  })
})

describe('OR-3 who can reach an ask', () => {
  /** Every client route of an ask, as `who`. */
  const everything = (who: Who, w: World, askId: string, answerId: string, documentId: string) => [
    () => portalAsks(who, w.web.id), () => portalOpenAnswer(who, askId, {}), () => portalBeginAskUpload(who, answerId, 10),
    () => portalSubmitAnswer(who, answerId), () => portalWithdrawAnswer(who, answerId), () => portalDocumentFile(who, documentId), () => portalWithdrawDocument(who, documentId),
  ]

  it('another client, a paused portal and a revoked access reach nothing', async () => {
    const w = await setup()
    const a = await asked(w)
    const r = await preparing(w.carla, a.id)
    const calls = (who: Who) => everything(who, w, a.id, r.id, r.files[0]!.id)

    for (const call of calls(w.gina)) await expectFail(call(), 404)
    await expectFail(portalBeginAskUpload(w.jordi, r.id, 10), 404) // same account, someone else's group
    await setProjectPortal(w.admin, w.web.id, { version: (await getProject(w.admin, w.web.id)).version, enabled: false })
    for (const call of calls(w.carla)) await expectFail(call(), 404)
    await setProjectPortal(w.admin, w.web.id, { version: (await getProject(w.admin, w.web.id)).version, enabled: true })
    await revokeClientAccess(w.admin, w.acme.id, w.carla.userId)
    for (const call of calls(w.carla)) await expectFail(call(), 401)
  })

  it('B31 on a finished project the client reads and writes nothing', async () => {
    const w = await setup()
    const a = await asked(w)
    const sent = await answered(w.carla, a.id)
    const b = await asked(w, 'files', 'Logotips')
    const open = await preparing(w.carla, b.id)
    await updateProject(w.admin, w.web.id, (await getProject(w.admin, w.web.id)).version, { status: 'completed' })

    await expectFail(portalOpenAnswer(w.carla, b.id, {}), 409, 'project_closed')
    await expectFail(portalBeginAskUpload(w.carla, open.id, 10), 409, 'project_closed')
    await expectFail(portalSubmitAnswer(w.carla, open.id), 409, 'project_closed')
    await expectFail(portalWithdrawAnswer(w.carla, sent.id), 409, 'project_closed')
    await expectFail(portalWithdrawDocument(w.carla, sent.files[0]!.id), 409, 'project_closed')
    expect((await portalAsks(w.carla, w.web.id)).map(x => [x.canAnswer, x.answer?.canWithdraw])).toEqual(expect.arrayContaining([[false, undefined], [false, false]]))
    expect((await portalDocumentFile(w.carla, sent.files[0]!.id)).name).toBe('a.png')
  })

  it('a member who does not see the project gets the same 404 on every team route', async () => {
    const w = await setup()
    const a = await asked(w)
    const sent = await answered(w.carla, a.id)
    const out = await makeUser('member', 'Out')
    await expectFail(listClientAsks(out, w.web.id), 404)
    await expectFail(createClientAsk(out, w.web.id, { kind: 'text', title: 'x' }), 404)
    await expectFail(updateClientAsk(out, a.id, { version: 2 }), 404)
    await expectFail(reviewAskAnswer(out, sent.id), 404)
    await expectFail(listClientAsks(w.carla, w.web.id), 403)
    await expectFail(reviewAskAnswer(w.carla, sent.id), 403)
  })
})

describe('OR-3 reminders', () => {
  it('B17 a reminder tells everyone who sees the project, says who, and works once a day even when asked at once', async () => {
    const w = await setup()
    const a = await asked(w)
    await expectFail(remindClient(w.ana, 'ask', a.id), 403)

    const results = await Promise.allSettled([remindClient(w.admin, 'ask', a.id), remindClient(w.admin, 'ask', a.id)])

    expect(results.map(r => r.status).sort()).toEqual(['fulfilled', 'rejected'])
    expect(results.find(r => r.status === 'fulfilled')).toMatchObject({ value: { readers: ['carla', 'jordi'] } })
    expect(results.find(r => r.status === 'rejected')).toMatchObject({ reason: { data: { code: 'reminded_today' } } })
    const mails = await reminderMails()
    expect(mails.map(m => m.to).sort()).toEqual(['carla@acme.test', 'jordi@acme.test'])
    expect(mails[0]!.subject).toContain('Fotos del taller')
    expect(mails[0]!.text).toContain(`/portal/projects/${w.web.id}`)
    expect((await portalNotifications(w.carla, {})).find(n => n.kind === 'portal_reminder')).toMatchObject({ title: 'Fotos del taller' })
    expect((await teamAsk(w, a.id)).lastRemindedAt).toBeInstanceOf(Date)
    // The next day it can be said again.
    await getDb().update((await import('../server/database/schema')).clientAsks).set({ lastRemindedAt: new Date(Date.now() - 26 * 3_600_000) })
    await remindClient(w.admin, 'ask', a.id)
  })

  it('B17 nothing is reminded when answered, withdrawn, paused, finished or with nobody there, and nothing is recorded', async () => {
    const w = await setup()
    const draft = await createClientAsk(w.admin, w.web.id, { kind: 'text', title: 'Esborrany' })
    await expectFail(remindClient(w.admin, 'ask', draft.id), 409, 'not_published')
    const a = await asked(w)
    const sent = await answered(w.carla, a.id)
    await expectFail(remindClient(w.admin, 'ask', a.id), 409, 'ask_closed')
    await portalWithdrawAnswer(w.carla, sent.id)

    await setProjectPortal(w.admin, w.web.id, { version: (await getProject(w.admin, w.web.id)).version, enabled: false })
    await expectFail(remindClient(w.admin, 'ask', a.id), 409, 'portal_paused')
    await setProjectPortal(w.admin, w.web.id, { version: (await getProject(w.admin, w.web.id)).version, enabled: true })
    for (const who of [w.carla, w.jordi]) await revokeClientAccess(w.admin, w.acme.id, who.userId)
    await expectFail(remindClient(w.admin, 'ask', a.id), 409, 'no_readers')
    expect((await teamAsk(w, a.id)).lastRemindedAt).toBeNull()
    await updateProject(w.admin, w.web.id, (await getProject(w.admin, w.web.id)).version, { status: 'completed' })
    await expectFail(remindClient(w.admin, 'ask', a.id), 409, 'project_closed')
    expect(await reminderMails()).toEqual([])
    expect(await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'portal.remind'))).toEqual([])
    await expectFail(remindClient(w.admin, 'ask', crypto.randomUUID()), 404)
  })

  it('B17 an approval still pending on the latest published version is reminded the same way', async () => {
    const w = await setup()
    const d = await createDeliverable(w.admin, w.web.id, { title: 'Logo' })
    const v1 = await addVersion(w.admin, d.id, { file: { data: PDF, name: 'logo.pdf' } })
    await expectFail(remindClient(w.admin, 'version', v1.id), 409, 'not_published')
    await publishVersion(w.admin, v1.id)

    expect(await remindClient(w.admin, 'version', v1.id)).toMatchObject({ readers: ['carla', 'jordi'] })
    await expectFail(remindClient(w.admin, 'version', v1.id), 409, 'reminded_today')
    expect((await reminderMails())[0]!.text).toContain(`/portal/projects/${w.web.id}/files/${d.id}`)
    expect((await listDeliverables(w.admin, w.web.id))[0]!.versions[0]!.lastRemindedAt).toBeInstanceOf(Date)

    const v2 = await addVersion(w.admin, d.id, { file: { data: PDF, name: 'logo-2.pdf' } })
    await publishVersion(w.admin, v2.id)
    await expectFail(remindClient(w.admin, 'version', v1.id), 409, 'not_latest_version')
    await portalDecide(w.carla, v2.id, { decision: 'approved' })
    await expectFail(remindClient(w.admin, 'version', v2.id), 409, 'ask_closed')
    const v3 = await addVersion(w.admin, d.id, { file: { data: PDF, name: 'logo-3.pdf' }, approvalRequested: false })
    await publishVersion(w.admin, v3.id)
    await expectFail(remindClient(w.admin, 'version', v3.id), 409, 'approval_not_requested')
    const out = await makeUser('member', 'Out')
    await expectFail(remindClient({ ...out, canPublish: true }, 'version', v3.id), 404)
  })
})

// v0.7.0 agents-actius OR-2: conversations between people and agents (product/specs/agents-actius.md, behaviors 4, 8, 9).
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { agentMessages, auditEvents, internalMemberships } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import {
  addParticipant, archiveThread, createThread, getThread, inbox, listMessages, listThreads, markThreadRead, postMessage,
} from '../server/services/agent-threads'
import { attention } from '../server/services/attention'
import { createAgent, updateAgent } from '../server/services/agents'
import { createArea, setAreaMember } from '../server/services/areas'
import { listNotifications } from '../server/services/notifications'
import { createProject } from '../server/services/projects'
import { approveProposal, createProposal } from '../server/services/proposals'
import { createTask } from '../server/services/tasks'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const pau = await makeUser('member', 'Pau')
  const out = await makeUser('member', 'Out') // does not see the project
  await getDb().update(internalMemberships).set({ canPublish: true }).where(eq(internalMemberships.userId, ana.userId))
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  const bot = await createAgent(admin, { name: 'Ajudant', scope: 'write', expiresInDays: null })
  const hidden = await createAgent(admin, { name: 'Fora', scope: 'write', expiresInDays: null }) // not in the area
  for (const id of [ana.userId, pau.userId, bot.agent.id]) await setAreaMember(admin, area.id, id, true)
  const web = await createProject(admin, { areaId: area.id, name: 'Web', ownerId: ana.userId })
  const task = await createTask(admin, web.id, { title: 'Portada' })
  const agent: Actor = { ...(await loadActor(bot.agent.id)), tokenId: bot.id, scope: 'write' }
  return { admin, ana: await loadActor(ana.userId), pau, out, agent, hiddenAgentId: hidden.agent.id, web, task }
}

describe('conversations (agents-actius 02)', () => {
  it('a person opens a thread about a task; the agent reads its inbox and answers; the person is told without the text', async () => {
    const { ana, agent, task } = await setup()
    const t = await createThread(ana, { with: agent.userId, title: 'Portada', resource: { type: 'task', id: task.id }, body: 'Què falta per **acabar**?' })
    expect(t).toMatchObject({ title: 'Portada', resource: { type: 'task', id: task.id, label: 'Portada' }, canWrite: true, canInvite: true })
    expect(t.participants.map(p => [p.name, p.kind])).toEqual([['Ana', 'person'], ['Ajudant', 'agent']])

    const box = await inbox(agent)
    expect(box.messages.map(m => [m.body, m.authorName, m.threadTitle, m.resource?.label])).toEqual([['Què falta per **acabar**?', 'Ana', 'Portada', 'Portada']])
    expect(box.messages[0]!.bodyHtml).toContain('<strong>acabar</strong>')
    expect(box.cursor).toBe(box.messages[0]!.seq)
    expect((await inbox(agent, { after: box.cursor! })).messages).toEqual([]) // cursor
    expect((await inbox(ana)).messages).toEqual([]) // own messages are never unread

    const reply = await postMessage(agent, t.id, { body: 'Falten els textos.' }, 'k1')
    expect(await postMessage(agent, t.id, { body: 'Falten els textos.' }, 'k1')).toMatchObject({ id: reply.id }) // idempotent
    await postMessage(agent, t.id, { body: 'I la imatge.' })
    expect((await listMessages(agent, t.id)).map(m => m.body)).toEqual(['Què falta per **acabar**?', 'Falten els textos.', 'I la imatge.'])
    // Writing marks the agent's read; one notice per person until read, with the agent and thread names only.
    expect((await getThread(ana, t.id)).participants.find(p => p.kind === 'agent')!.lastReadSeq).toBe((await listMessages(ana, t.id))[2]!.seq)
    const notes = (await listNotifications(ana, {})).filter(n => n.kind === 'agent_message')
    expect(notes.map(n => [n.title, n.path])).toEqual([['Ajudant · Portada', `/conversations/${t.id}`]])
    expect((await inbox(ana)).messages.map(m => m.body)).toEqual(['Falten els textos.', 'I la imatge.'])
    await markThreadRead(ana, { threadId: t.id })
    expect((await inbox(ana)).messages).toEqual([])
    expect((await listNotifications(ana, { unread: true })).filter(n => n.kind === 'agent_message')).toEqual([])
    expect((await listThreads(ana))[0]).toMatchObject({ id: t.id, unread: 0 })
  })

  it('counts what waits for a person on the server: unread conversations and proposals to decide', async () => {
    const { ana, pau, agent, web } = await setup()
    expect(await attention(ana)).toEqual({ requests: 0, proposals: 0, conversations: 0 })
    const t = await createThread(ana, { with: agent.userId, title: 'Portada', body: 'Hola' })
    expect((await attention(ana)).conversations).toBe(0) // her own message is not unread for her
    const p = await createProposal(agent, { title: 'Pregunta', reason: 'r', operations: [{ operation: 'createRequestForClient', params: { id: web.id }, body: { kind: 'question', title: 'T', body: 'B' } }] })
    await postMessage(agent, t.id, { body: 'Resposta', proposalId: p.id })
    expect(await attention(ana)).toMatchObject({ proposals: 1, conversations: 1 })
    expect((await attention(pau)).conversations).toBe(0) // not his conversation
    await markThreadRead(ana, { threadId: t.id })
    expect((await attention(ana)).conversations).toBe(0)
  })

  it('only participants see a thread: not other members, not the admin', async () => {
    const { admin, ana, pau, agent } = await setup()
    const t = await createThread(ana, { with: agent.userId, title: 'Privat' })
    for (const who of [admin, pau]) {
      expect(await listThreads(who)).toEqual([])
      await expectFail(getThread(who, t.id), 404)
      await expectFail(listMessages(who, t.id), 404)
      await expectFail(postMessage(who, t.id, { body: 'x' }), 404)
      await expectFail(markThreadRead(who, { threadId: t.id }), 404)
      expect((await inbox(who)).messages).toEqual([])
    }
    // The creator invites a person, who then sees it.
    await expectFail(addParticipant(pau, t.id, { userId: pau.userId }), 404)
    await expectFail(addParticipant(ana, t.id, { userId: agent.userId }), 400, 'invalid_user') // one agent per thread
    await addParticipant(ana, t.id, { userId: pau.userId })
    expect((await listThreads(pau)).map(x => x.id)).toEqual([t.id])
    await expectFail(addParticipant(pau, t.id, { userId: admin.userId }), 403, 'forbidden') // only the creator invites
  })

  it('who can open a thread with whom, and with which resource', async () => {
    const { ana, out, agent, hiddenAgentId, web, task } = await setup()
    await expectFail(createThread(ana, { with: ana.userId, title: 'x' }), 400, 'invalid_user')
    await expectFail(createThread(ana, { with: out.userId, title: 'x' }), 400, 'invalid_user') // people talk to agents here
    await expectFail(createThread(agent, { with: hiddenAgentId, title: 'x' }), 400, 'invalid_user') // agents talk to people
    await expectFail(createThread(out, { with: agent.userId, title: 'x', resource: { type: 'project', id: web.id } }), 400, 'resource_not_visible')
    await expectFail(createThread(ana, { with: hiddenAgentId, title: 'x', resource: { type: 'task', id: task.id } }), 400, 'resource_not_visible') // the agent must see it too
    await expectFail(createThread(ana, { with: agent.userId, title: 'x', resource: { type: 'client_request', id: crypto.randomUUID() } }), 400, 'resource_not_visible')
    // An agent may open a thread with a person (a question).
    const q = await createThread(agent, { with: ana.userId, title: 'Dubte', resource: { type: 'project', id: web.id }, body: 'Puc tancar la fita?' })
    expect(q.canInvite).toBe(false)
    expect((await inbox(ana)).messages.map(m => m.body)).toEqual(['Puc tancar la fita?'])
    expect((await listNotifications(ana, {})).some(n => n.kind === 'agent_message')).toBe(true)
  })

  it('an agent answers with a proposal; the person approves it from the thread', async () => {
    const { ana, pau, agent, web } = await setup()
    const t = await createThread(ana, { with: agent.userId, title: 'Portal', resource: { type: 'project', id: web.id } })
    await addParticipant(ana, t.id, { userId: pau.userId })
    const p = await createProposal(agent, { title: 'Activar el portal', reason: 'Ho has demanat', operations: [{ operation: 'setProjectPortal', params: { id: web.id }, body: { version: 1, enabled: true } }] })
    await expectFail(postMessage(ana, t.id, { body: 'x', proposalId: crypto.randomUUID() }), 400, 'resource_not_visible')
    const m = await postMessage(agent, t.id, { body: 'Aquí la tens', proposalId: p.id })
    expect(m.proposal).toEqual({ id: p.id, title: 'Activar el portal', status: 'pending', canApprove: false, visible: true })
    const seen = await listMessages(ana, t.id)
    expect(seen[0]!.proposal).toMatchObject({ id: p.id, canApprove: true })
    // Pau is in the thread but has no publish permission: he does not get the proposal's content.
    expect((await listMessages(pau, t.id))[0]!.proposal).toEqual({ id: p.id, title: null, status: null, canApprove: false, visible: false })
    await approveProposal(ana, p.id, { version: p.version }, async () => ({ ok: true, response: {} }))
    expect((await listMessages(ana, t.id))[0]!.proposal).toMatchObject({ status: 'approved', canApprove: false })
  })

  it('archiving keeps everything and closes the thread; a deactivated agent leaves its threads', async () => {
    const { admin, ana, agent } = await setup()
    const t = await createThread(ana, { with: agent.userId, title: 'A', body: 'Hola' })
    await expectFail(archiveThread(agent, t.id, { archived: true }), 403, 'agent_not_allowed')
    const a = await archiveThread(ana, t.id, { archived: true })
    expect(a).toMatchObject({ canWrite: false })
    expect(await listThreads(ana)).toEqual([])
    expect((await listThreads(ana, { archived: true })).map(x => x.id)).toEqual([t.id])
    await expectFail(postMessage(agent, t.id, { body: 'x' }), 409, 'thread_archived')
    expect((await inbox(agent)).messages).toEqual([]) // archived threads leave the inbox
    await archiveThread(ana, t.id, { archived: false })

    await updateAgent(admin, agent.userId, { active: false })
    const after = await getThread(ana, t.id)
    expect(after).toMatchObject({ canWrite: false })
    expect(after.participants.find(p => p.kind === 'agent')).toMatchObject({ active: false })
    await expectFail(postMessage(ana, t.id, { body: 'x' }), 409, 'agent_inactive')
    expect((await listMessages(ana, t.id)).map(m => m.body)).toEqual(['Hola']) // history kept
    // Messages are append-only.
    await expect(getDb().delete(agentMessages)).rejects.toThrow()
    expect((await getDb().select().from(auditEvents).where(eq(auditEvents.resourceId, t.id))).map(e => e.action).sort())
      .toEqual(['thread.archive', 'thread.create', 'thread.unarchive'])
  })
})

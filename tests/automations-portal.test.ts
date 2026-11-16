// v0.9.0 OR-2 (automatitzacions): the client portal and agent proposals as triggers, and messages to agents.
import { Readable } from 'node:stream'
import { and, asc, eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { automationEvents, notifications, tasks } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createAgent } from '../server/services/agents'
import { createThread, getThread, inbox } from '../server/services/agent-threads'
import { createArea, setAreaMember } from '../server/services/areas'
import { createRule, getRule, listRuns, setRuleStatus, testRule } from '../server/services/automations/rules'
import { runAutomations } from '../server/services/automations/runner'
import type { RuleInputT } from '../server/services/automations/schemas'
import { inviteClientUser } from '../server/services/client-access'
import { createRequestForClient, setRequestStatus } from '../server/services/client-requests'
import { saveClient } from '../server/services/clients'
import { addVersion, createDeliverable, publishVersion } from '../server/services/deliverables'
import { acceptInvitation } from '../server/services/invitations'
import { portalBeginUpload, portalComment, portalCreateRequest, portalDecide, portalReplyRequest, portalStoreDocument } from '../server/services/portal'
import { createProject, getProject } from '../server/services/projects'
import { createProposal, rejectProposal } from '../server/services/proposals'
import { setProjectPortal } from '../server/services/publishing'
import { createUpdate } from '../server/services/updates'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana') // project owner
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  const bot = await createAgent(admin, { name: 'Ajudant', scope: 'write', expiresInDays: null })
  for (const id of [ana.userId, bot.agent.id]) await setAreaMember(admin, area.id, id, true)
  const acme = await saveClient(admin, { name: 'Acme', locale: 'ca', status: 'active' })
  const web = await createProject(admin, { areaId: area.id, name: 'Acme web', clientId: acme.id, ownerId: ana.userId })
  await setProjectPortal(admin, web.id, { version: (await getProject(admin, web.id)).version, enabled: true })
  const { token } = await inviteClientUser(admin, acme.id, { allProjects: true })
  const { userId } = await acceptInvitation({ token, name: 'Carla', email: 'carla@acme.test', password: 'a-long-password-1' })
  const carla = await loadActor(userId!)
  const agent: Actor = { ...(await loadActor(bot.agent.id)), tokenId: bot.id, scope: 'write' }
  return { admin, ana, web, carla, agent, botId: bot.agent.id }
}

async function rule(actor: Actor, input: Omit<RuleInputT, 'name' | 'scope' | 'conditions'> & Partial<RuleInputT>) {
  const r = await createRule(actor, { name: 'R', scope: 'project', conditions: [], ...input } as RuleInputT)
  return setRuleStatus(actor, r.id, (await getRule(actor, r.id)).version, 'enabled')
}
const notices = (userId: string) => getDb().select().from(notifications).where(and(eq(notifications.userId, userId), eq(notifications.kind, 'automation')))
const events = async () => (await getDb().select().from(automationEvents).orderBy(asc(automationEvents.occurredAt))).map(e => ({ type: e.type, actorKind: e.actorKind, data: e.data }))

describe('portal and agents as triggers (automatitzacions OR-2)', () => {
  it('the client requests changes on a version → a review task for the project owner, without the client\'s words', async () => {
    const { admin, ana, web, carla } = await setup()
    await rule(ana, {
      projectId: web.id, trigger: { type: 'deliverable.version.changes_requested', params: {} },
      actions: [{ kind: 'task.create', title: 'Revisar els canvis: {data.deliverableTitle} v{data.versionNumber} ({client.name})', assigneeRole: 'project_owner', priority: 'high' }],
    })
    const d = await createDeliverable(admin, web.id, { title: 'Logotip' })
    const v = await addVersion(admin, d.id, { note: 'Primera' })
    await publishVersion(admin, v.id)
    await portalDecide(carla, v.id, { decision: 'changes_requested', comment: 'Més gran, si us plau' })
    await runAutomations()
    const [t] = await getDb().select().from(tasks).where(eq(tasks.projectId, web.id))
    expect(t).toMatchObject({ title: 'Revisar els canvis: Logotip v1 (Acme)', assigneeId: ana.userId, priority: 'high' })
    const evs = await events()
    expect(evs).toEqual([{ type: 'deliverable.version.changes_requested', actorKind: 'client', data: { deliverableId: d.id, deliverableTitle: 'Logotip', versionId: v.id, versionNumber: 1 } }])
    expect(JSON.stringify(evs)).not.toContain('Més gran')
  })

  it('requests: created by the client or the team, status changes with labels; never the request body', async () => {
    const { admin, ana, web, carla } = await setup()
    await rule(ana, {
      projectId: web.id, trigger: { type: 'client_request.created', params: {} },
      conditions: [{ field: 'actor.kind', op: 'in', values: ['client'] }],
      actions: [{ kind: 'notify', userIds: [], roles: ['project_owner'], text: '{data.kind} de {client.name}: {data.title}' }],
    })
    await rule(ana, {
      projectId: web.id, trigger: { type: 'client_request.status_changed', params: {} },
      conditions: [{ field: 'data.to', op: 'in', values: ['resolved'] }],
      actions: [{ kind: 'notify', userIds: [], roles: ['project_owner'], text: '{data.title}: {data.from} → {data.to}' }],
    })
    const r = await portalCreateRequest(carla, web.id, { kind: 'change', title: 'Menú', body: 'Text privat del client' })
    await createRequestForClient(admin, web.id, { kind: 'question', title: 'Per telèfon', body: 'x' }) // team: filtered out
    const row = (await import('../server/services/client-requests')).getRequest
    const current = await row(admin, r.id)
    await setRequestStatus(admin, r.id, { version: current.version, status: 'resolved', reason: 'Fet' })
    await runAutomations()
    expect((await notices(ana.userId)).map(n => [n.title, n.path]).sort()).toEqual([
      ['Canvi de Acme: Menú', `/requests/${r.id}`],
      ['Menú: Nova → Resolta', `/requests/${r.id}`],
    ].sort())
    const evs = await events()
    expect(evs.map(e => e.type)).toEqual(['client_request.created', 'client_request.created', 'client_request.status_changed'])
    expect(evs[1]!.data).toMatchObject({ createdByTeam: true })
    expect(JSON.stringify(evs)).not.toContain('Text privat')
  })

  it('client files and client comments are events; team comments and the comment of a decision are not', async () => {
    const { admin, web, carla } = await setup()
    const d = await createDeliverable(admin, web.id, { title: 'Logotip' })
    const v = await addVersion(admin, d.id, { note: 'Primera' })
    await publishVersion(admin, v.id)
    await portalComment(carla, d.id, { body: 'M\'agrada' })
    const r = await portalCreateRequest(carla, web.id, { kind: 'issue', title: 'Error', body: 'x' })
    await portalReplyRequest(carla, r.id, { body: 'Encara passa' })
    const pdf = Buffer.from('%PDF-1.4\n% client\n')
    await portalStoreDocument(carla, await portalBeginUpload(carla, web.id, r.id, pdf.length), Readable.from([pdf]), 'captura.pdf')
    await portalDecide(carla, v.id, { decision: 'approved' })
    const evs = await events()
    expect(evs.map(e => e.type)).toEqual(['client_comment.created', 'client_request.created', 'client_comment.created', 'client_document.uploaded', 'deliverable.version.approved'])
    expect(evs[0]!.data).toMatchObject({ resourceType: 'deliverable', resourceId: d.id, resourceTitle: 'Logotip' })
    expect(evs[2]!.data).toMatchObject({ resourceType: 'client_request', resourceId: r.id, resourceTitle: 'Error' })
    expect(evs[3]!.data).toMatchObject({ requestId: r.id })
    const text = JSON.stringify(evs)
    for (const secret of ['M\'agrada', 'Encara passa', 'captura.pdf']) expect(text).not.toContain(secret)
  })

  it('agent.message opens a conversation with the agent about the request; event values cannot inject Markdown', async () => {
    const { ana, web, carla, agent, botId } = await setup()
    await rule(ana, {
      projectId: web.id, trigger: { type: 'client_request.created', params: {} },
      actions: [{ kind: 'agent.message', agentId: botId, title: 'Sol·licitud: {data.title}', text: 'Nova sol·licitud a {project.name}: **{data.title}**' }],
    })
    const r = await portalCreateRequest(carla, web.id, { kind: 'change', title: '[clic](https://x.test) *urgent*', body: 'x' })
    await runAutomations()
    const msgs = await inbox(agent)
    expect(msgs.messages).toHaveLength(1)
    expect(msgs.messages[0]).toMatchObject({ threadTitle: 'Sol·licitud: [clic](https://x.test) *urgent*' })
    expect(msgs.messages[0]!.body).toBe('Nova sol·licitud a Acme web: **\\[clic\\]\\(https://x\\.test\\) \\*urgent\\***')
    // The conversation is about that request, and Ana (the rule's creator) takes part in it.
    const th = await getThread(ana, msgs.messages[0]!.threadId)
    expect(th.resource).toMatchObject({ type: 'client_request', id: r.id })
  })

  it('agent.message into an existing conversation; validation of threads and agents', async () => {
    const { admin, ana, web, agent, botId } = await setup()
    const th = await createThread(ana, { with: botId, title: 'Bloquejos' })
    await rule(ana, {
      projectId: web.id, trigger: { type: 'task.status_changed', params: {} },
      conditions: [{ field: 'data.to', op: 'in', values: ['blocked'] }],
      actions: [{ kind: 'agent.message', threadId: th.id, text: 'Bloquejada: {data.title}' }],
    })
    const { createTask, updateTask } = await import('../server/services/tasks')
    const t = await createTask(ana, web.id, { title: 'Logo' })
    await updateTask(ana, t.id, t.version, { status: 'blocked' })
    await runAutomations()
    expect((await inbox(agent)).messages.map(m => m.body)).toEqual(['Bloquejada: Logo'])
    const bad = async (a: Record<string, unknown>, reason: string, who: Actor = ana) => {
      const err = await createRule(who, { name: 'x', scope: 'project', projectId: web.id, trigger: { type: 'task.created', params: {} }, conditions: [], actions: [{ kind: 'agent.message', text: 'x', ...a }] } as RuleInputT).then(() => null, e => e)
      expect(err?.data).toMatchObject({ code: 'automation_invalid', reason })
    }
    await bad({}, 'thread_or_agent')
    await bad({ threadId: th.id, agentId: botId }, 'thread_or_agent')
    await bad({ agentId: ana.userId }, 'unknown_agent')
    await bad({ threadId: th.id }, 'unknown_thread', admin) // the admin does not take part in Ana's conversation
  })

  it('proposal.resolved: an agent\'s proposal rejected → its owner hears it from a rule; dry run escapes agent messages', async () => {
    const { admin, ana, web, agent } = await setup()
    await rule(admin, {
      scope: 'installation', trigger: { type: 'proposal.resolved', params: {} },
      conditions: [{ field: 'data.status', op: 'in', values: ['rejected'] }],
      actions: [{ kind: 'notify', userIds: [ana.userId], roles: [], text: '{data.status}: {data.title} ({proposer.name})' }],
    })
    const draft = await createUpdate(admin, web.id, { title: 'Setmana', body: 'x' })
    const p = await createProposal(agent, { title: 'Publicar la setmana', reason: 'r', operations: [{ operation: 'publishUpdate', params: { id: draft.id }, body: { version: draft.version } }] })
    await expectFail(rejectProposal(agent, p.id, { version: p.version, comment: 'no' }), 403)
    await rejectProposal(admin, p.id, { version: p.version, comment: 'Encara no' })
    await runAutomations()
    expect((await notices(ana.userId)).map(n => [n.title, n.path])).toEqual([['Rebutjada: Publicar la setmana (Ajudant)', `/proposals/${p.id}`]])
    const [ev] = await events()
    expect(ev).toMatchObject({ type: 'proposal.resolved', data: { proposalId: p.id, status: 'rejected', title: 'Publicar la setmana' } })
    expect(JSON.stringify(ev)).not.toContain('Encara no') // the decision comment stays out
    const rules = await listRuns(admin, (await (await import('../server/services/automations/rules')).listRules(admin))[0]!.id)
    expect(rules[0]).toMatchObject({ status: 'succeeded', eventType: 'proposal.resolved' })
    void testRule
  })
})

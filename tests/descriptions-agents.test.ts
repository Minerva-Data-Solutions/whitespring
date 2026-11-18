// v0.12.0 OR-4 (block-editor 04): «/ Ask an agent» and description suggestions. Whitespring calls no model: the request
// goes to the conversation about the task, the agent answers with a suggestion, and only a person saves it.
import { and, eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents, notifications } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createAgent, updateAgent } from '../server/services/agents'
import { inbox, listMessages } from '../server/services/agent-threads'
import { createArea, listAreas } from '../server/services/areas'
import { acceptSuggestion, getSuggestion, listSuggestions, rejectSuggestion, requestDescription, suggestDescription } from '../server/services/description-suggestions'
import { createProject, getProject } from '../server/services/projects'
import { createTask, getTask, updateTask } from '../server/services/tasks'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const bru = await makeUser('member', 'Bru')
  const bot = await createAgent(admin, { name: 'Redactor', scope: 'write', expiresInDays: null })
  const agent: Actor = { ...(await loadActor(bot.agent.id)), tokenId: bot.id, scope: 'write' }
  const area = await createArea(admin, { name: 'Web', visibility: 'all_internal' })
  const p = await createProject(admin, { areaId: area.id, name: 'Web nova', description: 'Projecte' })
  const t = await createTask(admin, p.id, { title: 'Maqueta', description: 'Fer la maqueta' })
  return { admin, ana, bru, agent, area, p, t }
}

describe('descriptions with an agent (block-editor OR-4)', () => {
  it('a request goes to the conversation about the task; the agent suggests; a person accepts the reviewed text', async () => {
    const { ana, agent, t } = await setup()
    const req = await requestDescription(ana, { resource: { type: 'task', id: t.id }, agentId: agent.userId, instruction: 'Fes-la més clara', quote: 'Fer la maqueta' })
    // The agent finds it in its inbox, about this task, with the quoted block.
    const box = await inbox(agent)
    expect(box.messages.map(m => [m.body, m.resource?.type, m.resource?.id])).toEqual([['Fes-la més clara\n\n> Fer la maqueta', 'task', t.id]])
    // A second request reuses the conversation.
    const again = await requestDescription(ana, { resource: { type: 'task', id: t.id }, agentId: agent.userId, instruction: 'I afegeix els passos' })
    expect(again.threadId).toBe(req.threadId)
    expect(await getTask(ana, t.id)).toMatchObject({ openRequests: 2, openSuggestions: 0 })

    const sheet = await getTask(agent, t.id)
    const s = await suggestDescription(agent, { resource: { type: 'task', id: t.id }, body: '# Maqueta\n\n- [ ] Portada\n- [ ] Contacte', baseVersion: sheet.version, note: 'Passos separats' })
    expect(s).toMatchObject({ status: 'open', stale: false, requestedBy: ana.userId, threadId: req.threadId, authorName: 'Redactor' })
    expect(s.bodyHtml).toContain('type="checkbox" disabled')
    // Nothing changed; the person who asked is told.
    expect((await getTask(ana, t.id))).toMatchObject({ description: 'Fer la maqueta', openSuggestions: 1, openRequests: 0 })
    const n = await getDb().select().from(notifications).where(and(eq(notifications.userId, ana.userId), eq(notifications.kind, 'description_suggestion')))
    expect(n.map(x => [x.title, x.path])).toEqual([[`Redactor · Maqueta`, `/projects/${t.projectId}?task=${t.id}`]])

    // The person keeps one of the two items (the result of the review) and saves with the current version.
    const now = await getTask(ana, t.id)
    const done = await acceptSuggestion(ana, s.id, { description: '# Maqueta\n\n- [ ] Portada', version: now.version })
    expect(done.status).toBe('accepted')
    expect(await getTask(ana, t.id)).toMatchObject({ description: '# Maqueta\n\n- [ ] Portada', descriptionFormat: 'markdown', openSuggestions: 0 })
    const [a] = await getDb().select().from(auditEvents).where(and(eq(auditEvents.action, 'description.accept'), eq(auditEvents.resourceId, t.id)))
    expect(a).toMatchObject({ actorId: ana.userId })
    expect(JSON.stringify(a!.changes)).toContain(agent.userId)
    await expectFail(acceptSuggestion(ana, s.id, { description: 'x', version: now.version + 1 }), 409, 'suggestion_closed')
  })

  it('only people decide; a stale version is refused; rejecting changes nothing and says so in the conversation', async () => {
    const { ana, bru, agent, t } = await setup()
    const req = await requestDescription(ana, { resource: { type: 'task', id: t.id }, agentId: agent.userId, instruction: 'Resumeix' })
    const s = await suggestDescription(agent, { resource: { type: 'task', id: t.id }, body: 'Resum', baseVersion: t.version })
    await expectFail(acceptSuggestion(agent, s.id, { description: 'Resum', version: t.version }), 403, 'agent_not_allowed')
    await expectFail(rejectSuggestion(agent, s.id), 403, 'agent_not_allowed')
    // Someone edits the task meanwhile: accepting with the old version is a conflict, and the suggestion says it is stale.
    const edited = await updateTask(bru, t.id, t.version, { description: 'Fer la maqueta (urgent)' })
    expect((await getSuggestion(ana, s.id)).stale).toBe(true)
    await expectFail(acceptSuggestion(ana, s.id, { description: 'Resum', version: t.version }), 409, 'stale')
    expect((await getSuggestion(ana, s.id)).status).toBe('open') // the failed save closed nothing
    // Ana (who asked, so she is in the conversation) rejects it: nothing changes and the conversation hears about it.
    // Someone outside the conversation could reject it too; the agent then reads the status (GET /description-suggestions).
    expect((await rejectSuggestion(ana, s.id, { note: 'Ja està bé' })).status).toBe('rejected')
    expect((await getTask(ana, t.id)).description).toBe(edited.description)
    expect((await listMessages(ana, req.threadId)).map(m => m.body).at(-1)).toBe('He rebutjat el suggeriment per a la descripció: no s\'ha canviat res.\n\nJa està bé')
  })

  it('one open suggestion per author; replaced and expired ones close; agents that cannot see a task cannot be asked', async () => {
    const { admin, ana, agent, area, p, t } = await setup()
    const first = await suggestDescription(agent, { resource: { type: 'project', id: p.id }, body: 'A', baseVersion: p.version })
    const second = await suggestDescription(agent, { resource: { type: 'project', id: p.id }, body: 'B', baseVersion: p.version })
    expect((await getSuggestion(ana, first.id)).status).toBe('replaced')
    expect((await listSuggestions(ana, { resourceType: 'project', resourceId: p.id })).map(x => x.body)).toEqual(['B'])
    expect((await getProject(ana, p.id)).openSuggestions).toBe(1)
    // After 7 days it is expired and cannot be accepted.
    const later = new Date(Date.now() + 8 * 86_400_000)
    expect((await getSuggestion(ana, second.id, later)).status).toBe('expired')
    await expectFail(acceptSuggestion(ana, second.id, { description: 'B', version: p.version }, later), 409, 'suggestion_closed')
    expect(await listSuggestions(ana, { resourceType: 'project', resourceId: p.id }, later)).toEqual([])

    // A task in a personal area: no agent sees it, so none can be asked; nor can anyone else see its suggestions.
    const personal = (await listAreas(ana)).find(x => x.kind === 'personal')!
    const own = await createProject(ana, { areaId: personal.id, name: 'Diari' })
    const mine = await createTask(ana, own.id, { title: 'Privat' })
    await expectFail(requestDescription(ana, { resource: { type: 'task', id: mine.id }, agentId: agent.userId, instruction: 'x' }), 400, 'agent_cannot_see_resource')
    await expectFail(suggestDescription(agent, { resource: { type: 'task', id: mine.id }, body: 'x', baseVersion: 1 }), 404)
    // A members-only area the agent is not in; an inactive agent.
    const closed = await createArea(admin, { name: 'Direcció', visibility: 'members' })
    const secret = await createProject(admin, { areaId: closed.id, name: 'Confidencial' })
    await expectFail(requestDescription(admin, { resource: { type: 'project', id: secret.id }, agentId: agent.userId, instruction: 'x' }), 400, 'agent_cannot_see_resource')
    await expectFail(listSuggestions(ana, { resourceType: 'project', resourceId: secret.id }), 404)
    await updateAgent(admin, agent.userId, { active: false })
    await expectFail(requestDescription(ana, { resource: { type: 'task', id: t.id }, agentId: agent.userId, instruction: 'x' }), 409, 'agent_inactive')
    expect(area).toBeTruthy()
  })
})

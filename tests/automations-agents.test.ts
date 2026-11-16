// v0.9.0 OR-6 (automatitzacions): agents read rules and propose them; who could create a rule approves it and becomes
// its creator. The executor calls the same service the route calls (the HTTP executor is covered in proposals tests).
import { beforeEach, describe, expect, it } from 'vitest'
import { needsApproval } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createAgent } from '../server/services/agents'
import { createArea, setAreaMember } from '../server/services/areas'
import { createRule, getRule, listRules, listRuns, setRuleStatus, testRule } from '../server/services/automations/rules'
import type { RuleInputT } from '../server/services/automations/schemas'
import { createProject } from '../server/services/projects'
import { approveProposal, createProposal, getProposal, listProposals, type Executor } from '../server/services/proposals'
import { toolsFor } from '../server/mcp/tools'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana') // owner of Web
  const bru = await makeUser('member', 'Bru') // sees Web, not its owner
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  const bot = await createAgent(admin, { name: 'Ajudant', scope: 'write', expiresInDays: null })
  for (const id of [ana.userId, bru.userId, bot.agent.id]) await setAreaMember(admin, area.id, id, true)
  const web = await createProject(admin, { areaId: area.id, name: 'Web', ownerId: ana.userId })
  const agent: Actor = { ...(await loadActor(bot.agent.id)), tokenId: bot.id, scope: 'write' }
  return { admin, ana, bru, web, agent }
}

const ruleBody = (projectId: string): RuleInputT => ({
  name: 'Sol·licitud nova → avisa el responsable', scope: 'project', projectId,
  trigger: { type: 'task.status_changed', params: {} }, conditions: [{ field: 'data.to', op: 'in', values: ['blocked'] }],
  actions: [{ kind: 'notify', userIds: [], roles: ['project_owner'], text: 'Bloquejada: {data.title}' }],
})
const executor: Executor = async (op, _c, ctx) => {
  if (op.operation === 'createAutomation') return { ok: true, response: await createRule(ctx.actor, op.body as RuleInputT) }
  if (op.operation === 'enableAutomation') return { ok: true, response: await setRuleStatus(ctx.actor, op.params!.id as string, (op.body as { version: number }).version, 'enabled') }
  return { ok: false, httpStatus: 400, code: 'unexpected' }
}

describe('agents and automations (automatitzacions OR-6)', () => {
  it('agents propose creating, editing and enabling rules; disabling and archiving are for people', async () => {
    const { ana, web, agent } = await setup()
    for (const op of ['createAutomation', 'updateAutomation', 'enableAutomation'] as const) {
      expect(needsApproval(routes[op], agent, {}), op).toBe(true)
      expect(needsApproval(routes[op], ana, {}), op).toBe(false)
    }
    expect((routes.disableAutomation as { personOnly?: boolean }).personOnly).toBe(true)
    expect((routes.archiveAutomation as { personOnly?: boolean }).personOnly).toBe(true)
    // The service itself never lets an agent manage a rule, whatever the route.
    await expectFail(createRule(agent, ruleBody(web.id)), 403, 'agent_not_allowed')
  })

  it('a proposed project rule: the project owner approves it, becomes its creator, and it is born disabled', async () => {
    const { admin, ana, bru, web, agent } = await setup()
    const p = await createProposal(agent, { title: 'Avisar de les bloquejades', reason: 'Ho demana l\'equip', operations: [{ operation: 'createAutomation', body: ruleBody(web.id) }] })
    expect(p).toMatchObject({ status: 'pending', required: ['automation'], projectId: web.id })
    // Who could create that rule sees it and may approve: the owner and admins; not another member.
    expect((await getProposal(ana, p.id)).canApprove).toBe(true)
    expect((await getProposal(admin, p.id)).canApprove).toBe(true)
    expect((await listProposals(bru, { mine: 'to_approve' })).map(x => x.id)).toEqual([])
    await expectFail(approveProposal(bru, p.id, { version: p.version }, executor), 404)
    const done = await approveProposal(ana, p.id, { version: p.version }, executor)
    expect(done).toMatchObject({ status: 'approved', decidedBy: ana.userId })
    const [rule] = await listRules(ana, { projectId: web.id })
    expect(rule).toMatchObject({ status: 'disabled', createdBy: ana.userId, name: 'Sol·licitud nova → avisa el responsable' })
    // Enabling it is a proposal of its own.
    const p2 = await createProposal(agent, { title: 'Activar-la', reason: 'Provada', operations: [{ operation: 'enableAutomation', params: { id: rule!.id }, body: { version: rule!.version } }] })
    expect(p2).toMatchObject({ required: ['automation'], projectId: web.id })
    await approveProposal(ana, p2.id, { version: p2.version }, executor)
    expect(await getRule(ana, rule!.id)).toMatchObject({ status: 'enabled' })
  })

  it('a proposed installation rule: only admins may approve it', async () => {
    const { admin, ana, agent } = await setup()
    const p = await createProposal(agent, { title: 'Global', reason: 'r', operations: [{ operation: 'createAutomation', body: { ...ruleBody(''), scope: 'installation', projectId: null } }] })
    expect(p).toMatchObject({ required: ['automation'], projectId: null })
    expect((await getProposal(admin, p.id)).canApprove).toBe(true)
    expect((await listProposals(ana, { mine: 'to_approve' })).map(x => x.id)).toEqual([])
    await approveProposal(admin, p.id, { version: p.version }, executor)
    expect((await listRules(admin)).map(r => [r.scope, r.createdBy, r.status])).toEqual([['installation', admin.userId, 'disabled']])
  })

  it('agents read the rules of the projects they see (never installation ones), their log and the dry run; MCP tools', async () => {
    const { admin, ana, web, agent } = await setup()
    const mine = await createRule(ana, ruleBody(web.id))
    await createRule(admin, { ...ruleBody(web.id), scope: 'installation', projectId: null })
    const hidden = await createProject(admin, { areaId: (await createArea(admin, { name: 'Privada', visibility: 'members' })).id, name: 'Secret', ownerId: admin.userId })
    await createRule(admin, ruleBody(hidden.id))
    expect((await listRules(agent)).map(r => r.id)).toEqual([mine.id])
    expect(await listRuns(agent, mine.id)).toEqual([])
    expect((await testRule(agent, mine.id)).source).toBe('sample')
    const tools = toolsFor(agent, new Set(['Automations'])).map(t => t.name).sort()
    expect(tools).toEqual(['automationCatalog', 'createAutomation', 'enableAutomation', 'getAutomation', 'listAutomationRuns', 'listAutomations', 'listWebhooks', 'testAutomation', 'updateAutomation'])
    // Not in the default groups: an agent turns them on explicitly.
    expect(toolsFor(agent, (await import('../server/mcp/tools')).DEFAULT_TOOLSETS).some(t => t.contract.tag === 'Automations')).toBe(false)
  })
})

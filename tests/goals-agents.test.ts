// v0.11.0 OR-5 (quick-list-goals 06): assistants and agents, goal notices, goal events for installation rules, MCP
// groups and the personal export.
import { and, eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { automationEvents, automationRules, notifications } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createAgent } from '../server/services/agents'
import { catalog } from '../server/services/automations/catalog'
import { createRule, getRule, setRuleStatus } from '../server/services/automations/rules'
import { runAutomations } from '../server/services/automations/runner'
import type { RuleInputT } from '../server/services/automations/schemas'
import { dataExport } from '../server/services/export-data'
import { closeGoal, countGoal, createGoal, getGoal, setGoalDone } from '../server/services/goals/goals'
import { runGoalNotices } from '../server/services/goals/notices'
import { toolsFor, parseToolsets } from '../server/mcp/tools'
import { createItem, getQuickList } from '../server/services/quick-list/items'
import { quickListCsv, quickListExport } from '../server/services/quick-list/export'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)
const local = (day: string, hm: string) => new Date(`${day}T${hm}:00+01:00`)

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const bru = await makeUser('member', 'Bru')
  const bot = await createAgent(admin, { name: 'Ajudant', scope: 'write', expiresInDays: null })
  const agent: Actor = { ...(await loadActor(bot.agent.id)), tokenId: bot.id, scope: 'write' }
  return { admin, ana, bru, agent }
}
const notices = async (userId: string, kind: string) => (await getDb().select().from(notifications).where(and(eq(notifications.userId, userId), eq(notifications.kind, kind as never)))).map(n => n.title).sort()

describe('quick list and goals for assistants, agents and automations (quick-list-goals OR-5)', () => {
  it('an assistant works my list as me; a company agent never reaches it but works company goals, without closing them', async () => {
    const { admin, ana, agent } = await setup()
    const assistant: Actor = { ...ana, tokenId: 't', scope: 'write', oauth: { grantId: 'g', clientName: 'Claude' } }
    await createItem(assistant, { title: 'Trucar al gestor', day: '2026-11-17' })
    expect((await getQuickList(ana, local('2026-11-17', '12:00'))).days[0]!.items.map(i => i.title)).toEqual(['Trucar al gestor'])
    await expectFail(getQuickList(agent), 403, 'agent_not_allowed')
    const goal = await createGoal(agent, { scope: 'company', period: 'month', startsOn: '2026-11-01', title: 'Tres clients', measure: 'counter', target: 3, ownerId: ana.userId })
    expect((await countGoal(assistant, goal.id, { delta: 1 })).count).toBe(1)
    expect((await countGoal(agent, goal.id, { delta: 1 })).count).toBe(2)
    await expectFail(closeGoal(agent, goal.id, { outcome: 'partial', version: 3 }), 403, 'agent_not_allowed')
    // MCP: QuickList and Goals are their own groups, not in the defaults.
    expect(toolsFor(ana, parseToolsets(undefined)).some(t => t.name.includes('QuickItem') || t.name.includes('Goal'))).toBe(false)
    const names = toolsFor({ ...ana, tokenId: 't', scope: 'write' }, parseToolsets('QuickList,Goals')).map(t => t.name)
    expect(names).toEqual(expect.arrayContaining(['getQuickList', 'createQuickItem', 'listGoals', 'countGoal', 'closeGoal']))
    expect(toolsFor(agent, parseToolsets('Goals')).map(t => t.name)).not.toContain('closeGoal') // people only
    expect(admin).toBeTruthy()
  })

  it('«to close» notifies the owner once, from 08:00 the next morning; closing a company goal tells the rest of the team', async () => {
    const { admin, ana, bru } = await setup()
    const week = await createGoal(ana, { scope: 'company', period: 'week', startsOn: '2026-11-09', title: 'Formació', measure: 'binary' })
    await createGoal(bru, { scope: 'personal', period: 'week', startsOn: '2026-11-09', title: 'Llegir', measure: 'binary' })
    await createGoal(ana, { scope: 'company', period: 'week', startsOn: '2026-11-16', title: 'Encara no', measure: 'binary' })
    expect(await runGoalNotices(local('2026-11-16', '07:30'))).toBe(0)
    expect(await runGoalNotices(local('2026-11-16', '08:05'))).toBe(2)
    expect(await runGoalNotices(local('2026-11-16', '09:00'))).toBe(0)
    expect(await notices(ana.userId, 'goal_to_close')).toEqual(['Formació'])
    expect(await notices(bru.userId, 'goal_to_close')).toEqual(['Llegir'])
    await closeGoal(ana, week.id, { outcome: 'partial', version: week.version })
    expect(await notices(bru.userId, 'goal_closed')).toEqual(['Formació (parcial)'])
    expect(await notices(admin.userId, 'goal_closed')).toEqual(['Formació (parcial)'])
    expect(await notices(ana.userId, 'goal_closed')).toEqual([])
    // Closing a personal goal tells nobody.
    const mine = await createGoal(bru, { scope: 'personal', period: 'month', startsOn: '2026-11-01', title: 'Meu', measure: 'binary' })
    await closeGoal(bru, mine.id, { outcome: 'achieved', version: mine.version })
    expect((await getDb().select().from(notifications).where(eq(notifications.kind, 'goal_closed'))).length).toBe(2)
  })

  it('company goals fire «target reached» once and «closed» for installation rules; personal goals never fire', async () => {
    const { admin, ana } = await setup()
    expect(catalog().events.filter(e => e.type.startsWith('goal.')).map(e => [e.type, e.installationOnly, e.roles])).toEqual([
      ['goal.target_reached', true, ['goal_owner', 'actor']], ['goal.closed', true, ['goal_owner', 'actor']],
    ])
    const r = await createRule(admin, { name: 'R', scope: 'installation', conditions: [{ field: 'data.outcome', op: 'in', values: ['partial', 'missed'] }], trigger: { type: 'goal.closed' }, actions: [{ kind: 'notify', roles: ['goal_owner'], userIds: [admin.userId], text: 'Objectiu tancat: {data.title} ({data.outcome}, {data.period}) de {owner.name}' }] } as RuleInputT)
    await setRuleStatus(admin, r.id, (await getRule(admin, r.id)).version, 'enabled')
    await getDb().update(automationRules).set({ updatedAt: new Date('2026-01-01T00:00:00Z') }).where(eq(automationRules.id, r.id))
    const g = await createGoal(admin, { scope: 'company', period: 'month', startsOn: '2026-11-01', title: 'Tres clients', description: 'Secret intern', measure: 'counter', target: 2, ownerId: ana.userId })
    await countGoal(ana, g.id, { delta: 2 })
    await countGoal(ana, g.id, { delta: -1 })
    await countGoal(ana, g.id, { delta: 1 })
    const p = await createGoal(ana, { scope: 'personal', period: 'month', startsOn: '2026-11-01', title: 'Privat', measure: 'binary' })
    await setGoalDone(ana, p.id, true)
    await closeGoal(ana, p.id, { outcome: 'achieved', version: (await getGoal(ana, p.id)).version })
    await closeGoal(ana, g.id, { outcome: 'partial', version: (await getGoal(ana, g.id)).version })
    const events = await getDb().select().from(automationEvents)
    const goalEvents = events.filter(e => e.type.startsWith('goal.'))
    expect(goalEvents.map(e => e.type).sort()).toEqual(['goal.closed', 'goal.target_reached'])
    expect(JSON.stringify(goalEvents)).not.toContain('Secret intern')
    expect(JSON.stringify(goalEvents)).not.toContain('Privat')
    expect(goalEvents.find(e => e.type === 'goal.closed')!.data).toMatchObject({ goalId: g.id, title: 'Tres clients', outcome: 'partial', ownerId: ana.userId, period: 'month' })
    await runAutomations()
    const text = 'Objectiu tancat: Tres clients (parcial, mes) de Ana'
    expect(await notices(ana.userId, 'automation')).toEqual([text])
    expect(await notices(admin.userId, 'automation')).toEqual([text])
  })

  it('the personal export carries only my own list, series and personal goals; nobody else\'s export has them', async () => {
    const { admin, ana, agent } = await setup()
    await createItem(ana, { title: 'Comprar tòner', note: '=SUM(A1)' })
    await createItem(ana, { title: 'Correus', day: '2026-11-16', repeat: { freq: 'daily', interval: 1 } })
    await createGoal(ana, { scope: 'personal', period: 'month', startsOn: '2026-11-01', title: 'Llegir', measure: 'binary' })
    await createGoal(admin, { scope: 'company', period: 'month', startsOn: '2026-11-01', title: 'Empresa', measure: 'binary' })
    const doc = await quickListExport(ana)
    expect(doc).toMatchObject({ format: 'whitespring-quick-list', version: 1 })
    expect(doc.items.map(i => i.title).sort()).toEqual(['Comprar tòner', 'Correus'])
    expect(doc.series.map(s => s.title)).toEqual(['Correus'])
    expect(doc.goals.map(g => g.title)).toEqual(['Llegir'])
    const csv = await quickListCsv(ana)
    expect(csv).toContain('Comprar tòner')
    expect(csv).toContain('\'=SUM(A1)') // formulas neutralised
    expect((await quickListExport(admin)).items).toEqual([])
    expect(JSON.stringify(await dataExport(admin))).not.toContain('Comprar tòner')
    await expectFail(quickListExport(agent), 403, 'agent_not_allowed')
  })
})

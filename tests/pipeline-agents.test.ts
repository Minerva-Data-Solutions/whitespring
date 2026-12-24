// v0.10.0 OR-5 (clients-pipeline 06): agents work the pipeline directly except amounts (finance proposals), and the
// five client events drive installation rules.
import { and, eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { isOutward, needsApprovalFor } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { automationEvents, automationRules, notifications } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createAgent } from '../server/services/agents'
import { catalog } from '../server/services/automations/catalog'
import { createRule, getRule, setRuleStatus } from '../server/services/automations/rules'
import { runAutomations } from '../server/services/automations/runner'
import { runDueRules } from '../server/services/automations/schedule'
import type { RuleInputT } from '../server/services/automations/schemas'
import { createArea } from '../server/services/areas'
import { saveClient } from '../server/services/clients'
import { createProject } from '../server/services/projects'
import { approveProposal, createProposal, type Executor } from '../server/services/proposals'
import { createActivity } from '../server/services/pipeline/activities'
import { moveStage, updateSales } from '../server/services/pipeline/board'
import { completeStep, createStep } from '../server/services/pipeline/next-steps'
import { createPlanned, listPlanned, losePlanned, sendPlanned, updatePlanned } from '../server/services/pipeline/planned-projects'
import { exampleTemplate } from '../server/services/templates/example'
import { createTemplate } from '../server/services/templates/templates'
import { fromZoned } from '../shared/utils/tz'
import { makeUser, resetDb } from './helpers'

beforeEach(resetDb)
const local = (date: string, hm: string) => fromZoned(date, Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3)), 'Europe/Andorra')

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const bot = await createAgent(admin, { name: 'Ajudant', scope: 'write', expiresInDays: null })
  const agent: Actor = { ...(await loadActor(bot.agent.id)), tokenId: bot.id, scope: 'write' }
  const acme = await saveClient(ana, { name: 'Acme', locale: 'ca', status: 'active' })
  await updateSales(ana, acme.id, { salesOwnerId: ana.userId, version: 1 })
  return { admin, ana, agent, acme }
}
async function installationRule(admin: Actor, input: Partial<RuleInputT> & Pick<RuleInputT, 'trigger' | 'actions'>) {
  const r = await createRule(admin, { name: 'R', scope: 'installation', conditions: [], ...input } as RuleInputT)
  await setRuleStatus(admin, r.id, (await getRule(admin, r.id)).version, 'enabled')
  await getDb().update(automationRules).set({ updatedAt: new Date('2026-01-01T00:00:00Z') }).where(eq(automationRules.id, r.id))
  return r
}
const automationNotices = async (userId: string) => (await getDb().select().from(notifications).where(and(eq(notifications.userId, userId), eq(notifications.kind, 'automation')))).map(n => n.title).sort()

describe('pipeline for agents and automations (clients-pipeline OR-5)', () => {
  it('agents act directly except amounts: setting one, or winning a planned project that has one, is a finance proposal', async () => {
    const { admin, ana, agent, acme } = await setup()
    const call = await createActivity(agent, acme.id, { kind: 'call', body: 'Volen pressupost' })
    expect(call.authorKind).toBe('agent')
    const step = await createStep(agent, acme.id, { title: 'Enviar pressupost', dueDate: '2026-11-20' })
    expect(step.assigneeId).toBe(ana.userId) // the sales owner, never the agent
    const plain = await createPlanned(agent, acme.id, { name: 'Web', estimatedMinutes: 600 })
    expect(await needsApprovalFor(routes.createPlannedProject, agent, {}, { name: 'x' })).toBe(false)
    expect(await needsApprovalFor(routes.createPlannedProject, agent, {}, { name: 'x', estimatedAmount: '10' })).toBe(true)
    expect(await needsApprovalFor(routes.updatePlannedProject, agent, {}, { version: 1, estimatedAmount: null })).toBe(true)
    expect(await needsApprovalFor(routes.winPlannedProject, agent, { id: plain.id }, { version: 1 })).toBe(false)
    expect(await needsApprovalFor(routes.winPlannedProject, ana, { id: plain.id }, { version: 1 })).toBe(false)
    const priced = await createPlanned(admin, acme.id, { name: 'Botiga', estimatedAmount: '1000' })
    expect(await needsApprovalFor(routes.winPlannedProject, agent, { id: priced.id }, { version: 1 })).toBe(true)
    expect(await needsApprovalFor(routes.winPlannedProject, ana, { id: priced.id }, { version: 1 })).toBe(false) // people: the service decides
    expect(await isOutward(routes.winPlannedProject, agent, { id: 'not-a-uuid' }, {})).toBe(false)
    // the agent proposes the amount; a person with the finance permission approves and it runs as them
    const p = await createProposal(agent, { title: 'Import de la web', reason: 'Del correu del client', operations: [{ operation: 'updatePlannedProject', params: { id: plain.id }, body: { version: plain.version, estimatedAmount: '2500' } }] })
    expect(p.required).toEqual(['finance'])
    const exec: Executor = async (op, _c, ctx) => ({ ok: true, response: await updatePlanned(ctx.actor, String(op.params!.id), op.body as never) })
    await approveProposal(admin, p.id, { version: p.version }, exec)
    expect((await listPlanned(admin, acme.id)).find(x => x.id === plain.id)!.estimatedAmount).toBe('2500.00')
    const win = await createProposal(agent, { title: 'Guanyada', reason: 'El client ha dit que sí', operations: [{ operation: 'winPlannedProject', params: { id: priced.id }, body: { version: priced.version, areaId: '00000000-0000-4000-8000-000000000000' } }] })
    expect(win.required).toEqual(['finance'])
  })

  it('v0.37.0: winning an offer whose service has prices is a finance proposal; also accepting its quote needs accounting too', async () => {
    const { admin, agent, acme } = await setup()
    const priced = await createTemplate(admin, { ...exampleTemplate(), name: 'Formació amb preu', agreedAmount: '1200' })
    const offer = await createPlanned(admin, acme.id, { name: 'Curs', templateId: priced.id })
    expect(await needsApprovalFor(routes.winPlannedProject, agent, { id: offer.id }, { version: 1, startDate: '2027-01-04' })).toBe(true)
    const win = await createProposal(agent, { title: 'Guanyada', reason: 'Sí', operations: [{ operation: 'winPlannedProject', params: { id: offer.id }, body: { version: offer.version, areaId: '00000000-0000-4000-8000-000000000000', startDate: '2027-01-04' } }] })
    expect(win.required).toEqual(['finance'])
    const both = await createProposal(agent, { title: 'Guanyada i acceptada', reason: 'Sí', operations: [{ operation: 'winPlannedProject', params: { id: offer.id }, body: { version: offer.version, areaId: '00000000-0000-4000-8000-000000000000', startDate: '2027-01-04', acceptQuote: { id: '00000000-0000-4000-8000-000000000001', version: 1 } } }] })
    expect(both.required).toEqual(['accounting', 'finance'])
  })

  it('«client lost → notify»: an installation rule on client.stage_changed, with the sales owner and readable values', async () => {
    const { admin, ana, agent, acme } = await setup()
    await installationRule(admin, {
      trigger: { type: 'client.stage_changed' }, conditions: [{ field: 'data.to', op: 'in', values: ['lost'] }],
      actions: [{ kind: 'notify', roles: ['sales_owner'], userIds: [admin.userId], text: 'Client perdut: {client.name} ({data.lostReason}, de {data.from}) per {actor.name}, de {owner.name}' }],
    } as never)
    await moveStage(agent, acme.id, { stage: 'talking', version: 2 })
    await moveStage(agent, acme.id, { stage: 'lost', lostReason: 'price', version: 3 })
    await runAutomations()
    const text = 'Client perdut: Acme (Preu, de En conversa) per Ajudant, de Ana'
    expect(await automationNotices(admin.userId)).toEqual([text])
    expect(await automationNotices(ana.userId)).toEqual([text])
  })

  it('client events carry ids, names and states only: never amounts or what was written', async () => {
    const { admin, ana, acme } = await setup()
    const area = await createArea(admin, { name: 'Estudi', visibility: 'all_internal' })
    await createActivity(ana, acme.id, { kind: 'meeting', subject: 'Secret', body: 'Pressupost confidencial' })
    const pl = await createPlanned(admin, acme.id, { name: 'Botiga', estimatedAmount: '4321' })
    const sent = await sendPlanned(ana, pl.id, { version: pl.version })
    await losePlanned(ana, sent.id, { version: sent.version, lostReason: 'timing' })
    const s = await createStep(ana, acme.id, { title: 'Trucar', dueDate: '2026-11-20' })
    await completeStep(ana, s.id, { version: s.version, note: 'Nota privada' })
    void area
    const events = await getDb().select().from(automationEvents)
    expect(events.map(e => e.type).sort()).toEqual(['client.activity_logged', 'client.activity_logged', 'planned_project.status_changed', 'planned_project.status_changed'])
    expect(events.every(e => e.clientId === acme.id && e.projectId === null)).toBe(true)
    const all = JSON.stringify(events)
    for (const secret of ['Secret', 'confidencial', '4321', 'Nota privada']) expect(all).not.toContain(secret)
    expect(events.find(e => e.data.to === 'lost')!.data).toMatchObject({ name: 'Botiga', clientName: 'Acme', from: 'sent', to: 'lost', lostReason: 'timing' })
  })

  it('next steps due and overdue fire once per step and date at 08:00; client events are for installation rules only', async () => {
    const { admin, ana, acme } = await setup()
    const area = await createArea(admin, { name: 'Estudi', visibility: 'all_internal' })
    const web = await createProject(admin, { areaId: area.id, name: 'Web', clientId: acme.id })
    await installationRule(admin, { trigger: { type: 'client.next_step_due', params: { days: 1 } }, actions: [{ kind: 'notify', roles: ['task_assignee'], userIds: [], text: 'Demà: {data.title} amb {client.name} ({assignee.name})' }] } as never)
    await installationRule(admin, { trigger: { type: 'client.next_step_overdue' }, actions: [{ kind: 'notify', roles: ['sales_owner'], userIds: [], text: 'Endarrerit: {data.title}' }] } as never)
    await createStep(ana, acme.id, { title: 'Proposta', dueDate: '2026-11-17' })
    await createStep(ana, acme.id, { title: 'Ahir', dueDate: '2026-11-15' })
    expect(await runDueRules(local('2026-11-16', '07:59'))).toBe(0)
    expect(await runDueRules(local('2026-11-16', '08:00'))).toBe(2)
    expect(await runDueRules(local('2026-11-16', '09:00'))).toBe(0)
    await runAutomations()
    expect(await automationNotices(ana.userId)).toEqual(['Demà: Proposta amb Acme (Ana)', 'Endarrerit: Ahir'])
    const bad = (input: Partial<RuleInputT>) => createRule(admin, { name: 'x', scope: 'installation', conditions: [], actions: [{ kind: 'notify', userIds: [admin.userId], roles: [], text: 'x' }], trigger: { type: 'client.stage_changed' }, ...input } as RuleInputT).then(() => null, e => JSON.stringify(e.data))
    expect(await bad({ scope: 'project', projectId: web.id } as never)).toContain('installation_only')
    expect(await bad({ actions: [{ kind: 'notify', roles: ['project_owner'], userIds: [], text: 'x' }] } as never)).toContain('role_not_for_event:project_owner')
    expect(await bad({ actions: [{ kind: 'task.create', title: 'x' }] } as never)).toContain('actions.0.projectId')
    expect(await bad({ trigger: { type: 'task.created' }, actions: [{ kind: 'notify', roles: ['sales_owner'], userIds: [], text: 'x' }] } as never)).toContain('role_not_for_event:sales_owner')
    const cat = catalog().events.find(e => e.type === 'client.next_step_due')!
    expect(cat).toMatchObject({ group: 'clients', installationOnly: true, params: 'days', roles: ['task_assignee', 'sales_owner', 'actor'] })
  })
})

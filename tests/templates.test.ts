// v0.23.0 project-templates OR-1: templates private until shared, managed by their creator or an admin, amounts only
// with the finance permission (product/specs/project-templates.md, behaviors 1–2).
import { and, asc, eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { needsApproval } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, automationRules, budgetRevisions, clientAccounts, plannedProjects, hourBankTerms, internalMemberships, milestones, projectHourlyRates, projects, projectTemplates, tasks, workAreas } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
import { createArea, setAreaMember } from '../server/services/areas'
import { createRule } from '../server/services/automations/rules'
import { createProject, saveMilestone } from '../server/services/projects'
import { createTask } from '../server/services/tasks'
import { saveAsTemplate } from '../server/services/templates/snapshot'
import { instantiateTemplate, templateHasAmounts } from '../server/services/templates/instantiate'
import { addHoliday, setSchedule } from '../server/services/capacity/availability'
import { createAgent } from '../server/services/agents'
import { isOutward } from '../server/contracts/authorize'
import { archiveTemplate, createTemplate, getTemplate, listTemplates, setTemplateShared, updateTemplate, type TemplateInput } from '../server/services/templates/templates'
import { saveClient } from '../server/services/clients'
import { setCompanyPrice } from '../server/services/prices'
import { createPlanned, winPlanned } from '../server/services/pipeline/planned-projects'
import { expectFail, makeUser, priceVersion, resetDb } from './helpers'

beforeEach(resetDb)

const WEB: TemplateInput = {
  name: 'Web corporativa', description: 'Disseny i desenvolupament d\'un web', contractType: 'fixed_price', budgetMinutes: 2400,
  roles: ['Disseny', 'Desenvolupament'],
  milestones: [{ key: 'm1', title: 'Disseny aprovat', offsetDays: 14 }, { key: 'm2', title: 'Llançament', offsetDays: 42 }],
  tasks: [
    { key: 't1', title: 'Wireframes', milestoneKey: 'm1', role: 'Disseny', estimateMinutes: 600, dueOffsetDays: 7, priority: 'high' },
    { key: 't2', title: 'Revisió amb el client', parentKey: 't1', role: 'Disseny', dueOffsetDays: 10 },
    { key: 't3', title: 'Maquetació', milestoneKey: 'm2', role: 'Desenvolupament', estimateMinutes: 1200, dueOffsetDays: 35 },
  ],
  automations: [{ name: 'Tasca bloquejada', rule: { trigger: { type: 'task.status_changed', params: {} }, conditions: [], actions: [{ kind: 'notify', roles: ['project_owner'], text: 'Tasca bloquejada' }] } as never }],
}

async function team() {
  const admin = await makeUser('admin', 'Admin')
  const mia = await makeUser('member', 'Mia')
  const bo = await makeUser('member', 'Bo')
  await getDb().update(internalMemberships).set({ canViewFinance: true }).where(eq(internalMemberships.userId, mia.userId))
  return { admin, mia: await loadActor(mia.userId), bo }
}

describe('OR-1 templates: private until shared', () => {
  it('a new template is only its creator\'s; shared, the whole team sees it but only its creator or an admin manages it', async () => {
    const { admin, mia, bo } = await team()
    const t = await createTemplate(mia, { ...WEB, agreedAmount: '4500.00' })
    expect(t).toMatchObject({ name: 'Web corporativa', shared: false, mine: true, canManage: true, agreedAmount: '4500.00', roles: ['Disseny', 'Desenvolupament'] })
    expect(t.tasks.map(x => [x.key, x.parentKey, x.role])).toEqual([['t1', null, 'Disseny'], ['t2', 't1', 'Disseny'], ['t3', null, 'Desenvolupament']])
    await expectFail(getTemplate(bo, t.id), 404)
    await expectFail(getTemplate(admin, t.id), 404) // private means private, admins included
    expect(await listTemplates(bo)).toEqual([])
    const shared = await setTemplateShared(mia, t.id, true)
    expect(shared.shared).toBe(true)
    expect((await listTemplates(bo)).map(x => [x.name, x.mine, x.canManage, x.tasks, x.milestones])).toEqual([['Web corporativa', false, false, 3, 2]])
    await expectFail(updateTemplate(bo, t.id, { ...WEB, version: shared.version }), 403, 'forbidden')
    await expectFail(setTemplateShared(bo, t.id, false), 403, 'forbidden')
    const byAdmin = await updateTemplate(admin, t.id, { ...WEB, name: 'Web corporativa v2', version: shared.version })
    expect(byAdmin.name).toBe('Web corporativa v2')
    await expectFail(updateTemplate(mia, t.id, { ...WEB, version: shared.version }), 409, 'stale')
    const actions = (await getDb().select({ a: auditEvents.action }).from(auditEvents).where(eq(auditEvents.resourceId, t.id))).map(r => r.a)
    expect(actions).toEqual(['template.create', 'template.share', 'template.update'])
  })

  it('amounts only with the finance permission: never shown, never saved, kept when someone without it edits', async () => {
    const { mia, bo } = await team()
    const t = await createTemplate(mia, { ...WEB, agreedAmount: '4500.00', hourlyAmount: '65.00', hourBank: { includedMinutes: 600, monthlyFee: '600.00' } })
    await setTemplateShared(mia, t.id, true)
    const seen = await getTemplate(bo, t.id)
    expect('agreedAmount' in seen).toBe(false)
    expect('hourlyAmount' in seen).toBe(false)
    expect(seen.hourBank).toEqual({ includedMinutes: 600 })
    await expectFail(createTemplate(bo, { ...WEB, agreedAmount: '100.00' }), 403, 'finance_forbidden')
    const own = await createTemplate(bo, WEB) // without amounts: none, never 0
    const [row] = await getDb().select().from(projectTemplates).where(eq(projectTemplates.id, own.id))
    expect(row).toMatchObject({ agreedAmount: null, hourlyAmount: null })
    // Bo cannot manage Mia's, but an admin without finance editing would keep the amounts: here Mia edits without them.
    const kept = await updateTemplate(mia, t.id, { ...WEB, version: seen.version })
    expect(kept).toMatchObject({ agreedAmount: '4500.00', hourlyAmount: '65.00' })
  })

  it('the structure is checked: unique keys, one level of subtasks, existing milestones and roles; size limits', async () => {
    const { mia } = await team()
    await expectFail(createTemplate(mia, { ...WEB, tasks: [...WEB.tasks!, { key: 't4', title: 'Nét', parentKey: 't2' }] }), 400, 'validation_error')
    await expectFail(createTemplate(mia, { ...WEB, tasks: [{ key: 't1', title: 'A', role: 'Màrqueting' }] }), 400, 'validation_error')
    await expectFail(createTemplate(mia, { ...WEB, tasks: [{ key: 't1', title: 'A', milestoneKey: 'mX' }] }), 400, 'validation_error')
    await expectFail(createTemplate(mia, { ...WEB, tasks: Array.from({ length: 201 }, (_, i) => ({ key: `k${i}`, title: 'x' })) }), 400, 'validation_error')
  })

  it('archived, out of the list and read-only; never deleted; clients never reach templates', async () => {
    const { mia } = await team()
    const t = await createTemplate(mia, WEB)
    const archived = await archiveTemplate(mia, t.id, true)
    expect(archived.archived).toBe(true)
    expect(await listTemplates(mia)).toEqual([])
    expect((await listTemplates(mia, { archived: true })).map(x => x.id)).toEqual([t.id])
    await expectFail(updateTemplate(mia, t.id, { ...WEB, version: archived.version }), 409, 'template_archived')
    const client = { ...mia, role: 'client' as const }
    await expectFail(listTemplates(client), 403)
  })

  it('agents create and use templates; amounts go through a proposal', () => {
    const agent = { userId: 'a', role: 'member' as const, kind: 'agent' as const, canViewFinance: true, canPublish: false, canEditOthersTime: false }
    expect(needsApproval(routes.createProjectTemplate, agent, WEB)).toBe(false)
    expect(needsApproval(routes.createProjectTemplate, agent, { ...WEB, agreedAmount: '1.00' })).toBe(true)
    expect(needsApproval(routes.updateProjectTemplate, agent, { ...WEB, hourBank: { includedMinutes: 60, monthlyFee: '10.00' } })).toBe(true)
  })
})

describe('OR-2 save a project as a template', () => {
  async function webAcme() {
    const { admin, mia, bo } = await team()
    const laia = await makeUser('member', 'Laia')
    const outsider = await makeUser('member', 'Pere')
    const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
    for (const u of [mia, bo, laia]) await setAreaMember(admin, area.id, u.userId, true)
    const p = await createProject(mia, { areaId: area.id, name: 'Web Acme', description: 'Web per a Acme', startDate: '2027-02-01', agreedAmount: '4500.00', budgetMinutes: 2400 })
    const m1 = await saveMilestone(mia, p.id, { title: 'Disseny aprovat', dueDate: '2027-02-15', position: 0 })
    const wire = await createTask(mia, p.id, { title: 'Wireframes', description: 'Pàgines clau de l\'Acme', assigneeId: laia.userId, milestoneId: m1.id, estimateMinutes: 600, dueDate: '2027-02-08', priority: 'high' })
    await createTask(mia, p.id, { title: 'Revisió amb el client', parentId: wire.id, assigneeId: laia.userId, dueDate: '2027-02-11' })
    await createTask(mia, p.id, { title: 'Maquetació', assigneeId: bo.userId, estimateMinutes: 1200 })
    await createTask(mia, p.id, { title: 'Idea descartada', status: 'cancelled' })
    await createRule(mia, { name: 'Avisa disseny', scope: 'project', projectId: p.id, trigger: { type: 'task.status_changed', params: {} }, conditions: [], actions: [{ kind: 'notify', userIds: [laia.userId], roles: ['project_owner'], text: 'Canvi a {data.title}' }] })
    await createRule(mia, { name: 'Avisa la Bo', scope: 'project', projectId: p.id, trigger: { type: 'task.created', params: {} }, conditions: [], actions: [{ kind: 'notify', userIds: [bo.userId], roles: [], text: 'Tasca nova' }] })
    return { admin, mia, bo, laia, outsider, area, p }
  }

  it('«Web Acme» becomes a private template: structure in days from the start, roles for people, nothing else', async () => {
    const { mia, bo, laia, p } = await webAcme()
    const t = await saveAsTemplate(mia, p.id, { name: 'Web corporativa', roles: { [laia.userId]: 'Disseny', [bo.userId]: null } })
    expect(t).toMatchObject({ name: 'Web corporativa', description: 'Web per a Acme', shared: false, mine: true, budgetMinutes: 2400, agreedAmount: '4500.00', contractType: 'fixed_price', currency: 'EUR' })
    expect(t.roles).toEqual(['Disseny'])
    expect(t.milestones).toEqual([{ key: 'm1', title: 'Disseny aprovat', offsetDays: 14, tone: null }])
    expect(t.tasks.map(x => [x.title, x.parentKey, x.milestoneKey, x.role, x.dueOffsetDays, x.estimateMinutes])).toEqual([
      ['Wireframes', null, 'm1', 'Disseny', 7, 600],
      ['Revisió amb el client', 't1', null, 'Disseny', 10, null],
      ['Maquetació', null, null, null, null, 1200],
    ])
    expect(t.tasks[0]!.description).toBe('Pàgines clau de l\'Acme')
    // People become roles; an action aimed at someone without a role is left out, and so is a rule with nothing left.
    expect(t.automations.map(a => [a.name, a.rule.actions])).toEqual([['Avisa disseny', [expect.objectContaining({ kind: 'notify', userIds: ['role:Disseny'], roles: ['project_owner'] })]]])
    expect(t.omitted).toEqual([{ automation: 'Avisa la Bo', reason: 'person_without_role' }])
    const [audit] = await getDb().select().from(auditEvents).where(eq(auditEvents.resourceId, t.id))
    expect(audit).toMatchObject({ action: 'template.create' })
    expect(JSON.stringify(t)).not.toContain(laia.userId)
    expect(JSON.stringify(t)).not.toContain(p.id)
  })

  it('a role per assignee by default (their name); without descriptions, budget or rules when left out', async () => {
    const { mia, p } = await webAcme()
    const t = await saveAsTemplate(mia, p.id, { name: 'Esquelet', include: { descriptions: false, budget: false, automations: false } })
    expect(t.roles.sort()).toEqual(['Bo', 'Laia'])
    expect(t.tasks.map(x => x.role)).toEqual(['Laia', 'Laia', 'Bo'])
    expect(t).toMatchObject({ description: null, budgetMinutes: null, agreedAmount: null, hourlyAmount: null, automations: [], omitted: [] })
    expect(t.tasks.every(x => x.description === null)).toBe(true)
  })

  it('amounts only with the finance permission; only projects the person sees', async () => {
    const { bo, outsider, p } = await webAcme()
    const t = await saveAsTemplate(bo, p.id, { name: 'Sense imports' })
    expect('agreedAmount' in t).toBe(false)
    expect(t.budgetMinutes).toBe(2400)
    const [row] = await getDb().select().from(projectTemplates).where(eq(projectTemplates.id, t.id))
    expect(row).toMatchObject({ agreedAmount: null, hourlyAmount: null })
    await expectFail(saveAsTemplate(outsider, p.id, { name: 'No' }), 404)
    const [own] = await getDb().select().from(workAreas).where(and(eq(workAreas.kind, 'personal'), eq(workAreas.ownerUserId, outsider.userId)))
    const personal = await createProject(outsider, { areaId: own!.id, name: 'Privat' })
    await expectFail(saveAsTemplate(bo, personal.id, { name: 'No' }), 404) // a personal area is invisible, admins too
  })

  it('agents save templates; copying amounts goes through a proposal', async () => {
    const { p } = await webAcme()
    const agent = { userId: 'a', role: 'member' as const, kind: 'agent' as const, canViewFinance: true, canPublish: false, canEditOthersTime: false }
    expect(needsApproval(routes.saveProjectAsTemplate, agent, { name: 'x', include: { budget: false } })).toBe(false)
    expect(needsApproval(routes.saveProjectAsTemplate, agent, { name: 'x' })).toBe(true)
    const { projectHasAmounts } = await import('../server/services/templates/snapshot')
    expect(await projectHasAmounts(p.id)).toBe(true)
  })
})

describe('OR-3 create a project from a template', () => {
  // Start Monday 2027-02-01; Mon–Fri schedule; 2027-02-15 (Monday) is a holiday.
  async function setup() {
    const { admin, mia, bo } = await team()
    const laia = await makeUser('member', 'Laia')
    const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
    for (const u of [mia, bo, laia]) await setAreaMember(admin, area.id, u.userId, true)
    await setSchedule(admin, { validFrom: '2026-01-01', minutes: [480, 480, 480, 480, 480, 0, 0] })
    await addHoliday(admin, { date: '2027-02-15', name: 'Festa' })
    const tpl = await createTemplate(mia, {
      ...WEB, currency: 'EUR', agreedAmount: '4500.00',
      tasks: [
        { key: 't1', title: 'Wireframes', milestoneKey: 'm1', role: 'Disseny', estimateMinutes: 600, dueOffsetDays: 7, priority: 'high', description: 'Pàgines clau' },
        { key: 't2', title: 'Revisió amb el client', parentKey: 't1', role: 'Disseny', dueOffsetDays: 12 },
        { key: 't3', title: 'Maquetació', milestoneKey: 'm2', role: 'Desenvolupament', estimateMinutes: 1200, dueOffsetDays: 35 },
      ],
      automations: [{ name: 'Avisa disseny', rule: { trigger: { type: 'task.status_changed', params: {} }, conditions: [], actions: [{ kind: 'notify', userIds: ['role:Disseny'], roles: ['project_owner'], text: 'Canvi a {data.title}' }] } as never }],
    })
    await setTemplateShared(mia, tpl.id, true)
    return { admin, mia, bo, laia, area, tpl }
  }
  const projectRows = async () => getDb().select().from(projects)

  it('the whole project in one step: working-day dates, people for roles, amounts, paused rules, template_id', async () => {
    const { mia, laia, area, tpl } = await setup()
    const out = await instantiateTemplate(mia, tpl.id, { name: 'Web Acme', areaId: area.id, startDate: '2027-02-01', roles: { Disseny: laia.userId } })
    const p = out.project!
    expect(p).toMatchObject({ name: 'Web Acme', startDate: '2027-02-01', currency: 'EUR', templateId: tpl.id, description: WEB.description })
    expect(p.budget.current).toMatchObject({ agreedAmount: '4500.00', budgetMinutes: 2400 })
    // 14 → Mon 15 (holiday) → Tue 16; 42 → Mon 15 March.
    expect(p.milestones.map(m => [m.title, m.dueDate])).toEqual([['Disseny aprovat', '2027-02-16'], ['Llançament', '2027-03-15']])
    const ts = await getDb().select().from(tasks).where(eq(tasks.projectId, p.id)).orderBy(asc(tasks.title))
    const byTitle = Object.fromEntries(ts.map(t => [t.title, t]))
    expect(byTitle['Wireframes']).toMatchObject({ dueDate: '2027-02-08', assigneeId: laia.userId, estimateMinutes: 600, priority: 'high', description: 'Pàgines clau', milestoneId: p.milestones[0]!.id, parentId: null, status: 'pending' })
    // 12 → Sat 13 → (Sun, holiday Mon) → Tue 16.
    expect(byTitle['Revisió amb el client']).toMatchObject({ dueDate: '2027-02-16', assigneeId: laia.userId, parentId: byTitle['Wireframes']!.id })
    expect(byTitle['Maquetació']).toMatchObject({ dueDate: '2027-03-08', assigneeId: null, milestoneId: p.milestones[1]!.id })
    expect(out.warnings).toEqual(expect.arrayContaining([{ code: 'role_unassigned', role: 'Desenvolupament' }, { code: 'moved_to_workday', count: 2 }]))
    const rules = await getDb().select().from(automationRules).where(eq(automationRules.projectId, p.id))
    expect(rules.map(r => [r.name, r.status, r.createdBy, r.actions])).toEqual([['Avisa disseny', 'disabled', mia.userId, [expect.objectContaining({ userIds: [laia.userId] })]]])
    const audits = (await getDb().select().from(auditEvents).where(eq(auditEvents.resourceId, tpl.id))).map(a => a.action)
    expect(audits).toContain('template.use')
  })

  it('preview writes nothing; without a start date there are no dates; editing the template leaves the project alone', async () => {
    const { mia, laia, area, tpl } = await setup()
    const pv = await instantiateTemplate(mia, tpl.id, { name: 'Prova', areaId: area.id, startDate: '2027-02-01', roles: { Disseny: laia.userId }, preview: true })
    expect(pv.project).toBeNull()
    expect(pv.preview!.milestones.map(m => m.dueDate)).toEqual(['2027-02-16', '2027-03-15'])
    expect(pv.preview!.tasks.map(t => t.assigneeName)).toEqual(['Laia', 'Laia', null])
    expect(pv.preview!.automations).toEqual([{ name: 'Avisa disseny' }])
    expect(await projectRows()).toEqual([])
    const out = await instantiateTemplate(mia, tpl.id, { name: 'Sense data', areaId: area.id })
    expect(out.warnings).toContainEqual({ code: 'no_start_date' })
    const ts = await getDb().select().from(tasks).where(eq(tasks.projectId, out.project!.id))
    expect(ts.every(t => t.dueDate === null && t.assigneeId === null)).toBe(true)
    const t = await getTemplate(mia, tpl.id)
    await updateTemplate(mia, tpl.id, { ...WEB, name: 'Canviada', tasks: [], milestones: [], version: t.version })
    expect(await getDb().select().from(tasks).where(eq(tasks.projectId, out.project!.id))).toHaveLength(3)
  })

  it('amounts: only with the finance permission (never 0), not across currencies; the body can set them', async () => {
    const { mia, bo, area, tpl } = await setup()
    const byBo = await instantiateTemplate(bo, tpl.id, { name: 'Bo', areaId: area.id })
    expect(byBo.warnings).toContainEqual({ code: 'amounts_not_copied', reason: 'finance_permission' })
    const [rev] = await getDb().select().from(budgetRevisions).where(eq(budgetRevisions.projectId, byBo.project!.id))
    expect(rev).toMatchObject({ agreedAmount: null, budgetMinutes: 2400 })
    await expectFail(instantiateTemplate(bo, tpl.id, { name: 'Bo', areaId: area.id, amounts: { agreedAmount: '1.00' } }), 403, 'finance_forbidden')
    const usd = await instantiateTemplate(mia, tpl.id, { name: 'USD', areaId: area.id, currency: 'USD' })
    expect(usd.warnings).toContainEqual({ code: 'amounts_not_copied', reason: 'currency' })
    expect(usd.project!.budget.current).toMatchObject({ agreedAmount: null })
    const own = await instantiateTemplate(mia, tpl.id, { name: 'Propi', areaId: area.id, amounts: { agreedAmount: '5000.00' } })
    expect(own.project!.budget.current).toMatchObject({ agreedAmount: '5000.00' })
  })

  it('hourly price and hour-bank terms come along, from the start date', async () => {
    const { mia, area } = await setup()
    const bank = await createTemplate(mia, { name: 'Manteniment', contractType: 'hour_bank', currency: 'EUR', hourlyAmount: '60.00', hourBank: { includedMinutes: 600, monthlyFee: '500.00' } })
    const out = await instantiateTemplate(mia, bank.id, { name: 'Manteniment Acme', areaId: area.id, startDate: '2027-03-10' })
    expect(out.project).toMatchObject({ contractType: 'hour_bank' })
    expect(await getDb().select({ a: projectHourlyRates.hourlyAmount, f: projectHourlyRates.validFrom }).from(projectHourlyRates).where(eq(projectHourlyRates.projectId, out.project!.id))).toEqual([{ a: '60.00', f: '2027-03-10' }])
    expect(await getDb().select({ m: hourBankTerms.includedMinutes, fee: hourBankTerms.monthlyFee, from: hourBankTerms.validFrom }).from(hourBankTerms).where(eq(hourBankTerms.projectId, out.project!.id))).toEqual([{ m: 600, fee: '500.00', from: '2027-03' }])
  })

  it('an explicit «no price» is kept: nothing is inherited from the company (visual-redesign OR-1)', async () => {
    const { admin, mia, area } = await setup()
    await setCompanyPrice(admin, { hourlyAmount: '50.00', version: await priceVersion() })
    const hourly = await createTemplate(mia, { name: 'Per hores', contractType: 'hourly', currency: 'EUR' })
    const rate = async (id: string) => (await getDb().select({ a: projectHourlyRates.hourlyAmount }).from(projectHourlyRates).where(eq(projectHourlyRates.projectId, id))).map(r => r.a)
    const none = await instantiateTemplate(mia, hourly.id, { name: 'Sense preu', areaId: area.id, amounts: { hourlyAmount: null } })
    expect(await rate(none.project!.id)).toEqual([])
    const inherits = await instantiateTemplate(mia, hourly.id, { name: 'Hereta', areaId: area.id })
    expect(await rate(inherits.project!.id)).toEqual(['50.00'])
  })

  it('all or nothing, idempotent; unknown roles, archived or private templates refused', async () => {
    const { admin, mia, bo, area, tpl } = await setup()
    await expectFail(instantiateTemplate(mia, tpl.id, { name: 'X', areaId: '00000000-0000-4000-8000-000000000000' }), 400, 'invalid_area')
    await expectFail(instantiateTemplate(mia, tpl.id, { name: 'X', areaId: area.id, roles: { Màrqueting: bo.userId } }), 400, 'role_unknown')
    expect(await projectRows()).toEqual([])
    expect(await getDb().select().from(milestones)).toEqual([])
    const a = await instantiateTemplate(mia, tpl.id, { name: 'Un', areaId: area.id }, 'key-1')
    const b = await instantiateTemplate(mia, tpl.id, { name: 'Un', areaId: area.id }, 'key-1')
    expect(b.project!.id).toBe(a.project!.id)
    expect(await projectRows()).toHaveLength(1)
    const priv = await createTemplate(admin, { name: 'Privada' })
    await expectFail(instantiateTemplate(mia, priv.id, { name: 'X', areaId: area.id }), 404)
    await archiveTemplate(mia, tpl.id, true)
    await expectFail(instantiateTemplate(mia, tpl.id, { name: 'X', areaId: area.id }), 409, 'template_archived')
  })

  it('agents create from templates; with amounts they propose it; rules wait for a person', async () => {
    const { admin, mia, area, tpl } = await setup()
    const { agent: a } = await createAgent(admin, { name: 'Bot', scope: 'write', expiresInDays: null })
    await setAreaMember(admin, area.id, a.id, true)
    const agent = await loadActor(a.id)
    expect(needsApproval(routes.instantiateProjectTemplate, agent, { name: 'x', preview: true })).toBe(false)
    expect(await isOutward(routes.instantiateProjectTemplate, { id: tpl.id }, { name: 'x' })).toBe(true)
    const plain = await createTemplate(mia, { name: 'Sense imports', automations: WEB.automations })
    await setTemplateShared(mia, plain.id, true)
    expect(await templateHasAmounts(plain.id)).toBe(false)
    expect(await isOutward(routes.instantiateProjectTemplate, { id: plain.id }, { name: 'x' })).toBe(false)
    const out = await instantiateTemplate(agent, plain.id, { name: 'Del bot', areaId: area.id, ownerId: mia.userId })
    expect(out.warnings).toContainEqual({ code: 'automations_need_person' })
    expect(await getDb().select().from(automationRules).where(eq(automationRules.projectId, out.project!.id))).toEqual([])
  })
})

describe('OR-4 win a planned project with a template', () => {
  async function setup() {
    const { admin, mia, bo } = await team()
    const laia = await makeUser('member', 'Laia')
    const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
    for (const u of [mia, bo, laia]) await setAreaMember(admin, area.id, u.userId, true)
    await setSchedule(admin, { validFrom: '2026-01-01', minutes: [480, 480, 480, 480, 480, 0, 0] })
    const tpl = await createTemplate(mia, { ...WEB, currency: 'EUR', agreedAmount: '4500.00', hourlyAmount: '60.00' })
    await setTemplateShared(mia, tpl.id, true)
    const beta = await saveClient(mia, { name: 'Beta', locale: 'ca', status: 'active' })
    return { admin, mia, bo, laia, area, tpl, beta }
  }
  const tasksOf = (projectId: string) => getDb().select().from(tasks).where(eq(tasks.projectId, projectId)).orderBy(asc(tasks.title))
  const rateOf = async (projectId: string) => (await getDb().select().from(projectHourlyRates).where(eq(projectHourlyRates.projectId, projectId)))[0]?.hourlyAmount ?? null

  it('«Botiga Beta»: the planned budget, the template\'s structure, the client active', async () => {
    const { mia, laia, area, tpl, beta } = await setup()
    const pp = await createPlanned(mia, beta.id, { name: 'Botiga Beta', description: 'Botiga en línia', estimatedAmount: '3000.00', estimatedMinutes: 1800 })
    const won = await winPlanned(mia, pp.id, { version: pp.version, areaId: area.id, template: { id: tpl.id, startDate: '2027-02-01', roles: { Disseny: laia.userId } } })
    expect(won).toMatchObject({ status: 'won', projectId: expect.any(String) })
    const [p] = await getDb().select().from(projects).where(eq(projects.id, won.projectId!))
    expect(p).toMatchObject({ name: 'Botiga Beta', clientId: beta.id, status: 'draft', currency: 'EUR', templateId: tpl.id, contractType: 'fixed_price', description: 'Botiga en línia', startDate: '2027-02-01' })
    const [rev] = await getDb().select().from(budgetRevisions).where(eq(budgetRevisions.projectId, p!.id))
    expect(rev).toMatchObject({ agreedAmount: '3000.00', budgetMinutes: 1800 })
    expect(await rateOf(p!.id)).toBe('60.00')
    const ts = await tasksOf(p!.id)
    expect(ts.map(t => [t.title, t.dueDate, t.assigneeId])).toEqual([
      ['Maquetació', '2027-03-08', null], ['Revisió amb el client', '2027-02-11', laia.userId], ['Wireframes', '2027-02-08', laia.userId],
    ])
    expect(await getDb().select().from(milestones).where(eq(milestones.projectId, p!.id))).toHaveLength(2)
    const rules = await getDb().select().from(automationRules).where(eq(automationRules.projectId, p!.id))
    expect(rules.map(r => r.status)).toEqual(['disabled'])
    const [c] = await getDb().select().from(clientAccounts).where(eq(clientAccounts.id, beta.id))
    expect(c!.stage).toBe('active')
    // Repeating it returns the same project.
    const again = await winPlanned(mia, pp.id, { version: pp.version, areaId: area.id, template: { id: tpl.id } })
    expect(again.projectId).toBe(p!.id)
    expect(await getDb().select().from(projects)).toHaveLength(1)
  })

  it('what the planned project does not say comes from the template; another currency brings no prices', async () => {
    const { mia, area, tpl, beta } = await setup()
    const bare = await createPlanned(mia, beta.id, { name: 'Sense estimació' })
    const w1 = await winPlanned(mia, bare.id, { version: bare.version, areaId: area.id, template: { id: tpl.id } })
    const [r1] = await getDb().select().from(budgetRevisions).where(eq(budgetRevisions.projectId, w1.projectId!))
    expect(r1).toMatchObject({ agreedAmount: '4500.00', budgetMinutes: 2400 })
    const [p1] = await getDb().select().from(projects).where(eq(projects.id, w1.projectId!))
    expect(p1!.description).toBe(WEB.description)
    const usd = await createPlanned(mia, beta.id, { name: 'En dòlars', currency: 'USD', estimatedMinutes: 900 })
    const w2 = await winPlanned(mia, usd.id, { version: usd.version, areaId: area.id, template: { id: tpl.id } })
    const [p2] = await getDb().select().from(projects).where(eq(projects.id, w2.projectId!))
    expect(p2!.currency).toBe('USD')
    const [r2] = await getDb().select().from(budgetRevisions).where(eq(budgetRevisions.projectId, p2!.id))
    expect(r2).toMatchObject({ agreedAmount: null, budgetMinutes: 900 })
    expect(await rateOf(p2!.id)).toBeNull()
  })

  it('without finance no amounts; a failure leaves the planned project open; agents propose it when the template has amounts', async () => {
    const { mia, bo, area, tpl, beta } = await setup()
    const pp = await createPlanned(mia, beta.id, { name: 'Botiga Beta', estimatedAmount: '3000.00' })
    const byBo = await winPlanned(bo, pp.id, { version: pp.version, areaId: area.id, template: { id: tpl.id } })
    const [rev] = await getDb().select().from(budgetRevisions).where(eq(budgetRevisions.projectId, byBo.projectId!))
    expect(rev).toMatchObject({ agreedAmount: null, budgetMinutes: 2400 })
    expect(await rateOf(byBo.projectId!)).toBeNull()

    const other = await createPlanned(mia, beta.id, { name: 'Una altra' })
    await expectFail(winPlanned(mia, other.id, { version: other.version, areaId: area.id, template: { id: tpl.id, roles: { Inexistent: null } } }), 400, 'role_unknown')
    await archiveTemplate(mia, tpl.id, true)
    await expectFail(winPlanned(mia, other.id, { version: other.version, areaId: area.id, template: { id: tpl.id } }), 409, 'template_archived')
    const [still] = await getDb().select().from(plannedProjects).where(eq(plannedProjects.id, other.id))
    expect(still).toMatchObject({ status: 'idea', projectId: null })
    expect(await getDb().select().from(projects)).toHaveLength(1)

    const plain = await createTemplate(mia, { name: 'Sense imports' })
    expect(await isOutward(routes.winPlannedProject, { id: other.id }, { template: { id: tpl.id } })).toBe(true)
    expect(await isOutward(routes.winPlannedProject, { id: pp.id }, {})).toBe(true)
    expect(await isOutward(routes.winPlannedProject, { id: other.id }, { template: { id: plain.id } })).toBe(false)
    expect(await isOutward(routes.winPlannedProject, { id: other.id }, {})).toBe(false)
  })
})

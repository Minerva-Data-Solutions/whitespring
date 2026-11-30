// v0.20.0 project-templates OR-1: templates private until shared, managed by their creator or an admin, amounts only
// with the finance permission (product/specs/project-templates.md, behaviors 1–2).
import { and, eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { needsApproval } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, internalMemberships, projectTemplates, workAreas } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
import { createArea, setAreaMember } from '../server/services/areas'
import { createRule } from '../server/services/automations/rules'
import { createProject, saveMilestone } from '../server/services/projects'
import { createTask } from '../server/services/tasks'
import { saveAsTemplate } from '../server/services/templates/snapshot'
import { archiveTemplate, createTemplate, getTemplate, listTemplates, setTemplateShared, updateTemplate, type TemplateInput } from '../server/services/templates/templates'
import { expectFail, makeUser, resetDb } from './helpers'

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
    expect(t.milestones).toEqual([{ key: 'm1', title: 'Disseny aprovat', offsetDays: 14 }])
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

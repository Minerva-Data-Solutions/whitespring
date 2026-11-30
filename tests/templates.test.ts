// v0.20.0 project-templates OR-1: templates private until shared, managed by their creator or an admin, amounts only
// with the finance permission (product/specs/project-templates.md, behaviors 1–2).
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { needsApproval } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, internalMemberships, projectTemplates } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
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

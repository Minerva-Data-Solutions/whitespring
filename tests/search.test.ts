// v0.5.0 OR-3: global search behind the command palette (and MCP).
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { clientAccounts, projects, tasks } from '../server/database/schema'
import type { TASK_STATUSES } from '../server/database/schema/work'
import { createArea, listAreas, setAreaMember } from '../server/services/areas'
import { saveClient } from '../server/services/clients'
import { createProject } from '../server/services/projects'
import { search } from '../server/services/search'
import { createTask } from '../server/services/tasks'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

describe('OR-3 global search', () => {
  it('finds visible clients, projects and tasks by name, case-insensitively', async () => {
    const admin = await makeUser('admin', 'Admin')
    const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
    await setAreaMember(admin, area.id, admin.userId, true)
    const acme = await saveClient(admin, { name: 'Acme Logos', locale: 'ca', status: 'active' })
    const p = await createProject(admin, { areaId: area.id, name: 'Logo refresh', clientId: acme.id })
    await createTask(admin, p.id, { title: 'Draw the LOGO' })
    await createTask(admin, p.id, { title: 'Unrelated' })
    const r = await search(admin, 'logo')
    expect(r.clients.map(c => c.name)).toEqual(['Acme Logos'])
    expect(r.clients[0]).toMatchObject({ status: 'active', stage: 'prospect' })
    expect(r.projects).toEqual([{ id: p.id, name: 'Logo refresh', clientName: 'Acme Logos', status: 'active' }])
    expect(r.tasks.map(t => [t.title, t.projectName])).toEqual([['Draw the LOGO', 'Logo refresh']])
  })

  it('never returns what the actor cannot see: private areas and other people\'s personal areas', async () => {
    const admin = await makeUser('admin', 'Admin')
    const ana = await makeUser('member', 'Ana')
    const secret = await createArea(admin, { name: 'Secret', visibility: 'members' })
    await setAreaMember(admin, secret.id, admin.userId, true)
    const hidden = await createProject(admin, { areaId: secret.id, name: 'Hidden roadmap' })
    await createTask(admin, hidden.id, { title: 'Hidden roadmap task' })
    const personal = (await listAreas(admin)).find(a => a.kind === 'personal')!
    await createProject(admin, { areaId: personal.id, name: 'Hidden diary' })
    const r = await search(ana, 'hidden')
    expect([...r.projects, ...r.tasks]).toEqual([])
    expect((await search(admin, 'hidden')).projects.map(p => p.name).sort()).toEqual(['Hidden diary', 'Hidden roadmap'])
  })

  it('wildcards are literal, results are limited, too-short queries are refused, clients users cannot search', async () => {
    const admin = await makeUser('admin', 'Admin')
    const area = await createArea(admin, { name: 'S', visibility: 'all_internal' })
    const p = await createProject(admin, { areaId: area.id, name: '100% done' })
    for (let i = 0; i < 12; i++) await createTask(admin, p.id, { title: `Task ${i}` })
    expect((await search(admin, '0%')).projects.map(x => x.name)).toEqual(['100% done'])
    expect((await search(admin, 'k_')).tasks).toEqual([])
    expect((await search(admin, 'task')).tasks).toHaveLength(10)
    await expectFail(search(admin, 'a'), 400, 'validation_error')
    await expectFail(search({ ...admin, role: 'client' }, 'task'), 403, 'forbidden')
  })
})

// fast-search (v0.36.6): word order, typos, and what comes first.
describe('fast-search ranking and typo tolerance', () => {
  async function setup() {
    const admin = await makeUser('admin', 'Admin')
    const area = await createArea(admin, { name: 'Studio', visibility: 'all_internal' })
    const p = await createProject(admin, { areaId: area.id, name: 'Web' })
    return { admin, area, p }
  }

  it('tasks: in progress, then pending/ready, then blocked, then in review, done and cancelled; most recently changed first within each', async () => {
    const { admin, p } = await setup()
    const order: [string, typeof TASK_STATUSES[number], number][] = [
      ['Disseny done', 'done', 1], ['Disseny cancelled', 'cancelled', 1], ['Disseny review', 'in_review', 1],
      ['Disseny blocked', 'blocked', 1], ['Disseny pending old', 'pending', 5], ['Disseny ready', 'ready', 2],
      ['Disseny pending new', 'pending', 0], ['Disseny progress', 'in_progress', 9],
    ]
    for (const [title, status, daysAgo] of order) {
      const t = await createTask(admin, p.id, { title })
      await getDb().update(tasks).set({ status, updatedAt: new Date(Date.now() - daysAgo * 86_400_000) }).where(eq(tasks.id, t.id))
    }
    expect((await search(admin, 'disseny')).tasks.map(t => t.title)).toEqual([
      'Disseny progress', 'Disseny pending new', 'Disseny ready', 'Disseny pending old', 'Disseny blocked',
      'Disseny review', 'Disseny done', 'Disseny cancelled',
    ])
  })

  it('within a status a better title match wins: same name, starts with, a word starts with, contains', async () => {
    const { admin, p } = await setup()
    for (const title of ['Revisar el logotip nou', 'Logotip', 'Contralogotip', 'Logotip de la botiga']) await createTask(admin, p.id, { title })
    expect((await search(admin, 'logotip')).tasks.map(t => t.title)).toEqual(['Logotip', 'Logotip de la botiga', 'Revisar el logotip nou', 'Contralogotip'])
  })

  it('finds every word in any order, and tolerates typos in words of 5+ letters (after the literal matches)', async () => {
    const { admin, p } = await setup()
    await createTask(admin, p.id, { title: 'Formulari de contacte amb validació' })
    await createTask(admin, p.id, { title: 'Pressupost de manteniment' })
    await createTask(admin, p.id, { title: 'Presupostar la campanya' })
    expect((await search(admin, 'validacio formulari')).tasks.map(t => t.title)).toEqual(['Formulari de contacte amb validació'])
    expect((await search(admin, 'formulri')).tasks.map(t => t.title)).toEqual(['Formulari de contacte amb validació'])
    // Per word, not per phrase: two typos in two words still find it.
    expect((await search(admin, 'fomulari valdacio')).tasks.map(t => t.title)).toEqual(['Formulari de contacte amb validació'])
    expect((await search(admin, 'contatce')).tasks.map(t => t.title)).toEqual(['Formulari de contacte amb validació'])
    expect((await search(admin, 'presupost')).tasks.map(t => t.title)).toEqual(['Presupostar la campanya', 'Pressupost de manteniment'])
    expect((await search(admin, 'zzzz')).tasks).toEqual([])
    // Short words stay literal: no noise from a few letters.
    expect((await search(admin, 'fom')).tasks).toEqual([])
    expect((await search(admin, 'fomr')).tasks).toEqual([])
  })

  it('a typo never reveals what the actor cannot see', async () => {
    const admin = await makeUser('admin', 'Admin')
    const ana = await makeUser('member', 'Ana')
    const secret = await createArea(admin, { name: 'Secret', visibility: 'members' })
    await setAreaMember(admin, secret.id, admin.userId, true)
    const hidden = await createProject(admin, { areaId: secret.id, name: 'Confidencial' })
    await createTask(admin, hidden.id, { title: 'Confidencial' })
    const r = await search(ana, 'confidencal')
    expect([...r.projects, ...r.tasks]).toEqual([])
    expect((await search(admin, 'confidencal')).tasks.map(t => t.title)).toEqual(['Confidencial'])
  })

  it('clients: active first, then proposal sent, talking, prospect, on hold, lost; inactive last. Projects: active first', async () => {
    const { admin, area } = await setup()
    const stages = [['Nord lost', 'lost', 'active'], ['Nord prospect', 'prospect', 'active'], ['Nord inactive', 'active', 'inactive'], ['Nord active', 'active', 'active'], ['Nord proposal', 'proposal_sent', 'active'], ['Nord talking', 'talking', 'active'], ['Nord hold', 'on_hold', 'active']] as const
    for (const [name, stage, status] of stages) {
      const c = await saveClient(admin, { name, locale: 'ca', status: 'active' })
      await getDb().update(clientAccounts).set({ stage, status, ...(stage === 'lost' ? { lostReason: 'price' as const } : {}) }).where(eq(clientAccounts.id, c.id))
    }
    const r = await search(admin, 'nord')
    expect(r.clients.map(c => c.name)).toEqual(['Nord active', 'Nord proposal', 'Nord talking', 'Nord prospect', 'Nord hold', 'Nord lost', 'Nord inactive'])
    expect(r.clients[0]).toMatchObject({ status: 'active', stage: 'active' })
    for (const [name, status] of [['Sud archived', 'archived'], ['Sud draft', 'draft'], ['Sud active', 'active'], ['Sud done', 'completed'], ['Sud hold', 'on_hold']] as const) {
      const p = await createProject(admin, { areaId: area.id, name })
      await getDb().update(projects).set({ status }).where(eq(projects.id, p.id))
    }
    expect((await search(admin, 'sud')).projects.map(p => [p.name, p.status])).toEqual([
      ['Sud active', 'active'], ['Sud draft', 'draft'], ['Sud hold', 'on_hold'], ['Sud done', 'completed'], ['Sud archived', 'archived'],
    ])
  })
})

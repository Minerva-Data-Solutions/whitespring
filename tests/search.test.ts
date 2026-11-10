// v0.5.0 OR-3: global search behind the command palette (and MCP).
import { beforeEach, describe, expect, it } from 'vitest'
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
    expect(r.projects).toEqual([{ id: p.id, name: 'Logo refresh', clientName: 'Acme Logos' }])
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
    expect((await search(admin, 'task')).tasks).toHaveLength(8)
    await expectFail(search(admin, 'a'), 400, 'validation_error')
    await expectFail(search({ ...admin, role: 'client' }, 'task'), 403, 'forbidden')
  })
})

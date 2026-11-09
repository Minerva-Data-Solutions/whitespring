import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
import { createArea, listAreas, setAreaMember } from '../server/services/areas'
import { getPublicSettings, updateSettings } from '../server/services/settings'
import { updateUser } from '../server/services/users'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

describe('areas and admin visibility (B12, B13)', () => {
  it('admin lists business areas to manage them but never another user personal area', async () => {
    const admin = await makeUser('admin')
    const ana = await makeUser('member', 'Ana')
    await createArea(admin, { name: 'Docència', visibility: 'members' })
    const names = (await listAreas(admin)).map(a => `${a.kind}:${a.name}`)
    expect(names).toContain('business:Docència')
    expect((await listAreas(admin)).filter(a => a.kind === 'personal')).toHaveLength(1)
    expect((await listAreas(ana)).map(a => a.kind)).toEqual(['personal'])
  })

  it('members see only business areas they belong to; admin membership changes are audited', async () => {
    const admin = await makeUser('admin')
    const ana = await makeUser('member', 'Ana')
    const area = await createArea(admin, { name: 'Direcció', visibility: 'members' })
    await setAreaMember(admin, area.id, ana.userId, true)
    expect((await listAreas(ana)).some(a => a.id === area.id)).toBe(true)
    await setAreaMember(admin, area.id, ana.userId, false)
    expect((await listAreas(ana)).some(a => a.id === area.id)).toBe(false)
    const actions = (await getDb().select().from(auditEvents)).map(e => e.action)
    expect(actions).toEqual(expect.arrayContaining(['area.member_add', 'area.member_remove']))
  })

  it('personal areas cannot be managed and members cannot manage areas', async () => {
    const admin = await makeUser('admin')
    const ana = await makeUser('member')
    const personal = (await listAreas(admin)).find(a => a.kind === 'personal')!
    await expectFail(setAreaMember(admin, personal.id, ana.userId, true), 404)
    await expectFail(createArea(ana, { name: 'X', visibility: 'members' }), 403)
  })
})

describe('settings and users (B16, B36)', () => {
  it('branding changes without code and is public; only admins change it', async () => {
    const admin = await makeUser('admin')
    await updateSettings(admin, { brandName: 'Acme Ops', primaryColor: '#ff0066' })
    expect(await getPublicSettings()).toMatchObject({ brandName: 'Acme Ops', primaryColor: '#ff0066' })
    await expectFail(updateSettings(await makeUser('member'), { brandName: 'Nope' }), 403)
  })

  it('role and flags come from the database, and the last admin cannot be removed', async () => {
    const admin = await makeUser('admin')
    const ana = await makeUser('member')
    await updateUser(admin, ana.userId, { canViewFinance: true })
    expect((await loadActor(ana.userId)).canViewFinance).toBe(true)
    await expectFail(updateUser(admin, admin.userId, { role: 'member' }), 409, 'last_admin')
    await updateUser(admin, ana.userId, { active: false })
    await expectFail(loadActor(ana.userId), 401)
  })
})

// L'arbre de la feina (work-tree, v0.42.0): levels, what counts as company work, today's minutes, who may read it.
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { timeEntries } from '../server/database/schema'
import { loadActor, personalAreaId, type Actor } from '../server/services/access/actor'
import { createAgent } from '../server/services/agents'
import { createArea, setAreaMember } from '../server/services/areas'
import { createProject } from '../server/services/projects'
import { getSettings } from '../server/services/settings'
import { createTask } from '../server/services/tasks'
import { getToday } from '../server/services/today'
import { getMe, updateMyPreferences } from '../server/services/users'
import { getWorkTree, treeSeed } from '../server/services/work-tree'
import { treeLevel } from '../shared/utils/work-tree'
import { addDays, fromZoned, toZoned } from '../shared/utils/tz'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

describe('tree levels', () => {
  it('ten levels from 0 to 8.000 h; each an equal step of growth', () => {
    expect(treeLevel(0)).toEqual({ level: 1, levelFromMinutes: 0, nextLevelMinutes: 300, growth: 0 })
    expect(treeLevel(299).level).toBe(1)
    expect(treeLevel(300)).toMatchObject({ level: 2, levelFromMinutes: 300, nextLevelMinutes: 1500 })
    expect(treeLevel(300).growth).toBeCloseTo(1 / 9)
    expect(treeLevel(200 * 60)).toMatchObject({ level: 5, nextLevelMinutes: 500 * 60 })
    expect(treeLevel(350 * 60).growth).toBeCloseTo((4 + 0.5) / 9)
    expect(treeLevel(8000 * 60)).toEqual({ level: 10, levelFromMinutes: 8000 * 60, nextLevelMinutes: null, growth: 1 })
    expect(treeLevel(20000 * 60)).toMatchObject({ level: 10, growth: 1 })
    expect(treeLevel(-5).level).toBe(1)
  })

  it('the same person always gets the same seed; two people, different ones', () => {
    expect(treeSeed('ana')).toBe(treeSeed('ana'))
    expect(treeSeed('ana')).not.toBe(treeSeed('bru'))
  })
})

describe('my work tree (work-tree OR-1)', () => {
  async function setup() {
    const admin = await makeUser('admin', 'Admin')
    const ana = await makeUser('member', 'Ana')
    const bru = await makeUser('member', 'Bru')
    const area = await createArea(admin, { name: 'Estudi', visibility: 'members' })
    for (const u of [ana, bru]) await setAreaMember(admin, area.id, u.userId, true)
    const work = await createTask(ana, (await createProject(ana, { areaId: area.id, name: 'Web' })).id, { title: 'Disseny' })
    const mine = await createProject(ana, { areaId: (await personalAreaId(getDb(), ana.userId))!, name: 'Personal', ownerId: ana.userId })
    const home = await createTask(ana, mine.id, { title: 'Casa' })
    const brus = await createTask(bru, (await createProject(bru, { areaId: area.id, name: 'App' })).id, { title: 'Codi' })
    const { timezone } = await getSettings()
    const today = toZoned(new Date(), timezone).date
    const at = (date: string, hh: number, mm = 0) => fromZoned(date, hh * 60 + mm, timezone)
    return { admin, ana, bru, work, home, brus, today, at, now: at(today, 12) }
  }
  const entry = (who: Actor, taskId: string, startedAt: Date, endedAt: Date | null) =>
    getDb().insert(timeEntries).values({ userId: who.userId, taskId, startedAt, endedAt, source: 'manual' })

  it('counts my company hours up to now, today apart; never my personal area, nor anyone else\'s', async () => {
    const { ana, bru, work, home, brus, today, at, now } = await setup()
    const yesterday = addDays(today, -1)
    await entry(ana, work.id, at(addDays(today, -2), 9), at(addDays(today, -2), 19)) // 600 min
    await entry(ana, home.id, at(yesterday, 10), at(yesterday, 15)) // personal area: not company work
    await entry(ana, work.id, at(yesterday, 23), at(today, 1)) // 120 min, 60 of them today
    await entry(ana, work.id, at(today, 11, 30), null) // running: 30 min up to now
    await entry(bru, brus.id, at(yesterday, 9), at(yesterday, 11))

    const tree = await getWorkTree(ana, now)
    expect(tree).toMatchObject({ totalMinutes: 750, todayMinutes: 90, level: 2, levelFromMinutes: 300, nextLevelMinutes: 1500, growingNow: true, seed: treeSeed(ana.userId) })
    expect(tree.growth).toBeCloseTo((1 + 7.5 / 20) / 9)
    expect(await getWorkTree(bru, now)).toMatchObject({ totalMinutes: 120, todayMinutes: 0, level: 1, growingNow: false })
    // Today carries the same tree, so the page needs no second request.
    expect((await getToday(ana, now)).tree).toEqual(tree)
  })

  it('a session later than now does not count yet', async () => {
    const { ana, work, today, at, now } = await setup()
    await entry(ana, work.id, at(today, 14), at(today, 15))
    expect(await getWorkTree(ana, now)).toMatchObject({ totalMinutes: 0, todayMinutes: 0 })
    expect((await getWorkTree(ana, at(today, 14, 30))).todayMinutes).toBe(30)
  })

  it('a timer on personal work does not make the tree grow', async () => {
    const { ana, home, today, at, now } = await setup()
    await entry(ana, home.id, at(today, 11), null)
    expect(await getWorkTree(ana, now)).toMatchObject({ totalMinutes: 0, todayMinutes: 0, growingNow: false })
  })

  it('only the person (or an assistant acting as them): company agents and client users get 403', async () => {
    const { admin, ana, now } = await setup()
    const bot = await createAgent(admin, { name: 'Ajudant', scope: 'write', expiresInDays: null })
    const agent: Actor = { ...(await loadActor(bot.agent.id)), tokenId: bot.id, scope: 'write' }
    await expectFail(getWorkTree(agent, now), 403, 'agent_not_allowed')
    expect((await getToday(agent, now)).tree).toBeNull()
    await expectFail(getWorkTree({ ...ana, role: 'client' }, now), 403, 'forbidden')
    const assistant: Actor = { ...ana, tokenId: 't', scope: 'read', oauth: { grantId: 'g', clientName: 'Claude' } }
    expect((await getWorkTree(assistant, now)).totalMinutes).toBe(0)
  })

  it('each person can hide it from Today; it starts shown', async () => {
    const { ana } = await setup()
    expect((await getMe(ana)).showWorkTree).toBe(true)
    expect((await updateMyPreferences(ana, { showWorkTree: false })).showWorkTree).toBe(false)
    expect((await getMe(ana)).showWorkTree).toBe(false)
  })
})

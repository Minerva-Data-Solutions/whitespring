// L'arbre de la feina (work-tree, v0.42.0): levels, what counts as company work, today's minutes, who may read it.
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { timeEntries } from '../server/database/schema'
import { loadActor, personalAreaId, type Actor } from '../server/services/access/actor'
import { createAgent } from '../server/services/agents'
import { createArea, setAreaMember } from '../server/services/areas'
import { createProject } from '../server/services/projects'
import { getSettings } from '../server/services/settings'
import { getTaskTeam } from '../server/services/task-team'
import { createTask } from '../server/services/tasks'
import { getToday } from '../server/services/today'
import { getMe, updateMyPreferences, updateUser } from '../server/services/users'
import { getWorkTree, listTeamTrees, treeSeed } from '../server/services/work-tree'
import { levelGrowth, treeLevel } from '../shared/utils/work-tree'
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

  it('a level alone is drawn at its middle; the last one, full grown', () => {
    expect(levelGrowth(1)).toBeCloseTo(0.5 / 9)
    expect(levelGrowth(7)).toBeCloseTo(treeLevel(1500 * 60).growth)
    expect(levelGrowth(10)).toBe(1)
  })

  it('the same person always gets the same seed; two people, different ones', () => {
    expect(treeSeed('ana')).toBe(treeSeed('ana'))
    expect(treeSeed('ana')).not.toBe(treeSeed('bru'))
  })
})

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
/** An area everyone sees, so one person's tasks are on another's «Equip». */
const sharedArea = async (admin: Actor) => (await createArea(admin, { name: 'Comuna', visibility: 'all_internal' })).id

describe('my work tree (work-tree OR-1)', () => {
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

  it('each person chooses the species; it starts as an oak and changes nothing else', async () => {
    const { ana, now } = await setup()
    const before = await getWorkTree(ana, now)
    expect(before.species).toBe('oak')
    expect((await updateMyPreferences(ana, { treeSpecies: 'fir' })).treeSpecies).toBe('fir')
    expect(await getWorkTree(ana, now)).toEqual({ ...before, species: 'fir' })
  })
})

describe('the team\'s trees (work-tree, v0.44.0)', () => {
  it('everyone sees species and level, from more to fewer hours; never the hours or the exact growth', async () => {
    const { ana, bru, work, home, brus, today, at, now } = await setup()
    await entry(bru, brus.id, at(addDays(today, -1), 9), at(addDays(today, -1), 15)) // 6 h: level 2
    await entry(ana, work.id, at(addDays(today, -1), 9), at(addDays(today, -1), 11))
    await entry(ana, home.id, at(addDays(today, -2), 8), at(addDays(today, -2), 20)) // personal area: tells nobody anything
    await updateMyPreferences(bru, { treeSpecies: 'pine' })
    expect(await listTeamTrees(ana, now)).toEqual([
      { person: { id: bru.userId, name: 'Bru' }, me: false, tree: { species: 'pine', level: 2, seed: treeSeed(bru.userId) } },
      { person: { id: ana.userId, name: 'Ana' }, me: true, tree: { species: 'oak', level: 1, seed: treeSeed(ana.userId) } },
      { person: { id: expect.any(String), name: 'Admin' }, me: false, tree: { species: 'oak', level: 1, seed: expect.any(Number) } },
    ])
  })

  it('whoever hides theirs disappears from the forest and keeps their row in «Equip» without a tree, also for the admin', async () => {
    const { admin, ana, bru, now } = await setup()
    await updateMyPreferences(bru, { shareWorkTree: false })
    for (const who of [admin, ana]) expect((await listTeamTrees(who, now)).map(x => x.person.name)).not.toContain('Bru')
    const tree = async (who: Actor, of: Actor) => (await getTaskTeam(who)).rows.find(r => r.person?.id === of.userId)?.tree
    await createTask(ana, (await createProject(ana, { areaId: await sharedArea(admin), name: 'Comú' })).id, { title: 'De la Bru', assigneeId: bru.userId })
    expect(await tree(ana, bru)).toBeNull()
    await updateMyPreferences(bru, { shareWorkTree: true })
    expect(await tree(ana, bru)).toEqual({ species: 'oak', level: 1, seed: treeSeed(bru.userId) })
    // Their own tree on Today is another matter.
    expect((await getWorkTree(bru, now)).level).toBe(1)
  })

  it('deactivated people are not in it; company agents and client users cannot read it', async () => {
    const { admin, ana, bru, now } = await setup()
    await updateUser(admin, bru.userId, { active: false })
    expect((await listTeamTrees(ana, now)).map(x => x.person.name)).toEqual(['Admin', 'Ana'])
    const bot = await createAgent(admin, { name: 'Ajudant', scope: 'write', expiresInDays: null })
    const agent: Actor = { ...(await loadActor(bot.agent.id)), tokenId: bot.id, scope: 'write' }
    await expectFail(listTeamTrees(agent, now), 403, 'agent_not_allowed')
    await expectFail(listTeamTrees({ ...ana, role: 'client' }, now), 403, 'forbidden')
    const area = await sharedArea(admin)
    await createTask(ana, (await createProject(ana, { areaId: area, name: 'Comú' })).id, { title: 'Meva', assigneeId: ana.userId })
    expect((await getTaskTeam(agent)).rows.every(r => r.tree === null)).toBe(true)
  })
})

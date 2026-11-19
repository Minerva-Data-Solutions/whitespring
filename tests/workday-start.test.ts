// v0.14.0 OR-1 (task-hours-by-day 07): the workday start that proposes where forgotten time goes on an empty day.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { instanceSettings, user } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createAgent } from '../server/services/agents'
import { getSettings, updateSettings } from '../server/services/settings'
import { getMe, updateMyPreferences } from '../server/services/users'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

describe('workday start', () => {
  it('the installation has 09:00 by default and only an admin changes it', async () => {
    const admin = await makeUser('admin')
    const ana = await makeUser('member', 'Ana')
    expect((await getSettings()).workdayStart).toBe('09:00')
    await updateSettings(admin, { workdayStart: '08:30' })
    expect((await getSettings()).workdayStart).toBe('08:30')
    await expectFail(updateSettings(ana, { workdayStart: '07:00' }), 403)
    expect((await getSettings()).workdayStart).toBe('08:30')
  })

  it('a person sets their own or goes back to the installation’s; agents and clients have none', async () => {
    const admin = await makeUser('admin')
    const ana = await makeUser('member', 'Ana')
    expect((await getMe(ana)).workdayStart).toBeNull()
    expect((await updateMyPreferences(ana, { workdayStart: '07:45' })).workdayStart).toBe('07:45')
    expect((await getMe(ana)).workdayStart).toBe('07:45')
    expect((await getMe(admin)).workdayStart).toBeNull()
    expect((await updateMyPreferences(ana, {})).workdayStart).toBe('07:45')
    expect((await updateMyPreferences(ana, { workdayStart: null })).workdayStart).toBeNull()

    const bot = await createAgent(admin, { name: 'Bot', scope: 'write', expiresInDays: null })
    const agent: Actor = { ...(await loadActor(bot.agent.id)), tokenId: bot.id, scope: 'write' }
    await expectFail(updateMyPreferences(agent, { workdayStart: '08:00' }), 403, 'agent_not_allowed')
    expect(routes.updateMyPreferences.personOnly).toBe(true)
    await expectFail(updateMyPreferences({ ...ana, role: 'client' }, { workdayStart: '08:00' }), 403, 'forbidden')
  })

  it('only HH:MM is accepted, by the contract and by the database', async () => {
    const ok = (v: unknown) => routes.updateMyPreferences.body.safeParse({ workdayStart: v }).success
    expect([ok('09:00'), ok('23:59'), ok(null)]).toEqual([true, true, true])
    expect([ok('9:00'), ok('24:00'), ok('09:60'), ok('09:00:00'), ok('')]).toEqual([false, false, false, false, false])
    expect(routes.updateSettings.body.safeParse({ workdayStart: '25:00' }).success).toBe(false)
    const ana = await makeUser('member', 'Ana')
    await expect(getDb().update(user).set({ workdayStart: '9h' }).where(eq(user.id, ana.userId))).rejects.toThrow()
    await expect(getDb().update(instanceSettings).set({ workdayStart: '24:00' }).where(eq(instanceSettings.id, 1))).rejects.toThrow()
  })
})

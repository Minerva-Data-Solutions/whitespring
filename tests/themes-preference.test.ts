// v0.34.0 themes OR-1: a person's theme (`PATCH /me/preferences`), the installation's default (`PATCH /settings`) and
// the theme the app is drawn with (`/me.activeTheme`), with the public default for the pages before sign-in.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { authorize } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { themes } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createAgent } from '../server/services/agents'
import { getPublicSettings, getSettings, updateSettings } from '../server/services/settings'
import { getMe, updateMyPreferences } from '../server/services/users'
import { archiveTheme } from '../server/services/themes/themes'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

/** A theme row as OR-2's service would store it (its own API comes in OR-2). */
async function theme(owner: Actor, o: { shared?: boolean, archived?: boolean, base?: 'light' | 'dark', surface?: string, name?: string } = {}) {
  const [t] = await getDb().insert(themes).values({
    name: o.name ?? 'Mine', base: o.base ?? 'dark', colors: o.surface ? { surface: o.surface } : {}, ownerId: owner.userId,
    shared: o.shared ?? false, archivedAt: o.archived ? new Date() : null,
  }).returning()
  return t!
}

async function agentActor(admin: Actor) {
  const bot = await createAgent(admin, { name: 'Bot', scope: 'write', expiresInDays: null })
  return { ...(await loadActor(bot.agent.id)), tokenId: bot.id, scope: 'write' } as Actor
}

describe('a person\'s theme', () => {
  it('starts as the installation\'s (auto); a preset is saved, drawn and cleared again', async () => {
    const ana = await makeUser('member', 'Ana')
    expect(await getMe(ana)).toMatchObject({ theme: null, activeTheme: { id: 'auto', base: null, surface: null } })
    expect(await updateMyPreferences(ana, { theme: 'dracula' })).toMatchObject({ theme: 'dracula', activeTheme: { id: 'dracula', base: 'dark', surface: '#282a36' } })
    expect((await getMe(ana)).theme).toBe('dracula')
    // Other preferences leave it alone.
    expect((await updateMyPreferences(ana, { singleKeyShortcuts: false })).theme).toBe('dracula')
    expect(await updateMyPreferences(ana, { theme: null })).toMatchObject({ theme: null, activeTheme: { id: 'auto' } })
    expect(await updateMyPreferences(ana, { theme: 'auto' })).toMatchObject({ theme: 'auto', activeTheme: { id: 'auto', base: null } })
  })

  it('refuses an unknown id, someone else\'s private theme and an archived one (400 theme_not_found)', async () => {
    const ana = await makeUser('member', 'Ana')
    const mia = await makeUser('member', 'Mia')
    for (const id of ['solarized-dark', 'not a theme', '00000000-0000-4000-8000-000000000000']) {
      await expectFail(updateMyPreferences(ana, { theme: id }), 400, 'theme_not_found')
    }
    const miaPrivate = await theme(mia)
    await expectFail(updateMyPreferences(ana, { theme: miaPrivate.id }), 400, 'theme_not_found')
    const archived = await theme(ana, { archived: true })
    await expectFail(updateMyPreferences(ana, { theme: archived.id }), 400, 'theme_not_found')
    expect((await getMe(ana)).theme).toBeNull()
  })

  it('takes a theme of one\'s own or a shared one; one no longer shared stops applying (the default instead)', async () => {
    const ana = await makeUser('member', 'Ana')
    const mia = await makeUser('member', 'Mia')
    const own = await theme(ana, { base: 'light', surface: '#fafafa' })
    expect(await updateMyPreferences(ana, { theme: own.id })).toMatchObject({ theme: own.id, activeTheme: { id: own.id, base: 'light', surface: '#fafafa' } })
    const shared = await theme(mia, { shared: true })
    // No surface of its own: its base's (Whitespring dark).
    expect(await updateMyPreferences(ana, { theme: shared.id })).toMatchObject({ activeTheme: { id: shared.id, base: 'dark', surface: '#24211e' } })
    await getDb().update(themes).set({ shared: false }).where(eq(themes.id, shared.id))
    expect(await getMe(ana)).toMatchObject({ theme: shared.id, activeTheme: { id: 'auto' } })
  })

  it('a uuid in capitals is stored lower case, so archiving the theme clears the choice and the installation default', async () => {
    const admin = await makeUser('admin', 'Admin')
    const shared = await theme(admin, { shared: true })
    const ana = await makeUser('member', 'Ana')
    expect(await updateMyPreferences(ana, { theme: shared.id.toUpperCase() })).toMatchObject({ theme: shared.id })
    expect(await updateSettings(admin, { defaultTheme: shared.id.toUpperCase() })).toMatchObject({ defaultTheme: shared.id })
    await archiveTheme(admin, shared.id)
    expect(await getMe(ana)).toMatchObject({ theme: null })
    expect((await getSettings()).defaultTheme).toBe('auto')
  })

  it('only the person changes it: agents get 403 agent_not_allowed, the route is personOnly; clients have none', async () => {
    const admin = await makeUser('admin', 'Admin')
    const bot = await agentActor(admin)
    await expectFail(updateMyPreferences(bot, { theme: 'nord' }), 403, 'agent_not_allowed')
    expect(routes.updateMyPreferences.personOnly).toBe(true)
    expect(routes.updateMyPreferences.body.safeParse({ theme: 'nord' }).success).toBe(true)
    expect(routes.updateMyPreferences.body.safeParse({ theme: 3 }).success).toBe(false)
    const ana = await makeUser('member', 'Ana')
    await expectFail(updateMyPreferences({ ...ana, role: 'client' }, { theme: 'nord' }), 403, 'forbidden')
    // A client user is always drawn in Whitespring (the portal), whatever the installation's default.
    await updateSettings(admin, { defaultTheme: 'dracula' })
    expect(await getMe({ ...ana, role: 'client' })).toMatchObject({ theme: null, activeTheme: { id: 'auto' } })
  })
})

describe('the installation\'s default theme', () => {
  it('is auto until the admin picks a preset; people without their own see it, people with one keep theirs', async () => {
    const admin = await makeUser('admin', 'Admin')
    const ana = await makeUser('member', 'Ana')
    expect((await getSettings()).defaultTheme).toBe('auto')
    expect((await getPublicSettings()).defaultTheme).toBe('auto')
    await updateSettings(admin, { defaultTheme: 'nord' })
    expect((await getMe(ana)).activeTheme).toEqual({ id: 'nord', base: 'dark', surface: '#3b4252', css: null })
    expect((await getPublicSettings()).defaultTheme).toBe('nord')
    await updateMyPreferences(ana, { theme: 'solarized-light' })
    expect((await getMe(ana)).activeTheme.id).toBe('solarized-light')
    expect((await getMe(admin)).activeTheme.id).toBe('nord')
  })

  it('takes a shared theme (not shown before sign-in); refuses a private one, someone else\'s and unknown ids', async () => {
    const admin = await makeUser('admin', 'Admin')
    const ana = await makeUser('member', 'Ana')
    const mine = await theme(admin)
    await expectFail(updateSettings(admin, { defaultTheme: mine.id }), 400, 'theme_not_shared')
    const anas = await theme(ana)
    await expectFail(updateSettings(admin, { defaultTheme: anas.id }), 400, 'theme_not_found')
    await expectFail(updateSettings(admin, { defaultTheme: 'midnight' }), 400, 'theme_not_found')
    const archived = await theme(ana, { shared: true, archived: true })
    await expectFail(updateSettings(admin, { defaultTheme: archived.id }), 400, 'theme_not_found')
    expect((await getSettings()).defaultTheme).toBe('auto')

    const team = await theme(ana, { shared: true, base: 'light', surface: '#ffffff' })
    expect((await updateSettings(admin, { defaultTheme: team.id })).defaultTheme).toBe(team.id)
    expect((await getMe(ana)).activeTheme).toMatchObject({ id: team.id, base: 'light', surface: '#ffffff' })
    expect((await getPublicSettings()).defaultTheme).toBeNull()
    // No longer shared: nobody gets it any more, not even its owner as the default (auto instead).
    await getDb().update(themes).set({ shared: false }).where(eq(themes.id, team.id))
    expect((await getMe(ana)).activeTheme.id).toBe('auto')
  })

  it('is the admin\'s: members get 403, and the route takes no token (session, adminOnly)', async () => {
    await makeUser('admin', 'Admin')
    const ana = await makeUser('member', 'Ana')
    await expectFail(updateSettings(ana, { defaultTheme: 'dracula' }), 403)
    expect(routes.updateSettings.adminOnly).toBe(true)
    expect(() => authorize(routes.updateSettings, { ...ana, role: 'admin', tokenId: 'x', scope: 'write' } as Actor)).toThrow()
  })
})

describe('the CSS of a theme of one\'s own in /me (OR-3: the server render puts it in a <style>)', () => {
  it('comes only for a visible, non-archived theme, built from its colours: never its name, nothing else', async () => {
    const ana = await makeUser('member', 'Ana')
    const mia = await makeUser('member', 'Mia')
    // A name that would break out of a <style> if it were ever written there.
    const own = await theme(ana, { base: 'dark', surface: '#202020', name: '</style><script>alert(1)</script>' })
    const me = await updateMyPreferences(ana, { theme: own.id })
    const css = me.activeTheme.css!
    expect(css.startsWith(':root[data-theme="custom"]{')).toBe(true)
    expect(css).toContain('--color-base-100:#202020')
    expect(css).toContain('color-scheme:dark')
    expect(css).not.toMatch(/[<>`\\]|script|alert/i)
    // Every declaration is a known property and a hex colour, rgba() or a scheme.
    for (const decl of css.slice(css.indexOf('{') + 1, -1).split(';')) expect(decl).toMatch(/^(--[a-z0-9-]+|color-scheme):(#[0-9a-f]{6}|rgba\(\d+, \d+, \d+, \.\d+\)|light|dark)$/)
    // A preset carries none.
    expect((await updateMyPreferences(ana, { theme: 'nord' })).activeTheme.css).toBeNull()
    // Someone else's private theme never: not even as the installation's default (refused) nor once archived.
    const miaPrivate = await theme(mia)
    await expectFail(updateMyPreferences(ana, { theme: miaPrivate.id }), 400, 'theme_not_found')
    await updateMyPreferences(ana, { theme: own.id })
    await getDb().update(themes).set({ archivedAt: new Date() }).where(eq(themes.id, own.id))
    expect((await getMe(ana)).activeTheme).toEqual({ id: 'auto', base: null, surface: null, css: null })
    // The shared default reaches everyone without their own, with its CSS; a client user never gets one.
    const admin = await makeUser('admin', 'Admin')
    const team = await theme(mia, { shared: true, base: 'light', surface: '#fefefe' })
    await updateSettings(admin, { defaultTheme: team.id })
    expect((await getMe(admin)).activeTheme.css).toContain('--color-base-100:#fefefe')
    expect((await getMe({ ...ana, role: 'client' })).activeTheme.css).toBeNull()
  })
})

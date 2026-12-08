// v0.34.0 themes OR-2: own themes by API — validation, contrast, permissions, archive effects, import and export
// (product/specs/themes.md, behaviours 1–6 and 8).
import { and, eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { authorize, needsApproval } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, instanceSettings, themes, user } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createAgent } from '../server/services/agents'
import { parseToolsets, toolsFor } from '../server/mcp/tools'
import { oklchToHex, resolveColors } from '../server/services/themes/colors'
import { contrastRatio, contrastReport } from '../server/services/themes/contrast'
import { themeCss } from '../server/services/themes/css'
import { WHITESPRING_DARK, WHITESPRING_LIGHT } from '../server/services/themes/presets'
import { archiveTheme, createTheme, exportTheme, getTheme, importTheme, listThemes, restoreTheme, updateTheme } from '../server/services/themes/themes'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

type Saved = { id: string, version: number, warnings?: { pair: string }[] }
const OCEAN = { name: 'Oceà', base: 'dark' as const, colors: { background: '#0B1D2A', surface: '#12293a', primary: '#7FD1FF', primaryText: '#0b1d2a' } }
const errData = (p: Promise<unknown>) => p.then(() => null, (e: { statusCode: number, data: Record<string, unknown> }) => ({ status: e.statusCode, ...e.data }))
const count = async () => (await getDb().select().from(themes)).length

async function team() {
  const admin = await makeUser('admin', 'Admin')
  const mia = await makeUser('member', 'Mia')
  const bo = await makeUser('member', 'Bo')
  return { admin, mia, bo }
}

describe('pure parts', () => {
  it('oklch converts exactly to hex; contrast follows WCAG', () => {
    expect(oklchToHex('oklch(100% 0 0)')).toBe('#ffffff')
    expect(oklchToHex('oklch(0% 0 0)')).toBe('#000000')
    expect(oklchToHex('oklch(0.6279 0.2577 29.23)')).toBe('#ff0000')
    expect(oklchToHex('oklch(45.2% 0.313 264.05 / 0.5)')).toBe('#0000ff')
    expect(oklchToHex('rgb(0 0 0)')).toBeNull()
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 2)
  })

  it('the report lists every check; Whitespring light and dark pass the required ones', () => {
    const r = contrastReport(WHITESPRING_LIGHT)
    expect(r.checks.map(c => c.pair)).toEqual(['text/background', 'text/surface', 'primaryText/primary', 'line/background', 'focus/background',
      'text/toneSky', 'text/toneSage', 'text/toneSand', 'text/toneRose', 'text/toneLilac', 'text/toneTeal'])
    expect(r.ok).toBe(true)
    expect(contrastReport(WHITESPRING_DARK).ok).toBe(true)
  })

  it('the CSS is built from hex values only, under the custom selector', () => {
    const css = themeCss('dark', resolveColors('dark', { background: '#0b1d2a' }))
    expect(css.startsWith(':root[data-theme="custom"]{color-scheme:dark;')).toBe(true)
    expect(css).toContain('--color-base-200:#0b1d2a')
    expect(css).toContain('--shadow-ink:rgba(0, 0, 0, .5)')
    expect(css).toContain('--sel-bg:#')
    expect(css.replace('rgba(0, 0, 0, .5)', '#000000')).toMatch(/^:root\[data-theme="custom"\]\{color-scheme:dark;(--[a-z0-9-]+:#[0-9a-f]{6};?)+\}$/)
    expect(() => themeCss('light', { ...WHITESPRING_LIGHT, text: 'red;}body{x:y' })).toThrow()
  })
})

describe('behaviour 1: only known colours as hex, plain-text names', () => {
  it('normalises #rgb and upper case; refuses anything else with invalid_theme and its path, saving nothing', async () => {
    const { mia } = await team()
    const t = await createTheme(mia, { name: '  Oceà ', base: 'dark', colors: { ...OCEAN.colors, accent: '#F80' } }) as { name: string, ownColors: Record<string, string>, colors: Record<string, string> }
    expect(t.name).toBe('Oceà')
    expect(t.ownColors).toEqual({ background: '#0b1d2a', surface: '#12293a', primary: '#7fd1ff', primaryText: '#0b1d2a', accent: '#ff8800' })
    expect(t.colors.text).toBe(WHITESPRING_DARK.text) // missing ones come from the base
    for (const [body, path] of [
      [{ ...OCEAN, colors: { background: 'red' } }, 'colors.background'],
      [{ ...OCEAN, colors: { background: '#0b1d2a;}body{color:red' } }, 'colors.background'],
      [{ ...OCEAN, colors: { background: '#12345' } }, 'colors.background'],
      [{ ...OCEAN, colors: { fontFamily: '#ffffff' } }, 'colors.fontFamily'],
      [{ ...OCEAN, name: 'x'.repeat(61) }, 'name'],
      [{ ...OCEAN, name: '   ' }, 'name'],
      [{ ...OCEAN, name: 'a\u0007b' }, 'name'],
    ] as const) {
      expect(await errData(createTheme(mia, body as never))).toMatchObject({ status: 400, code: 'invalid_theme', path })
    }
    expect(await count()).toBe(1)
  })
})

describe('behaviour 2: contrast', () => {
  it('text or button text under 4.5:1 is refused with every check; preview returns the same report and saves nothing', async () => {
    const { mia } = await team()
    const grey = { name: 'Gris', base: 'light' as const, colors: { text: '#999999' } }
    const e = await errData(createTheme(mia, grey)) as { status: number, code: string, checks: { pair: string, ok: boolean, required: boolean, ratio: number, minimum: number }[], failed: string }
    expect(e).toMatchObject({ status: 400, code: 'theme_contrast' })
    expect(e.checks).toHaveLength(11)
    expect(e.checks.filter(c => c.required && !c.ok).map(c => c.pair)).toEqual(['text/background', 'text/surface'])
    expect(e.failed).toMatch(/^text\/background \d\.\d+:1 < 4\.5:1; text\/surface/)
    const p = await createTheme(mia, { ...grey, preview: true }) as { preview: true, contrast: { ok: boolean, checks: unknown[] }, variables: Record<string, string> }
    expect(p.preview).toBe(true)
    expect(p.contrast.ok).toBe(false)
    expect(p.contrast.checks).toEqual(e.checks)
    expect(p.variables['--color-base-content']).toBe('#999999')
    expect(await errData(createTheme(mia, { name: 'Botó', base: 'light', colors: { primary: '#4d5575', primaryText: '#555555' } }))).toMatchObject({ code: 'theme_contrast' })
    expect(await count()).toBe(0)
  })

  it('outlines, focus and text on a tone under the advice level are saved with warnings', async () => {
    const { mia } = await team()
    const t = await createTheme(mia, { name: 'Suau', base: 'light', colors: { line: '#e0dacd', toneSky: '#4d5575' } }) as Saved
    expect(t.warnings!.map(w => w.pair)).toEqual(['line/background', 'text/toneSky'])
    expect(await count()).toBe(1)
  })
})

describe('behaviour 3: someone else\'s private theme does not exist for me', () => {
  it('404 on read, edit and archive (admins included); shared, the team sees it and only its owner or an admin manages it', async () => {
    const { admin, mia, bo } = await team()
    const t = await createTheme(mia, OCEAN) as Saved
    for (const who of [bo, admin]) {
      await expectFail(getTheme(who, t.id), 404, 'theme_not_found')
      await expectFail(updateTheme(who, t.id, { name: 'X', version: t.version }), 404, 'theme_not_found')
      await expectFail(archiveTheme(who, t.id), 404, 'theme_not_found')
      expect((await listThemes(who)).filter(x => !x.preset)).toEqual([])
    }
    await expectFail(getTheme(bo, 'f'.repeat(8)), 404, 'theme_not_found')
    const shared = await updateTheme(mia, t.id, { shared: true, version: t.version }) as Saved
    expect((await listThemes(bo)).filter(x => !x.preset).map(x => [x.name, x.mine, x.canManage, x.ownerName])).toEqual([['Oceà', false, false, 'Mia']])
    await expectFail(updateTheme(bo, t.id, { name: 'Meu', version: shared.version }), 403, 'forbidden')
    await expectFail(archiveTheme(bo, t.id), 403, 'forbidden')
    const byAdmin = await updateTheme(admin, t.id, { name: 'Oceà fosc', version: shared.version }) as { name: string, canManage: boolean }
    expect(byAdmin).toMatchObject({ name: 'Oceà fosc', canManage: true })
  })

  it('presets are listed first and read-only', async () => {
    const { mia } = await team()
    const list = await listThemes(mia)
    expect(list.map(t => t.id)).toEqual(['auto', 'whitespring-light', 'whitespring-dark', 'dracula', 'nord', 'solarized-light'])
    expect(await getTheme(mia, 'nord')).toMatchObject({ id: 'nord', preset: true, base: 'dark', ownerId: null, version: null })
    await expectFail(updateTheme(mia, 'nord', { name: 'Meu', version: 1 }), 403, 'forbidden')
    await expectFail(archiveTheme(mia, 'dracula'), 403, 'forbidden')
  })

  it('client users never reach themes', async () => {
    const { mia } = await team()
    const client = { userId: mia.userId, role: 'client', kind: 'person', canViewFinance: false, canPublish: false, canEditOthersTime: false, canManageAccounting: false } as Actor
    expect(() => authorize(routes.listThemes, client)).toThrow(expect.objectContaining({ statusCode: 403 }))
    await expectFail(listThemes(client), 403, 'forbidden')
    await expectFail(createTheme(client, OCEAN), 403, 'forbidden')
  })
})

describe('behaviour 4: agents create and share themes', () => {
  it('an agent creates and shares a theme with no proposal; the routes are MCP tools', async () => {
    const { admin, bo } = await team()
    const { agent: a } = await createAgent(admin, { name: 'Bot', scope: 'write', expiresInDays: null })
    const agent = await loadActor(a.id)
    for (const c of [routes.createTheme, routes.importTheme, routes.updateTheme, routes.archiveTheme]) {
      expect(() => authorize(c, { ...agent, tokenId: 't', scope: 'write' })).not.toThrow()
      expect(needsApproval(c, agent, {})).toBe(false)
    }
    const t = await createTheme(agent, { ...OCEAN, shared: true }) as Saved & { ownerId: string, shared: boolean }
    expect(t).toMatchObject({ ownerId: agent.userId, shared: true })
    expect((await listThemes(bo)).some(x => x.id === t.id)).toBe(true)
    const tools = toolsFor({ ...agent, tokenId: 't', scope: 'write' }, parseToolsets('Themes')).map(x => x.name).sort()
    expect(tools).toEqual(['archiveTheme', 'createTheme', 'getTheme', 'importTheme', 'listThemes', 'restoreTheme', 'updateTheme'])
    expect(routes.archiveTheme.confirm).toBe('destructive')
  })
})

describe('behaviour 5: archiving or un-sharing a chosen theme', () => {
  it('archiving sends whoever chose it back to the installation default, and the installation back to auto', async () => {
    const { admin, mia, bo } = await team()
    const t = await createTheme(mia, { ...OCEAN, shared: true }) as Saved
    const db = getDb()
    await db.update(user).set({ theme: t.id }).where(eq(user.id, bo.userId))
    await db.update(user).set({ theme: 'nord' }).where(eq(user.id, admin.userId))
    await db.update(instanceSettings).set({ defaultTheme: t.id })
    const [before] = await db.select().from(instanceSettings)
    const archived = await archiveTheme(mia, t.id)
    expect(archived.archivedAt).not.toBeNull()
    const people = Object.fromEntries((await db.select({ id: user.id, theme: user.theme }).from(user)).map(u => [u.id, u.theme]))
    expect(people[bo.userId]).toBeNull()
    expect(people[admin.userId]).toBe('nord')
    const [after] = await db.select().from(instanceSettings)
    expect(after!.defaultTheme).toBe('auto')
    expect(after!.version).toBe(before!.version + 1)
    expect((await listThemes(bo)).some(x => x.id === t.id)).toBe(false)
    expect((await listThemes(mia, { archived: true })).map(x => x.id)).toEqual([t.id])
    expect(await listThemes(bo, { archived: true })).toEqual([])
    const restored = await restoreTheme(mia, t.id)
    expect(restored.archivedAt).toBeNull()
    expect((await db.select({ theme: user.theme }).from(user).where(eq(user.id, bo.userId)))[0]!.theme).toBeNull()
    const actions = (await db.select().from(auditEvents).where(eq(auditEvents.resourceId, t.id))).map(e => e.action)
    expect(actions).toEqual(expect.arrayContaining(['theme.create', 'theme.archive', 'theme.restore']))
    expect((await db.select().from(auditEvents).where(and(eq(auditEvents.resourceId, t.id), eq(auditEvents.action, 'theme.archive'))))[0]!.changes).toMatchObject({ peopleReset: 1, defaultReset: true })
  })

  it('making it private sends the others back (not its owner) and the installation to auto', async () => {
    const { mia, bo } = await team()
    const t = await createTheme(mia, { ...OCEAN, shared: true }) as Saved
    const db = getDb()
    await db.update(user).set({ theme: t.id }).where(eq(user.id, bo.userId))
    await db.update(user).set({ theme: t.id }).where(eq(user.id, mia.userId))
    await db.update(instanceSettings).set({ defaultTheme: t.id })
    await updateTheme(mia, t.id, { shared: false, version: t.version })
    const themeOf = async (id: string) => (await db.select({ theme: user.theme }).from(user).where(eq(user.id, id)))[0]!.theme
    expect(await themeOf(bo.userId)).toBeNull()
    expect(await themeOf(mia.userId)).toBe(t.id)
    expect((await db.select().from(instanceSettings))[0]!.defaultTheme).toBe('auto')
  })
})

describe('behaviour 6 and safety for automations', () => {
  it('concurrent edits with the same version: the second is 409 stale', async () => {
    const { mia } = await team()
    const t = await createTheme(mia, OCEAN) as Saved
    const first = await updateTheme(mia, t.id, { name: 'Un', version: t.version }) as Saved
    expect(first.version).toBe(t.version + 1)
    await expectFail(updateTheme(mia, t.id, { name: 'Dos', version: t.version }), 409, 'stale')
  })

  it('the same Idempotency-Key creates once; preview never writes', async () => {
    const { mia } = await team()
    const a = await createTheme(mia, OCEAN, 'k-1') as Saved
    const b = await createTheme(mia, OCEAN, 'k-1') as Saved
    expect(b.id).toBe(a.id)
    expect(await count()).toBe(1)
    await createTheme(mia, { ...OCEAN, preview: true })
    await importTheme(mia, { text: JSON.stringify(await exportTheme(mia, a.id)), preview: true })
    const p = await updateTheme(mia, a.id, { colors: { text: '#111111' }, version: a.version, preview: true }) as { preview: true, contrast: { ok: boolean } }
    expect(p.contrast.ok).toBe(false)
    expect(await count()).toBe(1)
    expect((await getTheme(mia, a.id)).version).toBe(a.version)
  })

  it('colours on edit replace the theme\'s own; a new base fills the rest', async () => {
    const { mia } = await team()
    const t = await createTheme(mia, OCEAN) as Saved
    const u = await updateTheme(mia, t.id, { base: 'light', colors: { primary: '#4d5575' }, version: t.version }) as { ownColors: object, colors: Record<string, string> }
    expect(u.ownColors).toEqual({ primary: '#4d5575' })
    expect(u.colors.background).toBe(WHITESPRING_LIGHT.background)
  })
})

describe('behaviour 8: import and export', () => {
  it('export and import again give the same theme', async () => {
    const { mia } = await team()
    const t = await createTheme(mia, OCEAN) as Saved
    const out = await exportTheme(mia, t.id)
    expect(out).toEqual({ format: 'whitespring-theme/1', name: 'Oceà', base: 'dark', colors: { background: '#0b1d2a', surface: '#12293a', primary: '#7fd1ff', primaryText: '#0b1d2a' } })
    const again = await importTheme(mia, { text: JSON.stringify(out, null, 2) }) as Saved
    expect(again.id).not.toBe(t.id)
    expect(await exportTheme(mia, again.id)).toEqual(out)
    expect(await exportTheme(mia, 'nord')).toMatchObject({ format: 'whitespring-theme/1', name: 'Nord', base: 'dark' })
    expect(await errData(importTheme(mia, { text: JSON.stringify({ ...out, format: 'whitespring-theme/9' }) }))).toMatchObject({ code: 'invalid_theme', path: 'format' })
    expect(await errData(importTheme(mia, { text: JSON.stringify({ ...out, colors: { ...out.colors, glow: '#ffffff' } }) }))).toMatchObject({ code: 'invalid_theme', path: 'colors.glow' })
  })

  it('reads a DaisyUI 5 CSS block (oklch included) and says what it ignored', async () => {
    const { mia } = await team()
    const css = `@plugin "daisyui/theme" {
      name: "mytheme";
      default: true;
      color-scheme: light;
      /* page and cards */
      --color-base-100: oklch(100% 0 0);
      --color-base-200: #F5F5F5;
      --color-base-300: oklch(0% 0 0);
      --color-base-content: #1f2937;
      --color-primary: oklch(45.2% 0.313 264.05);
      --color-primary-content: #fff;
      --color-secondary: #f000b8;
      --color-error: rgb(200 0 0);
      --radius-box: 1rem;
    }`
    const p = await importTheme(mia, { text: css, preview: true }) as { name: string, base: string, ownColors: object, source: string, ignored: { key: string, reason: string }[] }
    expect(p).toMatchObject({ name: 'mytheme', base: 'light', source: 'daisyui' })
    expect(p.ownColors).toEqual({ background: '#f5f5f5', surface: '#ffffff', text: '#1f2937', line: '#000000', primary: '#0000ff', primaryText: '#ffffff' })
    expect(p.ignored).toEqual([
      { key: 'default', reason: 'unknown_key' }, { key: '--color-secondary', reason: 'unknown_key' },
      { key: '--color-error', reason: 'unreadable_value' }, { key: '--radius-box', reason: 'unknown_key' },
    ])
    const saved = await importTheme(mia, { text: css, name: 'Daisy', shared: true }) as Saved & { name: string, shared: boolean, ignored: unknown[] }
    expect(saved).toMatchObject({ name: 'Daisy', shared: true })
    expect(saved.ignored).toHaveLength(4)
  })

  it('reads a DaisyUI theme as JSON (flat or under its name); unreadable text is invalid_theme', async () => {
    const { mia } = await team()
    const flat = await importTheme(mia, { text: JSON.stringify({ '--color-base-200': '#1d232a', '--color-base-100': '#2a323c', '--color-base-content': '#e5e7eb', 'color-scheme': 'dark' }), preview: true }) as { base: string, name: string, ownColors: object }
    expect(flat).toMatchObject({ base: 'dark', name: 'Tema importat', ownColors: { background: '#1d232a', surface: '#2a323c', text: '#e5e7eb' } })
    const named = await importTheme(mia, { text: JSON.stringify({ night: { 'color-base-200': '#0f172a', 'color-base-content': '#e2e8f0' } }), preview: true }) as { base: string, name: string }
    expect(named).toMatchObject({ name: 'night', base: 'dark' }) // no color-scheme: a dark page makes it dark
    for (const text of ['hola', '[1,2]', '@media print { a: b; }', '{}'])
      expect(await errData(importTheme(mia, { text }))).toMatchObject({ code: 'invalid_theme', path: 'text' })
    expect(await errData(importTheme(mia, { text: `{"name":"x","--color-base-100":"${'#fff'.padEnd(21_000, ' ')}"}` }))).toMatchObject({ code: 'invalid_theme', path: 'text' })
    expect(await count()).toBe(0)
  })
})

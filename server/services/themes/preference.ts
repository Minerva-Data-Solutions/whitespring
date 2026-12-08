// A person's theme and the installation's default (v0.34.0, spec `themes` decisions 2, 4 and 12): which ids may be
// chosen, and which theme a person actually sees. `user.theme` and `instance_settings.default_theme` are text (a preset
// id or a theme uuid), checked here, not by a foreign key: a theme archived or no longer shared since it was chosen
// simply stops applying and the next one down is used (own choice → installation default → `auto`).
import { sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../../database'
import type { ThemeBase, ThemeColors } from '../../database/schema'
import { fail } from '../errors'
import { resolveColors } from './colors'
import { themeCss } from './css'
import { isPresetId, presetById } from './presets'
import { findVisibleTheme } from './themes'

/** What the page needs to draw a theme before it paints: `data-theme`, its base and the window colour. */
export interface ActiveTheme {
  /** A preset id, or the uuid of a theme of one's own or shared. */
  id: string
  /** null for `auto` (it follows the system). */
  base: ThemeBase | null
  /** The surface colour (the installed app's window and the browser bar); null for `auto` (one per system scheme). */
  surface: string | null
  /**
   * A theme of one's own: its CSS (`:root[data-theme="custom"]{…}`), generated here from its validated colours only
   * (never its name or any other text), for the page's <style> on server render (decisions 9 and 12). null for presets.
   */
  css: string | null
}

export const AUTO_THEME: ActiveTheme = { id: 'auto', base: null, surface: null, css: null }

/**
 * A non-archived theme `userId` may pick: their own or shared with the team (the same rule as the API's, `findVisibleTheme`).
 * `sharedOnly` for the installation's default.
 */
async function visibleTheme(db: DbOrTx, id: string, userId: string, sharedOnly = false) {
  const t = await findVisibleTheme({ userId }, id, db)
  return t && !t.archivedAt && (!sharedOnly || t.shared) ? t : null
}

function activeOf(t: { id: string, base: ThemeBase, colors: ThemeColors }): ActiveTheme {
  const colors = resolveColors(t.base, t.colors)
  return { id: t.id, base: t.base, surface: colors.surface, css: themeCss(t.base, colors) }
}

function presetActive(id: string): ActiveTheme {
  const p = presetById(id)
  return !p || p.id === 'auto' ? AUTO_THEME : { id: p.id, base: p.base, surface: p.colors.surface, css: null }
}

/**
 * The theme a person sees: their own choice while it is still theirs to pick, else the installation's default while
 * it is still shared, else `auto`. Client users never get one (the portal is always Whitespring, decision 11).
 */
export async function resolveActiveTheme(db: DbOrTx, userId: string, own: string | null, installationDefault: string | null): Promise<ActiveTheme> {
  for (const [id, sharedOnly] of [[own, false], [installationDefault, true]] as const) {
    if (!id) continue
    if (isPresetId(id)) return presetActive(id)
    const t = await visibleTheme(db, id, userId, sharedOnly)
    if (t) return activeOf(t)
  }
  return AUTO_THEME
}

/** A person's choice: a preset id, or the uuid of a theme they can see (else 400 theme_not_found); null = the default. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function assertChoosableTheme(id: string | null, userId: string, db: DbOrTx = getDb()) {
  if (id === null || isPresetId(id)) return
  if (UUID.test(id)) await db.execute(sql`select 1 from themes where id = ${id} for share`)
  if (!await visibleTheme(db, id, userId)) fail(400, 'theme_not_found')
}

/**
 * The installation's default: a preset id, or a shared theme. The admin's own private theme is `theme_not_shared`;
 * someone else's private one does not exist for them (`theme_not_found`).
 */
export async function assertDefaultTheme(id: string, adminId: string, db: DbOrTx = getDb()) {
  if (isPresetId(id)) return
  if (UUID.test(id)) await db.execute(sql`select 1 from themes where id = ${id} for share`)
  const t = await visibleTheme(db, id, adminId)
  if (!t) fail(400, 'theme_not_found')
  if (!t.shared) fail(400, 'theme_not_shared')
}

/** The installation's default as the login page may show it: only a preset (a shared theme is the team's). */
export const publicDefaultTheme = (id: string) => (isPresetId(id) ? id : null)

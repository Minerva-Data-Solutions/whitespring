// A person's theme and the installation's default (v0.34.0, spec `themes` decisions 2, 4 and 12): which ids may be
// chosen, and which theme a person actually sees. `user.theme` and `instance_settings.default_theme` are text (a preset
// id or a theme uuid), checked here, not by a foreign key: a theme archived or no longer shared since it was chosen
// simply stops applying and the next one down is used (own choice → installation default → `auto`).
import { and, eq, isNull, or } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../../database'
import { themes, type ThemeBase } from '../../database/schema'
import { fail } from '../errors'
import { isPresetId, presetById, WHITESPRING_DARK, WHITESPRING_LIGHT } from './presets'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** What the page needs to draw a theme before it paints: `data-theme`, its base and the window colour. */
export interface ActiveTheme {
  /** A preset id, or the uuid of a theme of one's own or shared. */
  id: string
  /** null for `auto` (it follows the system). */
  base: ThemeBase | null
  /** The surface colour (the installed app's window and the browser bar); null for `auto` (one per system scheme). */
  surface: string | null
}

export const AUTO_THEME: ActiveTheme = { id: 'auto', base: null, surface: null }

/** A non-archived theme `userId` may pick: their own or shared with the team. `sharedOnly` for the installation's default. */
async function visibleTheme(db: DbOrTx, id: string, userId: string | null, sharedOnly = false) {
  if (!UUID.test(id)) return null
  const who = sharedOnly || !userId ? eq(themes.shared, true) : or(eq(themes.shared, true), eq(themes.ownerId, userId))
  const [t] = await db.select({ id: themes.id, base: themes.base, colors: themes.colors, shared: themes.shared }).from(themes)
    .where(and(eq(themes.id, id), isNull(themes.archivedAt), who))
  return t ?? null
}

function activeOf(t: { id: string, base: ThemeBase, colors: { surface?: string } }): ActiveTheme {
  return { id: t.id, base: t.base, surface: t.colors.surface ?? (t.base === 'dark' ? WHITESPRING_DARK : WHITESPRING_LIGHT).surface }
}

function presetActive(id: string): ActiveTheme {
  const p = presetById(id)
  return !p || p.id === 'auto' ? AUTO_THEME : { id: p.id, base: p.base, surface: p.colors.surface }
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
export async function assertChoosableTheme(id: string | null, userId: string, db: DbOrTx = getDb()) {
  if (id === null || isPresetId(id)) return
  if (!await visibleTheme(db, id, userId)) fail(400, 'theme_not_found')
}

/**
 * The installation's default: a preset id, or a shared theme. The admin's own private theme is `theme_not_shared`;
 * someone else's private one does not exist for them (`theme_not_found`).
 */
export async function assertDefaultTheme(id: string, adminId: string, db: DbOrTx = getDb()) {
  if (isPresetId(id)) return
  const t = await visibleTheme(db, id, adminId)
  if (!t) fail(400, 'theme_not_found')
  if (!t.shared) fail(400, 'theme_not_shared')
}

/** The installation's default as the login page may show it: only a preset (a shared theme is the team's). */
export const publicDefaultTheme = (id: string) => (isPresetId(id) ? id : null)

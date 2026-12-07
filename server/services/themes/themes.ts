// Own themes (v0.34.0, spec `themes` decisions 4–9 and 13, behaviours 1–6 and 8): anyone internal (person or agent)
// creates them; they are private until shared with the internal team. Only the owner manages a private theme; a shared
// one, its owner or an admin. Someone else's private theme does not exist for me (404 `theme_not_found`). Presets are
// read-only (403 `forbidden` on any change). Archiving (never deleting) or un-sharing a theme that people chose sends
// them back to the installation's default, and the installation back to `auto` if it was its default.
import { and, asc, eq, isNotNull, isNull, ne, or, sql } from 'drizzle-orm'
import { getDb, type DbOrTx, type Tx } from '../../database'
import { instanceSettings, themes, user } from '../../database/schema'
import type { ThemeBase } from '../../database/schema/themes'
import { requireInternal, type Actor } from '../access/actor'
import { audit } from '../audit'
import { fail } from '../errors'
import { onceByKey } from '../idempotency'
import { ownColors, resolveColors } from './colors'
import { contrastReport, failedSummary, type ContrastCheck } from './contrast'
import { themeVariables } from './css'
import { readThemeText, THEME_FORMAT, type IgnoredKey } from './import'
import { isPresetId, PRESETS, presetById, type Preset } from './presets'
import { validateTheme, type ThemeFields } from './validate'

type Row = typeof themes.$inferSelect
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const notFound = (): never => fail(404, 'theme_not_found')
const visible = (actor: Pick<Actor, 'userId'>) => or(eq(themes.ownerId, actor.userId), eq(themes.shared, true))!
const canManage = (actor: Actor, t: Pick<Row, 'ownerId' | 'shared'>) => t.ownerId === actor.userId || (t.shared && actor.role === 'admin')

/**
 * A theme row `actor` may see (theirs or shared, archived included), or null. Never a preset: check `isPresetId` first.
 * The one rule of who sees a theme: the API (here) and the theme a person is drawn with (preference.ts) both use it.
 */
export async function findVisibleTheme(actor: Pick<Actor, 'userId'>, id: string, db: DbOrTx = getDb()) {
  if (!UUID.test(id)) return null
  const [t] = await db.select().from(themes).where(and(eq(themes.id, id), visible(actor)))
  return t ?? null
}

async function manageable(actor: Actor, id: string, tx: Tx) {
  requireInternal(actor)
  if (isPresetId(id)) fail(403, 'forbidden')
  if (!UUID.test(id)) notFound()
  const [t] = await tx.select().from(themes).where(and(eq(themes.id, id), visible(actor))).for('update')
  if (!t) notFound()
  if (!canManage(actor, t!)) fail(403, 'forbidden')
  return t!
}

// ---- what the API returns

function presetDto(p: Preset) {
  return {
    id: p.id, name: p.name, base: p.base, colors: p.colors, ownColors: {}, preset: true, ownerId: null, ownerName: null, shared: false,
    archivedAt: null, version: null, mine: false, canManage: false, updatedAt: null,
  }
}

function rowDto(actor: Actor, t: Row, ownerName: string | null) {
  return {
    id: t.id, name: t.name, base: t.base, colors: resolveColors(t.base, t.colors), ownColors: ownColors(t.colors), preset: false,
    ownerId: t.ownerId, ownerName, shared: t.shared, archivedAt: t.archivedAt?.toISOString() ?? null, version: t.version,
    mine: t.ownerId === actor.userId, canManage: canManage(actor, t), updatedAt: t.updatedAt.toISOString(),
  }
}

async function ownerName(db: DbOrTx, ownerId: string) {
  const [u] = await db.select({ name: user.name }).from(user).where(eq(user.id, ownerId))
  return u?.name ?? null
}

/** What `preview: true` returns: the theme as it would be saved, its CSS variables and the contrast report. Nothing is written. */
function previewDto(f: ThemeFields, extra: { source?: 'whitespring' | 'daisyui', ignored?: IgnoredKey[] } = {}) {
  const colors = resolveColors(f.base, f.colors)
  return { preview: true as const, name: f.name, base: f.base, colors, ownColors: f.colors, variables: themeVariables(f.base, colors), contrast: contrastReport(colors), ...extra }
}

/** Refuses a theme whose text or button text is under 4.5:1 (`theme_contrast` with every check); returns the warnings. */
function requireContrast(f: ThemeFields): ContrastCheck[] {
  const report = contrastReport(resolveColors(f.base, f.colors))
  if (!report.ok) fail(400, 'theme_contrast', { checks: report.checks, failed: failedSummary(report) })
  return report.warnings
}

// ---- reading

/** Presets first, then mine and the shared ones by name. `archived`: only my archived themes (no presets). */
export async function listThemes(actor: Actor, f: { archived?: boolean } = {}) {
  requireInternal(actor)
  const rows = await getDb().select({ t: themes, ownerName: user.name }).from(themes).innerJoin(user, eq(user.id, themes.ownerId))
    .where(f.archived ? and(eq(themes.ownerId, actor.userId), isNotNull(themes.archivedAt)) : and(visible(actor), isNull(themes.archivedAt)))
    .orderBy(asc(themes.name), asc(themes.createdAt))
  return [...(f.archived ? [] : PRESETS.map(presetDto)), ...rows.map(r => rowDto(actor, r.t, r.ownerName))]
}

export async function getTheme(actor: Actor, id: string) {
  requireInternal(actor)
  const p = presetById(id)
  if (p) return presetDto(p)
  const t = await findVisibleTheme(actor, id)
  if (!t) notFound()
  return rowDto(actor, t!, await ownerName(getDb(), t!.ownerId))
}

/** Whitespring's own JSON (`whitespring-theme/1`): what import reads back as the same theme. A preset exports every colour. */
export async function exportTheme(actor: Actor, id: string) {
  const t = await getTheme(actor, id)
  return { format: THEME_FORMAT, name: t.name, base: t.base, colors: t.preset ? t.colors : t.ownColors }
}

// ---- writing

export interface ThemeInput { name: string, base: ThemeBase, colors?: Record<string, string>, shared?: boolean, preview?: boolean }

async function insertTheme(actor: Actor, f: ThemeFields, shared: boolean, key: string | undefined, imported?: { source: string, ignored: IgnoredKey[] }) {
  const warnings = requireContrast(f)
  return onceByKey(actor.userId, key, imported ? 'themes.import' : 'themes.create', async (tx) => {
    const [t] = await tx.insert(themes).values({ name: f.name, base: f.base, colors: f.colors, ownerId: actor.userId, shared }).returning()
    await audit(tx, actor, 'theme.create', 'theme', t!.id, { name: f.name, base: f.base, shared, ...(imported ? { importedFrom: imported.source } : {}) })
    return { ...rowDto(actor, t!, await ownerName(tx, actor.userId)), warnings, ...(imported ? { ignored: imported.ignored } : {}) }
  })
}

/** Create (private unless `shared`). `preview: true` returns the report and writes nothing. */
export async function createTheme(actor: Actor, body: ThemeInput, key?: string) {
  requireInternal(actor)
  const f = validateTheme({ name: body.name, base: body.base, colors: body.colors ?? {} })
  if (body.preview) return previewDto(f)
  return insertTheme(actor, f, !!body.shared, key)
}

/** Import Whitespring's JSON or a DaisyUI 5 theme. `name` replaces the one in the text; `preview` writes nothing. */
export async function importTheme(actor: Actor, body: { text: string, name?: string, shared?: boolean, preview?: boolean }, key?: string) {
  requireInternal(actor)
  const read = readThemeText(body.text)
  const name = body.name ?? (typeof read.name === 'string' && read.name.trim() ? read.name : 'Tema importat')
  const f = validateTheme({ name, base: read.base, colors: read.colors })
  if (body.preview) return previewDto(f, { source: read.source, ignored: read.ignored })
  return insertTheme(actor, f, !!body.shared, key, { source: read.source, ignored: read.ignored })
}

/** Back to the installation's default for people who chose it (all, or everyone but its owner), and `auto` if it was the default. */
async function releaseTheme(tx: Tx, t: Row, keepOwner: boolean) {
  const people = await tx.update(user).set({ theme: null })
    .where(and(eq(user.theme, t.id), keepOwner ? ne(user.id, t.ownerId) : undefined)).returning({ id: user.id })
  const def = await tx.update(instanceSettings).set({ defaultTheme: 'auto', version: sql`${instanceSettings.version} + 1`, updatedAt: new Date() })
    .where(eq(instanceSettings.defaultTheme, t.id)).returning({ id: instanceSettings.id })
  return { peopleReset: people.length, defaultReset: def.length > 0 }
}

export interface ThemePatch { name?: string, base?: ThemeBase, colors?: Record<string, string>, shared?: boolean, version: number, preview?: boolean }

/**
 * Edit name, base, colours (they replace the theme's own colours; the missing ones come from the base) or sharing.
 * Optimistic `version` (409 `stale`). `preview: true` returns the report of the result and writes nothing.
 */
export async function updateTheme(actor: Actor, id: string, body: ThemePatch) {
  return getDb().transaction(async (tx) => {
    const t = await manageable(actor, id, tx)
    const f = validateTheme({ name: body.name ?? t.name, base: body.base ?? t.base, colors: body.colors ?? t.colors })
    if (body.preview) return previewDto(f)
    const warnings = requireContrast(f)
    const shared = body.shared ?? t.shared
    const [u] = await tx.update(themes).set({ name: f.name, base: f.base, colors: f.colors, shared, version: sql`${themes.version} + 1`, updatedAt: new Date() })
      .where(and(eq(themes.id, id), eq(themes.version, body.version))).returning()
    if (!u) fail(409, 'stale')
    const fields = (['name', 'base', 'colors'] as const).filter(k => body[k] !== undefined)
    if (fields.length) await audit(tx, actor, 'theme.update', 'theme', id, { name: f.name, fields })
    if (shared !== t.shared) {
      const released = shared ? {} : await releaseTheme(tx, t, true)
      await audit(tx, actor, shared ? 'theme.share' : 'theme.unshare', 'theme', id, { name: f.name, ...released })
    }
    return { ...rowDto(actor, u!, await ownerName(tx, u!.ownerId)), warnings }
  })
}

/** Archive (kept; out of the lists and of every choice). Its owner can bring it back. */
export async function archiveTheme(actor: Actor, id: string) {
  return getDb().transaction(async (tx) => {
    const t = await manageable(actor, id, tx)
    if (t.archivedAt) return rowDto(actor, t, await ownerName(tx, t.ownerId))
    const [u] = await tx.update(themes).set({ archivedAt: new Date(), version: sql`${themes.version} + 1`, updatedAt: new Date() }).where(eq(themes.id, id)).returning()
    await audit(tx, actor, 'theme.archive', 'theme', id, { name: t.name, ...await releaseTheme(tx, t, false) })
    return rowDto(actor, u!, await ownerName(tx, u!.ownerId))
  })
}

export async function restoreTheme(actor: Actor, id: string) {
  return getDb().transaction(async (tx) => {
    const t = await manageable(actor, id, tx)
    if (!t.archivedAt) return rowDto(actor, t, await ownerName(tx, t.ownerId))
    const [u] = await tx.update(themes).set({ archivedAt: null, version: sql`${themes.version} + 1`, updatedAt: new Date() }).where(eq(themes.id, id)).returning()
    await audit(tx, actor, 'theme.restore', 'theme', id, { name: t.name })
    return rowDto(actor, u!, await ownerName(tx, u!.ownerId))
  })
}

// Reading a theme from text (v0.34.0, spec `themes` decision 6, behaviour 8): Whitespring's own JSON
// (`whitespring-theme/1`, what GET /themes/{id}?format=export returns) or a DaisyUI 5 theme, as the CSS block
// `@plugin "daisyui/theme" { … }` or as JSON with the same keys. DaisyUI colours may be hex or `oklch(...)` (converted
// exactly to hex); keys and values that do not map to a Whitespring colour are reported as ignored, never guessed.
// The result is not validated yet: the caller runs `validateTheme` on it.
import { THEME_BASES, type ThemeBase, type ThemeColorKey } from '../../database/schema/themes'
import { fail } from '../errors'
import { readColor } from './colors'
import { luminance } from './contrast'

export const THEME_FORMAT = 'whitespring-theme/1'
export const IMPORT_MAX_BYTES = 20 * 1024

export interface IgnoredKey { key: string, reason: 'unknown_key' | 'unreadable_value' }
export interface ReadTheme { source: 'whitespring' | 'daisyui', name: unknown, base: unknown, colors: unknown, ignored: IgnoredKey[] }

/** DaisyUI 5 variable (without `--`) → Whitespring colour. */
const DAISY: Record<string, ThemeColorKey> = {
  'color-base-200': 'background', 'color-base-100': 'surface', 'color-base-content': 'text', 'color-base-300': 'line',
  'color-primary': 'primary', 'color-primary-content': 'primaryText', 'color-accent': 'accent',
  'color-success': 'success', 'color-warning': 'warning', 'color-error': 'error',
}
const keyOf = (k: string) => k.trim().toLowerCase().replace(/^--/, '')
const isDaisyKey = (k: string) => keyOf(k) in DAISY || keyOf(k) === 'color-scheme' || keyOf(k) === 'name'

const unreadable = (): never => fail(400, 'invalid_theme', { path: 'text', issues: [{ path: 'text', code: 'unreadable' }] })

export function readThemeText(text: string): ReadTheme {
  if (Buffer.byteLength(text, 'utf8') > IMPORT_MAX_BYTES) fail(400, 'invalid_theme', { path: 'text', issues: [{ path: 'text', code: 'too_big' }] })
  const t = text.trim()
  let json: unknown
  if (t.startsWith('{')) {
    try { json = JSON.parse(t) }
    catch { json = undefined }
  }
  if (json !== undefined) {
    if (!json || typeof json !== 'object' || Array.isArray(json)) return unreadable()
    const o = json as Record<string, unknown>
    if ('format' in o) return ownFormat(o)
    return fromDaisy(daisyObject(o))
  }
  return fromDaisy(daisyCss(t))
}

function ownFormat(o: Record<string, unknown>): ReadTheme {
  if (o.format !== THEME_FORMAT) fail(400, 'invalid_theme', { path: 'format', issues: [{ path: 'format', code: 'invalid_value' }] })
  const ignored = Object.keys(o).filter(k => !['format', 'name', 'base', 'colors'].includes(k)).map(key => ({ key, reason: 'unknown_key' as const }))
  return { source: 'whitespring', name: o.name, base: o.base, colors: o.colors ?? {}, ignored }
}

/** A DaisyUI theme as JSON: its keys directly, or `{ "<name>": { … } }` (a themes map with one theme). */
function daisyObject(o: Record<string, unknown>): [string, unknown][] {
  const entries = Object.entries(o)
  if (!entries.some(([k]) => isDaisyKey(k)) && entries.length === 1 && entries[0]![1] && typeof entries[0]![1] === 'object' && !Array.isArray(entries[0]![1])) {
    const [name, inner] = entries[0]! as [string, Record<string, unknown>]
    return [...('name' in inner ? [] : [['name', name] as [string, unknown]]), ...Object.entries(inner)]
  }
  return entries
}

/** `@plugin "daisyui/theme" { name: "x"; --color-base-100: …; }` (or just the declarations). */
function daisyCss(t: string): [string, unknown][] {
  const css = t.replace(/\/\*[\s\S]*?\*\//g, '').trim()
  let body = css
  const open = css.indexOf('{')
  if (open >= 0) {
    const close = css.lastIndexOf('}')
    const before = css.slice(0, open).trim()
    if (close < open || css.slice(close + 1).trim() || (before && !/^@plugin\s+["']daisyui\/theme["']$/.test(before))) return unreadable()
    body = css.slice(open + 1, close)
  }
  const decls = body.split(';').map(d => d.trim()).filter(Boolean)
  if (!decls.length) return unreadable()
  return decls.map((d) => {
    const i = d.indexOf(':')
    if (i <= 0) return unreadable()
    return [d.slice(0, i).trim(), d.slice(i + 1).trim().replace(/^(["'])(.*)\1$/, '$2')] as [string, unknown]
  })
}

function fromDaisy(entries: [string, unknown][]): ReadTheme {
  const colors: Partial<Record<ThemeColorKey, string>> = {}
  const ignored: IgnoredKey[] = []
  let name: unknown
  let base: ThemeBase | undefined
  for (const [rawKey, value] of entries) {
    const k = keyOf(rawKey)
    if (k === 'name') { name = value; continue }
    if (k === 'color-scheme') {
      if (typeof value === 'string' && (THEME_BASES as readonly string[]).includes(value.trim().toLowerCase())) base = value.trim().toLowerCase() as ThemeBase
      else ignored.push({ key: rawKey, reason: 'unreadable_value' })
      continue
    }
    const target = DAISY[k]
    if (!target) { ignored.push({ key: rawKey, reason: 'unknown_key' }); continue }
    const hex = typeof value === 'string' ? readColor(value) : null
    if (hex) colors[target] = hex
    else ignored.push({ key: rawKey, reason: 'unreadable_value' })
  }
  if (!Object.keys(colors).length && name === undefined && !base) return unreadable()
  // Without `color-scheme`, a dark page colour (relative luminance under 0.2) makes it a dark theme.
  const page = colors.background ?? colors.surface
  return { source: 'daisyui', name, base: base ?? (page && luminance(page) < 0.2 ? 'dark' : 'light'), colors, ignored }
}

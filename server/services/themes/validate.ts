// Validation of a theme (v0.34.0, spec `themes` decisions 5 and 9, behaviour 1): a plain-text name of 1–60
// characters, a base, and only colours of the closed list as `#rgb`/`#rrggbb` (kept as lower-case `#rrggbb`).
// Anything else is `400 invalid_theme` with the paths; nothing else ever reaches the CSS.
import { z } from 'zod'
import { THEME_BASES, THEME_COLOR_KEYS, type ThemeBase, type ThemeColors } from '../../database/schema/themes'
import { fail } from '../errors'
import { normalizeHex, ownColors } from './colors'

const Hex = z.string().trim().regex(/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i).transform(normalizeHex)
export const ThemeName = z.string().trim().min(1).max(60).regex(/^[^\p{Cc}]*$/u)
const Colors = z.strictObject(Object.fromEntries(THEME_COLOR_KEYS.map(k => [k, Hex.optional()])) as Record<typeof THEME_COLOR_KEYS[number], z.ZodOptional<typeof Hex>>)
const Theme = z.object({ name: ThemeName, base: z.enum(THEME_BASES), colors: Colors.default({}) })

export interface ThemeFields { name: string, base: ThemeBase, colors: ThemeColors }

/** A theme's fields, validated and normalised; `400 invalid_theme` with `issues` (and the first `path`) otherwise. */
export function validateTheme(raw: unknown): ThemeFields {
  const r = Theme.safeParse(raw)
  if (!r.success) {
    const issues = r.error.issues.flatMap(i => (i.code === 'unrecognized_keys'
      ? i.keys.map(k => ({ path: [...i.path, k].join('.'), code: 'unknown_key' }))
      : [{ path: i.path.join('.'), code: i.code }]))
    fail(400, 'invalid_theme', { path: issues[0]?.path ?? '', issues })
  }
  return { name: r.data!.name, base: r.data!.base, colors: ownColors(r.data!.colors as ThemeColors) }
}

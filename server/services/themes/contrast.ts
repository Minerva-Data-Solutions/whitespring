// Contrast of a theme (v0.34.0, spec `themes` decision 8), WCAG 2 relative luminance. Pure: the editor's report
// (OR-3, through `preview`), the presets' test (OR-1) and the service's refusal all use `contrastReport`.
import type { ThemeColorKey } from '../../database/schema/themes'
import { rgbOf } from './colors'
import type { ResolvedColors } from './presets'

export interface ContrastCheck {
  /** `foreground/background`, as keys of the theme, e.g. `text/background`. */
  pair: `${ThemeColorKey}/${ThemeColorKey}`
  /** Rounded down to two decimals (never shows a pass that is not one). */
  ratio: number
  minimum: number
  ok: boolean
  /** required: below the minimum the theme is refused (`theme_contrast`); otherwise it is saved with a warning. */
  required: boolean
}
export interface ContrastReport { ok: boolean, checks: ContrastCheck[], warnings: ContrastCheck[] }

const channel = (c: number) => {
  const s = c / 255
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}
export function luminance(hex: string) {
  const [r, g, b] = rgbOf(hex)
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}
export function contrastRatio(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

const TONES = ['toneSky', 'toneSage', 'toneSand', 'toneRose', 'toneLilac', 'toneTeal'] as const
const RULES: [ThemeColorKey, ThemeColorKey, number, boolean][] = [
  ['text', 'background', 4.5, true],
  ['text', 'surface', 4.5, true],
  ['primaryText', 'primary', 4.5, true],
  ['line', 'background', 3, false],
  ['focus', 'background', 3, false],
  ...TONES.map(t => ['text', t, 4.5, false] as [ThemeColorKey, ThemeColorKey, number, boolean]),
]

/** Every check of a resolved theme; `ok` = no required check fails; `warnings` = the advisory ones that fail. */
export function contrastReport(colors: ResolvedColors): ContrastReport {
  const checks = RULES.map(([fg, bg, minimum, required]) => {
    const exact = contrastRatio(colors[fg], colors[bg])
    return { pair: `${fg}/${bg}` as const, ratio: Math.floor(exact * 100) / 100, minimum, ok: exact >= minimum, required }
  })
  return { ok: checks.every(c => c.ok || !c.required), checks, warnings: checks.filter(c => !c.ok && !c.required) }
}

/** One line for clients that only read scalar error details (MCP): `text/background 3.21:1 < 4.5:1; …`. */
export const failedSummary = (r: ContrastReport) =>
  r.checks.filter(c => c.required && !c.ok).map(c => `${c.pair} ${c.ratio}:1 < ${c.minimum}:1`).join('; ')

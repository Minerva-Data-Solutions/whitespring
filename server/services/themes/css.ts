// CSS of a person's own theme (v0.34.0, spec `themes` decisions 9 and 12): built here from validated hex values only,
// never from text a person wrote. OR-3 puts it in a <style> on server render, with `data-theme="custom"` on <html>.
// The variables are the ones the preset themes set in app/assets/css/main.css (DaisyUI's `--color-*` plus ours).
import type { ThemeBase } from '../../database/schema/themes'
import { isHex, normalizeHex, rgbOf } from './colors'
import { contrastRatio } from './contrast'
import type { ResolvedColors } from './presets'

export const CUSTOM_THEME_SELECTOR = ':root[data-theme="custom"]'

/** Whichever of the theme's text and surface reads better on `bg` (the `-content` of a colour DaisyUI needs). */
const contentOn = (bg: string, c: ResolvedColors) => (contrastRatio(c.text, bg) >= contrastRatio(c.surface, bg) ? c.text : c.surface)

/** `a` over `b` at `t` (0–1), mixed in sRGB: a hex colour, so the CSS stays made of hex values only. */
const mixHex = (a: string, b: string, t: number) => {
  const [x, y] = [rgbOf(a), rgbOf(b)]
  return `#${x.map((v, i) => Math.round(v * t + y[i]! * (1 - t)).toString(16).padStart(2, '0')).join('')}`
}

/**
 * The colour roles of a dark theme (colors v2, the same as the dark presets in app/assets/css/main.css): surfaces get a
 * quiet edge, the selected item a tint of the primary (never below 4.5:1 for the text) with a mark, «now» its own colour,
 * and the shadow goes dark. Only hex values (the page checks it); what needs a percentage or transparency (the veil,
 * pill edges, clash washes) keeps the defaults of `:root`. Light themes keep all of `:root` (Whitespring's ink).
 */
function darkRoles(c: ResolvedColors): [string, string][] {
  // The strongest tint up to 20 %, in 5 % steps, that keeps the text at 4.5:1 (none at all if no tint does).
  const t = [0.2, 0.15, 0.1, 0.05].find(x => contrastRatio(c.text, mixHex(c.primary, c.surface, x)) >= 4.5) ?? 0
  const selected = mixHex(c.primary, c.surface, t)
  return [
    ['--edge', mixHex(c.line, c.surface, 0.45)], ['--edge-ink', c.line], ['--btn-edge', mixHex(c.line, c.surface, 0.6)],
    ['--raise', mixHex(c.text, c.surface, 0.05)], ['--sel-bg', selected], ['--sel-fg', c.text], ['--sel-sub-bg', selected], ['--tone-now', mixHex(c.primary, c.surface, t * 0.4)],
    ['--sel-edge', mixHex(c.primary, c.surface, 0.7)], ['--bar', c.primary], ['--meter', c.primary], ['--meter-over', c.error],
    ['--now-edge', mixHex(c.line, c.surface, 0.45)], ['--sel-mark', c.primary], ['--tab-mark', c.primary],
    ['--surface-raised', mixHex(c.text, c.surface, 0.06)], ['--chrome', c.background], ['--field-line', c.line],
    ['--hatch', mixHex(c.text, c.surface, 0.09)],
    // The current menu row's shadow: a black one vanishes on dark, so a solid step of the line (main.css › --nav-card-ink).
    ['--nav-card-ink', mixHex(c.line, c.background, 0.55)],
    // «Now» in the theme's warning colour when it reads as a line (3:1), else in the text colour; never the incident red.
    ['--now', contrastRatio(c.warning, c.surface) >= 3 ? c.warning : c.text],
    // The attention list: neutral rows, the severity as a 3 px mark.
    ['--att-high', c.surface], ['--att-mid', c.surface], ['--att-low', c.surface], ['--att-high-mark', c.error],
    ['--att-mid-mark', mixHex(c.warning, c.surface, 0.62)],
  ]
}

/**
 * The CSS custom properties of a resolved theme, plus `color-scheme`. Throws if any value is not a hex colour (never
 * reached: input is validated). The editor's preview (OR-3) sets them on its sample; `themeCss` writes them for a page.
 */
export function themeVariables(base: ThemeBase, colors: ResolvedColors): Record<string, string> {
  for (const v of Object.values(colors)) if (!isHex(v)) throw new Error('themeCss: not a hex colour')
  const c = Object.fromEntries(Object.entries(colors).map(([k, v]) => [k, normalizeHex(v)])) as ResolvedColors
  const vars: [string, string][] = [
    ['--color-base-100', c.surface], ['--color-base-200', c.background], ['--color-base-300', c.line], ['--color-base-content', c.text],
    ['--color-primary', c.primary], ['--color-primary-content', c.primaryText],
    ['--color-secondary', c.line], ['--color-secondary-content', contentOn(c.line, c)],
    ['--color-accent', c.accent], ['--color-accent-content', contentOn(c.accent, c)],
    ['--color-neutral', c.text], ['--color-neutral-content', c.background],
    ['--color-info', c.primary], ['--color-info-content', c.primaryText],
    ['--color-success', c.success], ['--color-success-content', contentOn(c.success, c)],
    ['--color-warning', c.warning], ['--color-warning-content', contentOn(c.warning, c)],
    ['--color-error', c.error], ['--color-error-content', contentOn(c.error, c)],
    ['--tone-sky', c.toneSky], ['--tone-sage', c.toneSage], ['--tone-sand', c.toneSand], ['--tone-rose', c.toneRose], ['--tone-lilac', c.toneLilac], ['--tone-teal', c.toneTeal],
    ['--focus', c.focus], ['--late', c.error],
    // Light themes draw the hard shadow in the text colour; dark ones in black, as the dark presets do.
    ['--shadow-ink', base === 'dark' ? 'rgba(0, 0, 0, .5)' : c.text],
    ...(base === 'dark' ? darkRoles(c) : []),
  ]
  return Object.fromEntries([['color-scheme', base === 'dark' ? 'dark' : 'light'], ...vars])
}

/** `:root[data-theme="custom"]{…}` for a resolved theme: what the server render puts in a <style>. */
export const themeCss = (base: ThemeBase, colors: ResolvedColors) =>
  `${CUSTOM_THEME_SELECTOR}{${Object.entries(themeVariables(base, colors)).map(([k, v]) => `${k}:${v}`).join(';')}}`

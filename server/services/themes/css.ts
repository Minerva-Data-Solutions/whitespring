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

/**
 * The CSS custom properties of a resolved theme, plus `color-scheme`. Throws if any value is not a hex colour (never
 * reached: input is validated). The editor's preview (OR-3) sets them on its sample; `themeCss` writes them for a page.
 */
export function themeVariables(base: ThemeBase, colors: ResolvedColors): Record<string, string> {
  for (const v of Object.values(colors)) if (!isHex(v)) throw new Error('themeCss: not a hex colour')
  const c = Object.fromEntries(Object.entries(colors).map(([k, v]) => [k, normalizeHex(v)])) as ResolvedColors
  const [r, g, b] = rgbOf(c.text)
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
    // Light themes draw the hard shadow in the text colour; dark ones soften it, as Whitespring dark does.
    ['--shadow-ink', base === 'dark' ? `rgba(${r}, ${g}, ${b}, .32)` : c.text],
  ]
  return Object.fromEntries([['color-scheme', base === 'dark' ? 'dark' : 'light'], ...vars])
}

/** `:root[data-theme="custom"]{…}` for a resolved theme: what the server render puts in a <style>. */
export const themeCss = (base: ThemeBase, colors: ResolvedColors) =>
  `${CUSTOM_THEME_SELECTOR}{${Object.entries(themeVariables(base, colors)).map(([k, v]) => `${k}:${v}`).join(';')}}`

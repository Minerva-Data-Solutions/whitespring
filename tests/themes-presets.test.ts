// v0.34.0 themes OR-1: every preset meets the contrast rules (spec decision 8 and the incident colour), and the CSS in
// app/assets/css/main.css carries exactly the values of shared/utils/theme-presets.ts.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { contrastRatio } from '../shared/utils/contrast'
import { THEME_PRESET_IDS, THEME_PRESETS, type ThemePreset } from '../shared/utils/theme-presets'
import { THEME_COLOR_KEYS } from '../server/database/schema/themes'
import { PRESETS } from '../server/services/themes/presets'
import { themeVariables } from '../server/services/themes/css'
import { resolveColors } from '../server/services/themes/colors'

const css = readFileSync(join(__dirname, '../app/assets/css/main.css'), 'utf8')

/** `--name: value;` pairs of a block body. */
const vars = (body: string) => Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(m => [m[1]!, m[2]!.trim().toLowerCase()]))
/** The DaisyUI theme block named `name`. */
function daisy(name: string) {
  const block = [...css.matchAll(/@plugin "daisyui\/theme" \{([^}]*)\}/g)].map(m => m[1]!).find(b => b.includes(`name: "${name}";`))
  return block ? { ...vars(block), scheme: /color-scheme: (\w+);/.exec(block)?.[1] } : null
}
/** The app's tokens for a theme: the `:root` defaults, then the theme's own `:root[data-theme="…"]` block. */
function tokens(id: string) {
  const root = /\n:root, \[data-theme-sample\] \{([^}]*)\}/.exec(css)![1]!
  const own = new RegExp(`\\n:root\\[data-theme="${id}"\\] \\{([^}]*)\\}`).exec(css)?.[1] ?? ''
  return { ...vars(root), ...vars(own) }
}
/** Text at `alpha` over a background, as the browser composes `color-mix(… X a%, transparent)` on it. */
const over = (fg: string, bg: string, alpha: number) => `#${[1, 3, 5].map(i => Math.round(Number.parseInt(fg.slice(i, i + 2), 16) * alpha + Number.parseInt(bg.slice(i, i + 2), 16) * (1 - alpha)).toString(16).padStart(2, '0')).join('')}`

/** OKLCH hue of a hex colour, in degrees (Björn Ottosson's OKLab). */
function hue(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  const [l, m, s] = [0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b, 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b, 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b].map(Math.cbrt) as [number, number, number]
  return (Math.atan2(0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s) * 180 / Math.PI + 360) % 360
}
/** How far apart two colours' hues are, 0–180°. */
const hueGap = (a: string, b: string) => { const d = Math.abs(hue(a) - hue(b)) % 360; return d > 180 ? 360 - d : d }

/** Every contrast rule below its minimum, as `rule a/b ratio`. */
function failures(p: ThemePreset) {
  const c = p.colors
  const out: string[] = []
  const need = (rule: string, a: string, b: string, min: number) => {
    const r = contrastRatio(a, b)
    if (r < min) out.push(`${rule} ${a}/${b} ${r.toFixed(2)}`)
  }
  for (const [where, bg] of [['background', c.background], ['surface', c.surface]] as const) {
    need(`text on ${where}`, c.text, bg, 4.5)
    need(`incident (--late) on ${where}`, p.late, bg, 4.5)
    need(`focus on ${where}`, c.focus, bg, 3)
    // What the app derives from the text: secondary text (`--muted`, 76 %) and field outlines (`--field-line`, 62 %).
    need(`muted text on ${where}`, over(c.text, bg, 0.76), bg, 4.5)
    need(`field outline on ${where}`, over(c.text, bg, 0.62), bg, 3)
  }
  need('button text on primary', c.primaryText, c.primary, 4.5)
  need('line on background', c.line, c.background, 3)
  // `text-error` is the form errors' colour, on cards and fields.
  need('error text on surface', c.error, c.surface, 4.5)
  for (const tone of ['toneSky', 'toneSage', 'toneSand', 'toneRose', 'toneLilac', 'toneTeal'] as const) need(`text on ${tone}`, c.text, c[tone], 4.5)
  return out
}

describe('preset themes', () => {
  it('has the six ids, each once, with every colour of the closed list as #rrggbb', () => {
    expect(THEME_PRESETS.map(p => p.id)).toEqual([...THEME_PRESET_IDS])
    expect(PRESETS).toBe(THEME_PRESETS)
    for (const p of THEME_PRESETS) {
      expect(Object.keys(p.colors).sort()).toEqual([...THEME_COLOR_KEYS].sort())
      for (const v of [...Object.values(p.colors), p.late]) expect(v).toMatch(/^#[0-9a-f]{6}$/)
    }
  })

  it.each(THEME_PRESETS.map(p => [p.id, p] as const))('%s meets every contrast rule', (_id, p) => {
    expect(failures(p)).toEqual([])
  })

  it.each(THEME_PRESETS.filter(p => p.id !== 'auto').map(p => [p.id, p] as const))('%s: main.css has the same values', (id, p) => {
    const d = daisy(id)
    expect(d, `@plugin "daisyui/theme" named ${id}`).not.toBeNull()
    expect(d).toMatchObject({
      '--color-base-200': p.colors.background, '--color-base-100': p.colors.surface, '--color-base-300': p.colors.line,
      '--color-base-content': p.colors.text, '--color-primary': p.colors.primary, '--color-primary-content': p.colors.primaryText,
      '--color-accent': p.colors.accent, '--color-success': p.colors.success, '--color-warning': p.colors.warning, '--color-error': p.colors.error,
    })
    // The colour on each DaisyUI colour is readable too (buttons, the brand mark).
    for (const k of ['primary', 'secondary', 'accent', 'neutral', 'info', 'success', 'warning', 'error']) {
      if (k === 'accent' || (id.startsWith('whitespring') && k === 'info')) continue // accent only marks dots; Whitespring's info is unused as a fill
      expect(contrastRatio(d![`--color-${k}-content`]!, d![`--color-${k}`]!), `${k}-content on ${k}`).toBeGreaterThanOrEqual(4.5)
    }
    expect(d!.scheme).toBe(p.base)
    const t = tokens(id)
    expect(t).toMatchObject({
      '--focus': p.colors.focus, '--late': p.late,
      '--tone-sky': p.colors.toneSky, '--tone-sage': p.colors.toneSage, '--tone-sand': p.colors.toneSand,
      '--tone-rose': p.colors.toneRose, '--tone-lilac': p.colors.toneLilac, '--tone-teal': p.colors.toneTeal,
    })
  })

  it('the incident colours of Whitespring sit a hue apart from a coral brand (v0.36.2)', () => {
    // The installation's brand drives the primary of Whitespring light and «Automàtic» (an e2e and real choice: #e16c50),
    // and Whitespring's own accent is coral too: an overdue date or an over-budget fill must never read as the brand.
    for (const coral of ['#e16c50', '#e56343']) {
      for (const p of THEME_PRESETS.filter(x => x.id.startsWith('whitespring') || x.id === 'auto')) {
        for (const [what, c] of [['late', p.late], ['error', p.colors.error], ['toneRose', p.colors.toneRose]] as const) {
          expect(hueGap(c, coral), `${p.id} ${what} ${c} vs ${coral}`).toBeGreaterThanOrEqual(20)
        }
      }
    }
  })

  it('colour roles: the automatic dark copy matches the dark group, and custom dark themes only set roles :root declares', () => {
    const group = /\n:root:is\(\[data-theme="whitespring-dark"\], \[data-theme="dracula"\], \[data-theme="nord"\]\) \{([^}]*)\}/.exec(css)![1]!
    const auto = [...css.matchAll(/@media \(prefers-color-scheme: dark\) \{\s*:root:not\(\[data-theme\]\) \{([^}]*)\}/g)].map(m => vars(m[1]!))
    expect(auto).toContainEqual(vars(group))
    const declared = Object.keys(tokens('whitespring-light'))
    const custom = Object.keys(themeVariables('dark', resolveColors('dark', {}))).filter(k => k.startsWith('--') && !k.startsWith('--color-'))
    expect(custom.filter(k => !declared.includes(k))).toEqual([])
  })

  it('the brand colour only drives the Whitespring light primary (and «Automàtic» on a light system)', () => {
    const rules = [...css.matchAll(/\n([^\n{]+)\{\n\s*--color-primary: var\(--brand/g)].map(m => m[1]!.trim())
    expect(rules).toEqual([':root:not([data-theme]), :root[data-theme="whitespring-light"]'])
  })
})

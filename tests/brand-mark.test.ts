// The Whitespring mark «Biaix» (shared/utils/brand-mark.ts): one definition behind the in-app mark and the icon files.
import { readFile } from 'node:fs/promises'
import { describe, expect, it } from 'vitest'
import { MARK_COLORS, markSvg } from '../shared/utils/brand-mark'
import { contrastRatio } from '../shared/utils/contrast'
import { APP_SURFACE } from '../shared/utils/installed-app'

describe('the Whitespring mark', () => {
  it('the W stands out from the surface it is drawn on in both themes', () => {
    for (const theme of ['light', 'dark'] as const) {
      const c = MARK_COLORS[theme]
      expect(c.background).toBe(APP_SURFACE[theme]) // the paper and stone of the app
      expect(contrastRatio(c.silhouette, c.background), theme).toBeGreaterThan(4.5)
      // Each fold reads against the W it folds over (logos are exempt from 1.4.11; this keeps the drawing legible).
      expect(contrastRatio(c.retorn, c.silhouette), theme).toBeGreaterThan(1.5)
      expect(contrastRatio(c.revers, c.silhouette), theme).toBeGreaterThan(1.5)
    }
  })

  it('the theme colours and the SVG files are the ones the definition draws', async () => {
    const css = await readFile('app/assets/css/main.css', 'utf8')
    const tokens = [...css.matchAll(/--mark-silhouette: (#\w+); --mark-retorn: (#\w+); --mark-revers: (#\w+);/g)].map(m => m.slice(1))
    const { light, dark } = MARK_COLORS
    expect(tokens).toEqual([[light.silhouette, light.retorn, light.revers], ...Array(2).fill([dark.silhouette, dark.retorn, dark.revers])])
    // Regenerate with `bun scripts/default-icons.ts` when the mark changes.
    expect(await readFile('public/icons/whitespring.svg', 'utf8')).toBe(markSvg('light', { size: 512 }))
    expect(await readFile('public/icons/whitespring-dark.svg', 'utf8')).toBe(markSvg('dark', { size: 512 }))
    expect(await readFile('public/icons/whitespring-transparent.svg', 'utf8')).toBe(markSvg('light', { size: 512, background: false }))
    expect(await readFile('public/icons/whitespring-transparent-dark.svg', 'utf8')).toBe(markSvg('dark', { size: 512, background: false }))
  })
})

// The Whitespring logo «Molla» (shared/utils/brand-mark.ts): one definition behind the in-app mark and the icon files.
import { readFile } from 'node:fs/promises'
import { describe, expect, it } from 'vitest'
import { MARK_COLORS, MARK_STRANDS, MARK_STROKE, markSvg } from '../shared/utils/brand-mark'
import { contrastRatio } from '../shared/utils/contrast'

describe('the Whitespring logo', () => {
  it('the strands in front stand out from the ones behind, and both from the tile', () => {
    const { tile, back, front } = MARK_COLORS
    expect(contrastRatio(front, back)).toBeGreaterThan(10)
    expect(contrastRatio(back, tile)).toBeGreaterThan(4.5)
    // Logos are exempt from 1.4.11; this keeps the drawing legible.
    expect(contrastRatio(front, tile)).toBeGreaterThan(2)
  })

  it('the maskable icon keeps the coil inside the circle Android never cuts (80 % of the side)', async () => {
    const icons = await readFile('scripts/default-icons.ts', 'utf8')
    const scale = Number(icons.match(/maskable-512\.png.*scale: ([\d.]+)/)?.[1])
    const reach = Math.max(...[...MARK_STRANDS.front.matchAll(/([\d.]+) ([\d.]+)/g)].map(([, x, y]) => Math.hypot(Number(x) - 64, Number(y) - 64)))
    expect((reach + MARK_STROKE / 2) * scale).toBeLessThanOrEqual(128 * 0.4)
  })

  it('the SVG file is the one the definition draws', async () => {
    // Regenerate with `bun scripts/default-icons.ts` when the logo changes.
    expect(await readFile('public/icons/whitespring.svg', 'utf8')).toBe(markSvg())
  })
})

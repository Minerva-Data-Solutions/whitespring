// L'arbre de la feina (work-tree, v0.42.0): the drawing's rules, without WebGL.
import { describe, expect, it } from 'vitest'
import { buildScene, frameTree, PALETTES, planTree } from '../app/utils/work-tree/scene'

const pal = PALETTES.light
const today = (n: number) => buildScene(planTree(7), 0.5, n, pal).items.filter(i => i.c === pal.today)

describe('work tree scene', () => {
  it('one person, one tree: the same seed always plans the same shape, another seed a different one', () => {
    expect(planTree(42)).toEqual(planTree(42))
    expect(planTree(42).blobs.map(b => b.c)).not.toEqual(planTree(43).blobs.map(b => b.c))
  })

  it('more hours only add: wood, crown and decoration never shrink as the tree grows', () => {
    const plan = planTree(11)
    const size = (g: number) => buildScene(plan, g, 0, pal).items.filter(i => i.shape !== 'disc').reduce((n, i) => n + i.s[0] * i.s[1] * i.s[2], 0)
    let before = 0
    // From the first crown on (level 3); before it the sprout's first leaves fall as the crown takes over.
    for (let g = 0.3; g <= 1.0001; g += 0.02) {
      const now = size(g)
      expect(now).toBeGreaterThanOrEqual(before * 0.999)
      before = now
    }
    expect(buildScene(plan, 1, 0, pal).height).toBeGreaterThan(buildScene(plan, 0.3, 0, pal).height)
  })

  it('a seed on the ground at level 1; flowers from level 6, fruit from level 7; gold leaves only on the last', () => {
    const plan = planTree(3), at = (g: number) => buildScene(plan, g, 0, pal).items.map(i => i.c)
    expect(at(0)).toContain(pal.seed)
    expect(at(1 / 9 + 0.01)).not.toContain(pal.seed)
    // Exactly at five hours the seed has gone and the sprout already shows: the tree never disappears on a threshold.
    const sprout = buildScene(plan, 1 / 9, 0, pal).items
    expect(sprout.some(i => i.c === pal.seed)).toBe(false)
    expect(sprout.some(i => i.c === pal.wood && i.s[1] > 0.05)).toBe(true)
    expect(sprout.some(i => i.c === pal.leaf[0] && i.s[0] > 0.03)).toBe(true)
    expect(at(5 / 9 - 0.01).some(c => pal.flower.includes(c))).toBe(false)
    expect(at(6 / 9).some(c => pal.flower.includes(c))).toBe(true)
    expect(at(6 / 9 - 0.01)).not.toContain(pal.fruit)
    expect(at(7 / 9)).toContain(pal.fruit)
    expect(at(0.99).some(c => pal.gold.includes(c))).toBe(false)
    expect(at(1).some(c => pal.gold.includes(c))).toBe(true)
  })

  it('one fresh leaf per 15 minutes today, at most 48; the newest one swells with the minutes', () => {
    expect(today(0)).toHaveLength(0)
    expect(today(15)).toHaveLength(1)
    expect(today(16)).toHaveLength(2)
    expect(today(126)).toHaveLength(9)
    expect(today(24 * 60)).toHaveLength(48)
    expect(today(20).at(-1)!.s[0]).toBeLessThan(today(29).at(-1)!.s[0])
    // Even a seed with no crown yet shows today's leaves.
    expect(buildScene(planTree(1), 0, 30, pal).items.filter(i => i.c === pal.today)).toHaveLength(2)
  })

  it('every number is finite, so nothing ever draws out of place', () => {
    for (const g of [0, 0.05, 0.12, 0.25, 0.5, 0.8, 1]) {
      for (const it of buildScene(planTree(99), g, 200, PALETTES.dark).items) expect([...it.p, ...it.s, ...(it.q ?? [])].every(Number.isFinite)).toBe(true)
    }
    const f = frameTree(2, 2)
    expect(f.dist).toBeGreaterThan(0)
  })
})

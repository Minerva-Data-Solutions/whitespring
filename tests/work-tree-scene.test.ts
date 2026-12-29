// L'arbre de la feina (work-tree, v0.42.0; five species, v0.44.0): the drawing's rules, without WebGL.
import { describe, expect, it } from 'vitest'
import { TREE_SPECIES } from '../shared/utils/work-tree'
import { frameTree, orbitCamera, START_VIEW, toScreen } from '../app/utils/work-tree/gl'
import { hangPlaces, MAX_HANGS, swing } from '../app/utils/work-tree/hangs'
import { VERTEX_SIZE, type Mesh } from '../app/utils/work-tree/mesh'
import { paletteFor, type Palette } from '../app/utils/work-tree/palette'
import { buildTree, frameAmongOthers, todayLeaves } from '../app/utils/work-tree/scene'
import { levelStart, planTree, TRAITS } from '../app/utils/work-tree/species'

const palette = paletteFor('oak', 'light')
const grow = (seed: number, growth: number, today = 0) => buildTree(planTree('oak', seed), growth, today, palette)
/** How many vertices are painted exactly in one of the palette's colours. */
function painted({ vertices }: Mesh, name: keyof Palette, colours = palette) {
  const colour = Float32Array.from(colours[name])
  let count = 0
  for (let i = 0; i < vertices.length; i += VERTEX_SIZE) if (colour.every((c, k) => vertices[i + 6 + k] === c)) count++
  return count
}

describe('work tree scene', () => {
  it('one person, one tree: the same seed always plans the same shape, another seed a different one', () => {
    for (const species of TREE_SPECIES) {
      expect(planTree(species, 42)).toEqual(planTree(species, 42))
      const { branches, puffs } = planTree(species, 42), other = planTree(species, 43)
      expect({ branches, puffs }).not.toEqual({ branches: other.branches, puffs: other.puffs })
    }
  })

  it('more hours only add: a tree never gets shorter, and more flowers and fruit stay on it', () => {
    for (const species of TREE_SPECIES) {
      const plan = planTree(species, 11), colours = paletteFor(species, 'light')
      let before = { height: 0, flowers: 0 }
      for (let growth = 0; growth <= 1.0001; growth += 0.05) {
        const { mesh, frame } = buildTree(plan, growth, 0, colours), now = { height: frame.height, flowers: painted(mesh, 'pollen', colours) }
        expect(now.height).toBeGreaterThanOrEqual(before.height)
        // A flower may end up inside the crown as it swells, but blossom as a whole does not go away.
        expect(now.flowers).toBeGreaterThanOrEqual(before.flowers * 0.8)
        before = now
      }
    }
  })

  it('a seed at level 1, a sprout from level 2, flowers from level 6 and fruit from level 7', () => {
    const at = (growth: number) => grow(3, growth).mesh
    expect(painted(at(0), 'seed')).toBeGreaterThan(0)
    // Exactly on the threshold the seed has gone and the sprout already shows: the tree never disappears.
    expect(painted(at(levelStart(2)), 'seed')).toBe(0)
    expect(painted(at(levelStart(2)), 'sprout')).toBeGreaterThan(0)
    expect(painted(at(levelStart(6) - 0.01), 'flower')).toBe(0)
    expect(painted(at(levelStart(7)), 'flower')).toBeGreaterThan(0)
    expect(painted(at(levelStart(7) - 0.01), 'fruit')).toBe(0)
    expect(painted(at(levelStart(8)), 'fruit')).toBeGreaterThan(0)
  })

  it('the crown turns gold only on the last level', () => {
    const redness = (growth: number) => {
      const { vertices } = grow(3, growth).mesh, soft: number[] = []
      for (let i = 0; i < vertices.length; i += VERTEX_SIZE) if (vertices[i + 11] === 1) soft.push(vertices[i + 6]! - vertices[i + 7]!)
      return Math.max(...soft.slice(0, 2000))
    }
    expect(redness(0.99)).toBeLessThan(0)
    expect(redness(1)).toBeGreaterThan(0)
  })

  it('one fresh leaf per 15 minutes today, at most 48; the newest one swells with the minutes', () => {
    expect([0, 15, 16, 126, 24 * 60].map(minutes => todayLeaves(minutes).length)).toEqual([0, 1, 2, 9, 48])
    expect(todayLeaves(20).at(-1)).toBeLessThan(todayLeaves(29).at(-1)!)
    // Every one of them finds a place, in the crown or around the seed.
    for (const species of TREE_SPECIES) for (const growth of [0, 0.3, 0.7, 1]) {
      const colours = paletteFor(species, 'light'), leavesAt = (minutes: number) => painted(buildTree(planTree(species, 5), growth, minutes, colours).mesh, 'today', colours)
      expect(leavesAt(24 * 60) / leavesAt(15), `${species} at ${growth}`).toBe(48)
    }
  })

  it('every tree fits in one draw and has only finite numbers', () => {
    for (const species of TREE_SPECIES) for (const growth of [0, 0.12, 0.25, 0.5, 0.8, 1]) {
      const { mesh, frame } = buildTree(planTree(species, 99), growth, 24 * 60, paletteFor(species, 'dark'))
      expect(mesh.vertices.length / VERTEX_SIZE).toBeLessThan(65_536)
      expect(mesh.vertices.every(Number.isFinite)).toBe(true)
      expect(frameTree(frame, 0.9).distance).toBeGreaterThan(0)
    }
  })

  it('among others, a young tree looks smaller and a full-grown one fills its picture whatever its species', () => {
    for (const species of TREE_SPECIES) {
      const plan = planTree(species, 7), colours = paletteFor(species, 'light')
      const young = frameAmongOthers(buildTree(plan, 0.2, 0, colours).frame, plan, 1), old = buildTree(plan, 1, 0, colours).frame
      expect(young.height).toBeGreaterThanOrEqual(TRAITS[species].mature.height)
      expect(Math.abs(old.height - TRAITS[species].mature.height)).toBeLessThan(0.35)
    }
  })
})

// «Coses ben fetes» hang from it (well-done, v0.49.0).
describe('the strips that hang from a tree', () => {
  it('have a place of their own on every tree, always the same, on sticks while the crown is too small', () => {
    for (const species of TREE_SPECIES) for (const seed of [3, 42]) for (let level = 1; level <= 10; level++) {
      const plan = planTree(species, seed), tree = buildTree(plan, levelStart(level), 0, paletteFor(species, 'light'))
      const hangs = hangPlaces(tree), { height, halfWidth } = tree.frame
      expect(hangs).toHaveLength(MAX_HANGS)
      expect(hangPlaces(buildTree(plan, levelStart(level), 60, paletteFor(species, 'dark')))).toEqual(hangs)
      if (level <= 3) expect(hangs.every(({ onStick }) => onStick)).toBe(true)
      if (level >= 5) expect(hangs.some(({ onStick }) => onStick)).toBe(false)
      for (const [i, { at }] of hangs.entries()) {
        expect(at.every(Number.isFinite)).toBe(true)
        expect(Math.hypot(at[0], at[2])).toBeLessThanOrEqual(halfWidth * 1.35)
        expect(at[1]).toBeLessThanOrEqual(height * 1.05)
        for (const other of hangs.slice(i + 1)) expect(Math.hypot(...at.map((v, k) => v - other.at[k]!))).toBeGreaterThan(0.12)
      }
    }
  })

  it('the first ones are in the picture as it opens', () => {
    const tree = grow(42, 1), aspect = 320 / 260
    const camera = orbitCamera(frameTree(tree.frame, aspect), START_VIEW.yaw, START_VIEW.pitch, aspect)
    for (const { at } of hangPlaces(tree).slice(0, 4)) {
      const { x, y } = toScreen(camera, at, 320, 260)
      expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(320)
      expect(y).toBeGreaterThan(0); expect(y).toBeLessThan(260)
    }
  })

  it('swing a little when pushed and then stop for good', () => {
    let sway = swing({ tilt: 0, speed: 0 }, 0.05), most = 0, pictures = 0
    while (sway.tilt || sway.speed) { sway = swing(sway); most = Math.max(most, Math.abs(sway.tilt)); pictures++ }
    expect(most).toBeLessThan(0.6)
    expect(pictures).toBeLessThan(400)
    expect(swing(sway)).toEqual({ tilt: 0, speed: 0 })
  })
})

// The five species of the work tree (work-tree, v0.44.0). `planTree` turns a species and a person's seed into the whole
// life of one tree: every piece with the growth (0…1) at which it is born. More hours only ever add to the same plan.
import type { TreeSpecies } from '#shared/utils/work-tree'
import { add, heading, normalize, pointOn, scale, type Curve, type Vec } from './vector'

/** Steps between the first and the last level: level k starts at growth (k − 1) / 9. */
const LEVELS = 9
export const levelStart = (level: number) => (level - 1) / LEVELS

type PuffShape = 'round' | 'flat' | 'cone'
/** What tells a species apart once its plan is made: how the crown's puffs melt together and what grows on it. */
export type Traits = {
  puff: PuffShape
  /** How far two puffs reach to merge into one surface. */
  blend: number
  /** The crown's gentle unevenness. */
  bump: { height: number, frequency: number }
  /** Cells along the crown's longest side: finer for shapes with edges. */
  cells: number
  /** Where things sit on the crown: all around it, on each pad when they stand apart, or up the whole height. */
  spots: 'around' | 'pads' | 'height'
  base: 'meadow' | 'pot'
  /** `lowest` is how far down they reach, from −1 to 1. Conifers have no blossom: their flowers grow in the grass. */
  flowers: { count: number, size: number, lowest: number, inGrass: boolean }
  fruitSize: number
  todayLeaves: { size: number, lowest: number }
  /** Height and half width of a full-grown one: the yardstick when trees of several species stand together. */
  mature: { height: number, halfWidth: number }
}

export const TRAITS: Record<TreeSpecies, Traits> = {
  oak: { puff: 'round', blend: 0.17, bump: { height: 0.024, frequency: 6.5 }, cells: 40, spots: 'around', base: 'meadow', flowers: { count: 18, size: 0.03, lowest: 0, inGrass: false }, fruitSize: 0.044, todayLeaves: { size: 0.11, lowest: 0.05 }, mature: { height: 2.3, halfWidth: 1.02 } },
  bonsai: { puff: 'flat', blend: 0.06, bump: { height: 0.014, frequency: 11 }, cells: 52, spots: 'pads', base: 'pot', flowers: { count: 18, size: 0.026, lowest: 0, inGrass: false }, fruitSize: 0.034, todayLeaves: { size: 0.095, lowest: 0.05 }, mature: { height: 1.8, halfWidth: 1.02 } },
  fir: { puff: 'cone', blend: 0.06, bump: { height: 0.024, frequency: 6.5 }, cells: 64, spots: 'height', base: 'meadow', flowers: { count: 14, size: 0.03, lowest: 0, inGrass: true }, fruitSize: 0.044, todayLeaves: { size: 0.11, lowest: -0.95 }, mature: { height: 2.28, halfWidth: 0.98 } },
  pine: { puff: 'flat', blend: 0.1, bump: { height: 0.024, frequency: 6.5 }, cells: 46, spots: 'around', base: 'meadow', flowers: { count: 14, size: 0.03, lowest: 0, inGrass: true }, fruitSize: 0.044, todayLeaves: { size: 0.11, lowest: 0.05 }, mature: { height: 2.22, halfWidth: 1.02 } },
  cherry: { puff: 'round', blend: 0.14, bump: { height: 0.015, frequency: 15 }, cells: 46, spots: 'around', base: 'meadow', flowers: { count: 60, size: 0.03, lowest: -0.35, inGrass: false }, fruitSize: 0.03, todayLeaves: { size: 0.11, lowest: 0.05 }, mature: { height: 2.14, halfWidth: 1.02 } },
}

export type Branch = { curve: Curve, radius: number, birth: number }
/** One soft volume of the crown: at the end of a branch, or on the trunk (0 = foot, 1 = tip). */
export type Puff = { on: { branch: number } | { trunk: number }, offset: Vec, radius: number, flatness: number, birth: number }
/** A place on the crown for a flower, a fruit or a leaf: out of a puff, in a direction; `rank` (0…1) spreads their births. */
export type Spot = { puff: number, direction: Vec, rank: number, turn: number }
export type Stone = { at: Vec, size: number, birth: number }
export type TreePlan = {
  species: TreeSpecies
  trunk: Curve
  trunkRadius: number
  rootTurn: number
  branches: Branch[]
  puffs: Puff[]
  flowers: Spot[]
  fruits: Spot[]
  todaySpots: Spot[]
  stones: Stone[]
}

type Random = () => number
/** mulberry32: small, fast and the same everywhere, so a person's tree never changes shape. */
function createRandom(seed: number): Random {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6D2B79F5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Skeleton = Pick<TreePlan, 'trunk' | 'trunkRadius' | 'branches' | 'puffs'>
/** `turn` is where the tree leans; `jitter(k)` a random number within ±k / 2. */
type Grow = (turn: number, jitter: (k: number) => number) => Skeleton

const GOLDEN_ANGLE = 2.39996
const FIRST_PUFF = 0.23
const puffOnTip = (radius: number, flatness: number, birth: number, offset: Vec): Puff => ({ on: { trunk: 1 }, radius, flatness, birth, offset })
/** A trunk whose points sway to one side and the other of the straight line. */
const swayingTrunk = (turn: number, points: [height: number, sway: number][]): Curve =>
  [[0, 0, 0], ...points.map(([height, sway]): Vec => add([0, height, 0], scale(heading(turn), sway)))] as Curve
/** A branch that leaves the trunk upwards and opens out to `reach`, `rise` above where it left. */
function openBranch(from: Vec, turn: number, reach: number, rise: number, bend: { start: number, lift: number, knee: number, kneeRise: number }): Curve {
  const out = heading(turn)
  const point = (along: number, up: number) => add(from, add(scale(out, along), [0, up, 0]))
  return [from, point(bend.start, bend.lift), point(reach * bend.knee, rise * bend.kneeRise), point(reach, rise)]
}

const SKELETONS: Record<TreeSpecies, Grow> = {
  oak(turn, jitter) {
    const trunk = swayingTrunk(turn, [[0.42, 0.1], [0.8, -0.1], [1.2, 0.04]])
    const branches = Array.from({ length: 5 }, (_, i): Branch => ({
      curve: openBranch(pointOn(trunk, 0.52 + i * 0.05), turn + 0.6 + i * 2.513 + jitter(0.3), 0.54 + jitter(0.08), 0.48 + jitter(0.16), { start: 0.12, lift: 0.16, knee: 0.65, kneeRise: 0.75 }),
      radius: 0.06, birth: 0.32 + i * 0.045,
    }))
    return {
      trunk, trunkRadius: 0.135, branches,
      puffs: [
        puffOnTip(0.54, 0.92, FIRST_PUFF, [0, 0.24, 0]),
        ...branches.map((b, branch): Puff => ({ on: { branch }, radius: 0.41 + jitter(0.07), flatness: 0.9, birth: b.birth + 0.03, offset: [0, 0.1, 0] })),
        puffOnTip(0.62, 0.86, 0.52, [jitter(0.12), 0.45, jitter(0.12)]),
      ],
    }
  },
  bonsai(turn, jitter) {
    const trunk = swayingTrunk(turn, [[0.5, 0.27], [0.75, -0.69], [1.35, 0.15]])
    const pads = [
      { on: 0.42, turn: 0.25, reach: 0.7, radius: 0.4, birth: 0.34 },
      { on: 0.55, turn: 3, reach: 0.62, radius: 0.42, birth: 0.39 },
      { on: 0.66, turn: 4.6, reach: 0.52, radius: 0.36, birth: 0.44 },
      { on: 0.74, turn: 1.5, reach: 0.5, radius: 0.36, birth: 0.5 },
      { on: 0.86, turn: 0.2, reach: 0.42, radius: 0.34, birth: 0.56 },
    ]
    return {
      trunk, trunkRadius: 0.135,
      branches: pads.map((pad): Branch => ({
        curve: openBranch(pointOn(trunk, pad.on), turn + pad.turn + jitter(0.3), pad.reach, 0.1, { start: pad.reach * 0.35, lift: 0.12, knee: 0.7, kneeRise: -0.3 }),
        radius: 0.05, birth: pad.birth,
      })),
      puffs: [
        puffOnTip(0.44, 0.58, FIRST_PUFF, [0, 0.06, 0]),
        ...pads.map((pad, branch): Puff => ({ on: { branch }, radius: pad.radius, flatness: 0.55, birth: pad.birth + 0.015, offset: [0, 0.07, 0] })),
      ],
    }
  },
  fir(_turn, jitter) {
    const tiers = [{ on: 0.835, radius: 0.4 }, { on: 0.62, radius: 0.47 }, { on: 0.45, radius: 0.56 }, { on: 0.29, radius: 0.64 }]
    return {
      trunk: [[0, 0, 0], [0, 0.6, 0], [0, 1.2, 0], [0, 1.78, 0]], trunkRadius: 0.1, branches: [],
      puffs: [
        puffOnTip(0.31, 1.12, 0.21, [0, 0.06, 0]),
        ...tiers.map((tier, i): Puff => ({ on: { trunk: tier.on }, radius: tier.radius, flatness: 0.74, birth: 0.22 + i * 0.015, offset: [jitter(0.05), 0, jitter(0.05)] })),
      ],
    }
  },
  pine(turn, jitter) {
    const trunk = swayingTrunk(turn, [[0.6, 0.17], [1.05, -0.12], [1.62, 0.06]])
    const branches = Array.from({ length: 5 }, (_, i): Branch => ({
      curve: openBranch(pointOn(trunk, 0.7 + i * 0.04), turn + 0.6 + i * 2.513 + jitter(0.25), 0.6 + jitter(0.1), 0.42 + jitter(0.08) - i * 0.03, { start: 0.1, lift: 0.16, knee: 0.6, kneeRise: 0.8 }),
      radius: 0.042, birth: 0.32 + i * 0.045,
    }))
    return {
      trunk, trunkRadius: 0.105, branches,
      puffs: [
        puffOnTip(0.56, 0.5, FIRST_PUFF, [0, 0.2, 0]),
        ...branches.map((b, branch): Puff => ({ on: { branch }, radius: 0.43 + jitter(0.06), flatness: 0.5, birth: b.birth + 0.03, offset: [0, 0.07, 0] })),
      ],
    }
  },
  cherry(turn, jitter) {
    const trunk = swayingTrunk(turn, [[0.3, 0.2], [0.55, -0.16], [1.02, 0.02]])
    const branches = Array.from({ length: 6 }, (_, i): Branch => ({
      curve: openBranch(pointOn(trunk, 0.42 + i * 0.045), turn + 0.6 + i * 2.618 + (i > 2 ? 0.52 : 0) + jitter(0.2), 0.58 + jitter(0.08), 0.62 + jitter(0.16) - i * 0.02, { start: 0.2, lift: 0.18, knee: 0.75, kneeRise: 0.6 }),
      radius: 0.055, birth: 0.32 + i * 0.038,
    }))
    return {
      trunk, trunkRadius: 0.13, branches,
      puffs: [
        puffOnTip(0.52, 0.86, FIRST_PUFF, [0, 0.3, 0]),
        ...branches.map((b, branch): Puff => ({ on: { branch }, radius: 0.38 + jitter(0.06), flatness: 0.82, birth: b.birth + 0.03, offset: [0, 0.06, 0] })),
        puffOnTip(0.58, 0.78, 0.5, [jitter(0.12), 0.55, jitter(0.12)]),
      ],
    }
  },
}

const FRUITS = 9
/** More places than leaves a day can have: some are buried between two puffs. */
const TODAY_SPOTS = 160

export function planTree(species: TreeSpecies, seed: number): TreePlan {
  const random = createRandom(seed), jitter = (k: number) => (random() - 0.5) * k, turn = random() * Math.PI * 2
  const skeleton = SKELETONS[species](turn, jitter)
  const spots = (count: number, lowest: number, highest: number) => Array.from({ length: count }, (_, i): Spot => {
    const height = lowest + (highest - lowest) * random()
    return {
      puff: Math.floor(random() * skeleton.puffs.length),
      direction: normalize(add(scale(heading(i * GOLDEN_ANGLE + jitter(0.6)), Math.sqrt(1 - height * height)), [0, height, 0])),
      rank: random(), turn: random() * Math.PI * 2,
    }
  })
  const { flowers, todayLeaves } = TRAITS[species]
  return {
    species, ...skeleton, rootTurn: turn,
    flowers: spots(flowers.count, flowers.lowest, 0.8),
    fruits: spots(FRUITS, -0.5, -0.1),
    todaySpots: spots(TODAY_SPOTS, todayLeaves.lowest, 0.95),
    stones: [{ turn: 0.4, away: 0.62, size: 0.1 }, { turn: 0.75, away: 0.7, size: 0.06 }, { turn: 3.3, away: 0.66, size: 0.075 }]
      .map((stone, i) => ({ at: scale(heading(turn + stone.turn), stone.away), size: stone.size, birth: levelStart(9) + i * 0.02 })),
  }
}

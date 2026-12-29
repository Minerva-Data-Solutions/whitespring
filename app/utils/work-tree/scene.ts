// L'arbre de la feina (work-tree, v0.42.0; five species, v0.44.0): what to draw for a growth 0…1. Pure: `planTree`
// (species.ts) gives the whole life of one tree and `buildTree` its mesh at a growth. More hours only ever add to the
// same tree. The drawing itself is in `gl.ts`.
import { addCrownSurface, createCrown, type Crown, type SurfacePoint, type Volume } from './crown'
import { addBall, addLeaf, addRevolved, addTube, createMeshBuilder, FULL_LIGHT, type Mesh, type MeshBuilder } from './mesh'
import type { Palette } from './palette'
import { levelStart, TRAITS, type Branch, type Puff, type Spot, type Traits, type TreePlan } from './species'
import { add, clamp01, easeOut, heading, mix, mixVec, normalize, pointOn, scale, smoothstep, subtract, tangent, type Curve, type Vec } from './vector'

/** What the camera has to fit: the tree's height, its base (half width and how deep it goes) and the widest half. */
export type Frame = { height: number, base: number, depth: number, halfWidth: number }
export type Tree = { mesh: Mesh, frame: Frame, crown: Crown, base: Base }

/** One fresh leaf per this many minutes registered today. */
export const MINUTES_PER_LEAF = 15
const MAX_TODAY_LEAVES = 48
/** The size (0…1) of each of today's leaves: the newest one swells while the timer runs. */
export function todayLeaves(minutes: number): number[] {
  const count = Math.min(MAX_TODAY_LEAVES, Math.ceil(Math.max(0, minutes) / MINUTES_PER_LEAF)), newest = (minutes % MINUTES_PER_LEAF) / MINUTES_PER_LEAF
  return Array.from({ length: count }, (_, i) => (i === count - 1 && newest > 0 ? mix(0.35, 1, easeOut(newest)) : 1))
}

/** Everything the parts of the tree need to know about it at this growth. */
type Stage = {
  plan: TreePlan
  traits: Traits
  growth: number
  /** World units per plan unit: a young tree is smaller all over. */
  size: number
  trunk: Curve
  /** How much of the trunk is out, 0…1. */
  trunkReach: number
  tip: Vec
  crown: Crown
  base: Base
  palette: Palette
}

/** How far along something born at `birth` is, `duration` later being the end. */
const progress = (growth: number, birth: number, duration: number) => clamp01((growth - birth) / duration)
const LIMB_GROWS_IN = 0.09
const thickness = (growth: number, birth: number, from: number) => mix(from, 1, progress(growth, birth, 0.5))

// ── The base ──
type Profile = [radius: number, height: number][]
export type Base = { radius: number, depth: number, profile: Profile }
/** Where the wood enters the grass. */
const GROUND = 0.085
const MEADOW: Profile = [[0, 0.1], [0.12, 0.099], [0.3, 0.09], [0.5, 0.072], [0.7, 0.045], [0.85, 0.018], [0.94, -0.012], [0.985, -0.045], [1, -0.08], [0.985, -0.115], [0.93, -0.145], [0.8, -0.165], [0, -0.17]]
const POT_SOIL: Profile = [[0, 0.075], [0.2, 0.072], [0.45, 0.055], [0.7, 0.03], [0.9, 0.006], [1, -0.02]]
/** How far the tray's rim stands out of the soil. */
const POT_RIM = 0.066
/** The tray, measured from the soil's edge outwards. */
const POT: Profile = [[-0.02, -0.03], [-0.005, 0.012], [0.02, 0.026], [0.055, 0.02], [POT_RIM, -0.005], [0.055, -0.03], [0.03, -0.045], [0.01, -0.09], [-0.05, -0.18], [-0.12, -0.225], [-0.16, -0.235]]

function baseAt(traits: Traits, growth: number): Base {
  const grown = smoothstep(0, 0.75, growth)
  return traits.base === 'pot'
    ? { radius: mix(0.44, 0.64, grown), depth: 0.27, profile: POT_SOIL }
    : { radius: mix(0.6, 0.98, grown), depth: 0.16, profile: MEADOW }
}
/** The height of the grass at a distance from the trunk. */
function grassAt({ radius, profile }: Base, x: number, z: number) {
  const away = Math.hypot(x, z) / radius, i = Math.max(1, profile.findIndex(([r]) => away <= r))
  const [r0, h0] = profile[i - 1]!, [r1, h1] = profile[i]!
  return mix(h0, h1, clamp01((away - r0) / (r1 - r0)))
}
/** The same profile in short steps, so the crown's shadow has somewhere to fall. */
const refine = (profile: Profile, radius: number): Profile => [
  ...profile.slice(1).flatMap(([r1, h1], i): Profile => {
    const [r0, h0] = profile[i]!, steps = Math.max(1, Math.ceil(Math.abs(r1 - r0) / 0.05))
    return Array.from({ length: steps }, (_, k) => [mix(r0, r1, k / steps) * radius, mix(h0, h1, k / steps)])
  }),
  [profile.at(-1)![0] * radius, profile.at(-1)![1]],
]

function addBase(mesh: MeshBuilder, { growth, size, crown, base, palette, traits }: Stage) {
  const contact = growth >= levelStart(2) ? 0.32 : 0.1
  addRevolved(mesh, refine(base.profile, base.radius), height => (traits.base === 'pot' ? palette.grass : mixVec(palette.grass, palette.grassEdge, smoothstep(-0.02, -0.12, height))),
    at => ({ sky: 1 - contact * Math.exp(-((Math.hypot(at[0], at[2]) / (0.3 * size)) ** 2)), sun: crown.sunAt(at, [0, 1, 0]) }))
  if (traits.base === 'pot') {
    addRevolved(mesh, [...POT.map(([out, height]): Profile[number] => [base.radius + out, height]), [0, -0.235]], () => palette.pot)
    for (let i = 0; i < 4; i++) addBall(mesh, add(scale(heading(0.5 + i * Math.PI / 2), base.radius - 0.22), [0, -0.245, 0]), [0.07, 0.04, 0.07], palette.pot)
  }
}

// ── Wood ──
function addWood(mesh: MeshBuilder, stage: Stage) {
  const { plan, growth, size, crown, palette, trunk, trunkReach } = stage
  if (!trunkReach) return
  const rooted = smoothstep(levelStart(7.6), levelStart(9), growth), flare = 0.55 + 0.5 * rooted, lobes = 0.06 + 0.13 * rooted
  const colour = (height: number) => mixVec(palette.woodFoot, palette.wood, smoothstep(GROUND, GROUND + 0.6 * size, height))
  const trunkRadius = plan.trunkRadius * size * thickness(growth, levelStart(2), 0.3)
  addTube(mesh, {
    curve: trunk, reach: trunkReach, rings: 26, sides: 24, colour, standsAt: 0.03,
    radius(along, height, angle) {
      const foot = Math.exp(-height / size * 8) // the trunk opens into its roots
      return trunkRadius * (1 - 0.62 * along) * (1 + flare * foot + lobes * foot * Math.cos(3 * angle + plan.rootTurn) + 0.05 * Math.sin(2 * angle + height / size * 5))
    },
    light: (at, normal) => { const { sky, sun } = crown.lightAt(at, normal); return { sky: sky * mix(0.8, 1, smoothstep(GROUND, GROUND + 0.18 * size, at[1])), sun } },
  })
  for (const branch of plan.branches) {
    const reach = easeOut(progress(growth, branch.birth, LIMB_GROWS_IN))
    if (!reach) continue
    const radius = branch.radius * size * thickness(growth, branch.birth, 0.45)
    addTube(mesh, { curve: inWorld(branch.curve, size), reach, rings: 9, sides: 9, colour, radius: along => radius * (1 - 0.6 * along), light: crown.lightAt })
  }
}

// ── The crown and what grows on it ──
function puffNow(puff: Puff, { plan, growth, size, trunk, trunkReach }: Pick<Stage, 'plan' | 'growth' | 'size' | 'trunk' | 'trunkReach'>): Volume | null {
  if (growth <= puff.birth) return null
  const endOf = (branch: Branch) => pointOn(inWorld(branch.curve, size), easeOut(progress(growth, branch.birth, LIMB_GROWS_IN)))
  const at = 'branch' in puff.on ? endOf(plan.branches[puff.on.branch]!) : pointOn(trunk, trunkReach * puff.on.trunk)
  const swollen = easeOut(progress(growth, puff.birth, 0.08)), radius = puff.radius * swollen * (0.8 + 0.34 * progress(growth, puff.birth, 0.62)) * size
  return { centre: add(at, scale(puff.offset, size * swollen)), radius, halfHeight: radius * puff.flatness }
}
const inWorld = (curve: Curve, size: number) => curve.map(p => add(scale(p, size), [0, GROUND, 0])) as Curve

function addCrown(mesh: MeshBuilder, { crown, traits, growth, palette }: Stage, detail: number) {
  const isGolden = growth >= 1
  addCrownSurface(mesh, crown, traits.cells * detail, ({ at, normal }) => {
    const height = clamp01((at[1] - crown.bottom) / (crown.top - crown.bottom))
    const green = mixVec(palette.crownLow, palette.crownHigh, clamp01(height * 0.75 + normal[1] * 0.18 + 0.12))
    return isGolden ? mixVec(green, mixVec(palette.goldLow, palette.goldHigh, height), smoothstep(0.1, 0.85, height) * 0.95) : green
  })
}

/** Where a spot meets the crown; null when it is buried or its part of the crown is not there yet. */
function onCrown({ crown, traits, size, tip }: Stage, { puff, direction }: Spot): SurfacePoint | null {
  if (!crown.volumes.length) return null
  if (traits.spots === 'height') { // straight in towards the trunk
    const out = normalize([direction[0], 0, direction[2]]), height = mix(crown.bottom + 0.1 * size, crown.top - 0.3 * size, direction[1] * 0.5 + 0.5)
    return crown.meet(add([tip[0], height, tip[2]], scale(out, size)), scale(out, -1), size)
  }
  if (traits.spots === 'pads') {
    const pad = crown.volumes[puff % crown.volumes.length]!
    const from = add(pad.centre, [direction[0] * pad.radius, direction[1] * pad.halfHeight, direction[2] * pad.radius])
    return crown.distance(...from) < -0.05 * size ? null : crown.settle(from)
  }
  const heart = add(tip, [0, (traits.puff === 'flat' ? 0.15 : 0.3) * size, 0])
  return crown.meet(add(heart, scale(direction, 1.6 * size)), scale(direction, -1), 1.6 * size)
}

const PETALS = 5
function addFlower(mesh: MeshBuilder, { at, normal }: SurfacePoint, size: number, turn: number, sun: number, palette: Palette) {
  const light = { sky: 1, sun }
  for (let k = 0; k < PETALS; k++) {
    const direction = normalize(add(tangent(normal, turn + k * 2 * Math.PI / PETALS), scale(normal, 0.35)))
    addLeaf(mesh, { at, direction, normal, length: size * 1.25, width: size * 1.25, colour: palette.flower, light, isPetal: true })
  }
  addBall(mesh, add(at, scale(normal, 0.008)), [size * 0.3, size * 0.3, size * 0.3], palette.pollen, light, 4)
}
/** A place in the grass, `away` (0…1) from the trunk. */
export const inGrass = (base: Base, turn: number, away: number): SurfacePoint => {
  const [x, , z] = scale(heading(turn), base.radius * away)
  return { at: [x, grassAt(base, x, z) + 0.012, z], normal: [0, 1, 0] }
}

function addBlossom(mesh: MeshBuilder, stage: Stage) {
  const { plan, traits, growth, size, crown, base, palette } = stage
  for (const flower of plan.flowers) {
    const open = easeOut(progress(growth, levelStart(6) + flower.rank * 0.11, 0.03))
    if (!open) continue
    const point = traits.flowers.inGrass ? inGrass(base, flower.turn, 0.42 + 0.4 * flower.rank) : onCrown(stage, flower)
    if (point) addFlower(mesh, { ...point, at: add(point.at, scale(point.normal, 0.02 * size)) }, traits.flowers.size * open, flower.turn, crown.sunAt(point.at, point.normal), palette)
  }
  for (const fruit of plan.fruits) {
    const ripe = traits.fruitSize * easeOut(progress(growth, levelStart(7) + fruit.rank * 0.1, 0.03))
    const point = ripe ? onCrown(stage, fruit) : null
    if (point) addBall(mesh, add(point.at, scale(point.normal, ripe * 0.5)), [ripe, ripe, ripe], palette.fruit, { sky: 0.95, sun: mix(0.35, 1, crown.sunAt(point.at, point.normal)) })
  }
}

// ── The first weeks, today and the last years ──
function addSeedOrSprout(mesh: MeshBuilder, { growth, tip, palette }: Stage) {
  if (growth < levelStart(2)) return addBall(mesh, [0, 0.105, 0], [0.1, 0.065, 0.07], palette.seed, FULL_LIGHT, 12)
  // Its first two leaves, until the crown takes over.
  const open = mix(0.65, 1, easeOut(progress(growth, levelStart(2), 0.06))) * (1 - smoothstep(0.24, 0.27, growth))
  if (open > 0.01) for (const [side, size] of [[1, open], [-1, open * 0.86]] as const) {
    const direction = normalize([0.88 * side, 0.62, -0.48 * side])
    addLeaf(mesh, { at: add(tip, [0, -0.01, 0]), direction, normal: normalize([-direction[0] * 0.5, 1, 0.45]), length: 0.2 * size, width: 0.12 * size, colour: palette.sprout, light: FULL_LIGHT })
  }
}

function addToday(mesh: MeshBuilder, stage: Stage, todayMinutes: number) {
  const { plan, traits, size, base, crown, palette } = stage, leaves = todayLeaves(todayMinutes), hasCrown = crown.volumes.length > 0
  if (!leaves.length) return
  const places: SurfacePoint[] = []
  for (const spot of plan.todaySpots) {
    if (places.length === leaves.length) break
    // Before there is a crown they come up in the grass, around the seed.
    const point = hasCrown ? onCrown(stage, spot) : inGrass(base, places.length * 2.4, Math.min(0.8, (0.17 + 0.042 * Math.sqrt(places.length)) / base.radius))
    if (!point) continue
    places.push(point)
    const { at, normal } = point, length = traits.todayLeaves.size * leaves[places.length - 1]! * (hasCrown ? mix(0.4, 1, size) : 0.62)
    // It lies on the crown with its tip up, a little open to one side; on the very top it stands.
    const uphill = subtract([0, 1, 0], scale(normal, normal[1])), direction = normalize(add(uphill, add(scale(tangent(normal, spot.turn), 0.4), scale(normal, 0.32))))
    addLeaf(mesh, { at: add(at, scale(normal, -0.006)), direction, normal, length, width: length * 0.64, colour: palette.today, light: { sky: 1, sun: mix(0.55, 1, crown.sunAt(at, normal)) } })
  }
}

function addStones(mesh: MeshBuilder, { plan, traits, growth, crown, base, palette }: Stage) {
  const fit = traits.base === 'pot' ? 0.62 : 1
  for (const stone of plan.stones) {
    const size = stone.size * fit * easeOut(progress(growth, stone.birth, 0.03)), [x, , z] = scale(stone.at, fit), y = grassAt(base, x, z)
    if (size) addBall(mesh, [x, y + size * 0.2, z], [size * 1.25, size * 0.72, size], palette.stone, { sky: 1, sun: crown.sunAt([x, y, z], [0, 1, 0]) })
  }
}

/**
 * The tree at `growth` (0…1), with one fresh leaf per 15 minutes of `todayMinutes`. `detail` below 1 cuts the crown
 * into fewer pieces, for a small picture.
 */
export function buildTree(plan: TreePlan, growthNow: number, todayMinutes: number, palette: Palette, detail = 1): Tree {
  const growth = clamp01(growthNow), traits = TRAITS[plan.species], size = 0.42 + 0.58 * growth ** 0.85
  const trunk = inWorld(plan.trunk, size), trunkReach = growth < levelStart(2) ? 0 : mix(0.3, 1, smoothstep(levelStart(2), levelStart(5.4), growth))
  const wood = { plan, growth, size, trunk, trunkReach }, volumes = plan.puffs.flatMap(puff => puffNow(puff, wood) ?? [])
  const stage: Stage = { ...wood, traits, tip: pointOn(trunk, trunkReach), crown: createCrown(volumes, traits, size), base: baseAt(traits, growth), palette }
  const mesh = createMeshBuilder()
  addBase(mesh, stage)
  addWood(mesh, stage)
  addCrown(mesh, stage, detail)
  addBlossom(mesh, stage)
  addSeedOrSprout(mesh, stage)
  addToday(mesh, stage, todayMinutes)
  addStones(mesh, stage)
  const { radius: base, depth } = stage.base
  return { mesh: mesh.finish(), crown: stage.crown, base: stage.base, frame: { height: Math.max(0.2, stage.tip[1], stage.crown.top), base, depth, halfWidth: Math.max(base + (traits.base === 'pot' ? POT_RIM : 0), traits.mature.halfWidth * size) } }
}

/**
 * How to frame a tree next to others: `sameScale` 0 fills the picture with it, 1 shows it as small as it is beside a
 * full-grown one of its species, so a tall species never looks older than a short one.
 */
export function frameAmongOthers(frame: Frame, plan: TreePlan, sameScale: number): Frame {
  const { mature } = TRAITS[plan.species], { radius: base, depth } = baseAt(TRAITS[plan.species], 1), full: Frame = { ...mature, base, depth }
  const fit = (own: number, grown: number) => mix(own, Math.max(own, grown), sameScale)
  return { height: fit(frame.height, full.height), base: fit(frame.base, full.base), depth, halfWidth: fit(frame.halfWidth, full.halfWidth) }
}

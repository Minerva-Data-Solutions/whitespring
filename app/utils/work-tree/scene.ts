// L'arbre de la feina (work-tree, v0.42.0): what to draw for a growth 0…1. Pure: a seed gives a plan (the whole life of
// one tree, every piece with its birth), and `buildScene` lists the shapes alive at a growth. More hours only ever add
// to the same tree; nothing is reshuffled. The drawing itself is in `gl.ts`.

export type Vec = [number, number, number]
export type Quat = [number, number, number, number]
export type Shape = 'ball' | 'log' | 'soil' | 'disc'
/** One shape to draw: where, turned how, how big, which colour; `shadow` (0…1) = the soft shadow disc. */
export interface Item { shape: Shape, p: Vec, q?: Quat, s: Vec, c: string, shadow?: number }
export interface Palette { soil: string, grass: string, wood: string, leaf: string[], today: string, flower: string[], fruit: string, gold: string[], stone: string, moss: string, seed: string, shadow: string }

const LEVELS = 9 // steps between the first and the last level: level k starts at growth (k − 1) / 9
const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
const ease = (x: number) => 1 - (1 - clamp01(x)) ** 3
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const mul = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k]
export const norm = (a: Vec): Vec => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
/** The turn that takes +Y onto the unit vector d. */
export function turnUp(d: Vec): Quat {
  const w = 1 + d[1]
  if (w < 1e-4) return [1, 0, 0, 0]
  const l = Math.hypot(d[2], d[0], w)
  return [d[2] / l, 0, -d[0] / l, w / l]
}
const tilt = (a: number): Quat => [0, 0, Math.sin(a / 2), Math.cos(a / 2)]

/** mulberry32: small, fast and the same everywhere, so a person's tree never changes shape. */
function random(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface Wood { a: Vec, dir: Vec, len: number, r: number, birth: number, dur: number }
interface Blob { c: Vec, r: number, birth: number, shade: number, gold: boolean }
interface Deco { blob: number, dir: Vec, t: number, from: number, c: number }
export interface TreePlan { trunk: Wood[], limbs: Wood[], blobs: Blob[], flowers: Deco[], fruits: Deco[], roots: Wood[], stones: { p: Vec, s: number, moss: boolean, birth: number }[], spots: Vec[] }

/** A person's tree for their whole life: a two-piece trunk, three short limbs, a crown of seven soft blobs. */
export function planTree(seed: number): TreePlan {
  const r = random(seed), j = (k: number) => (r() - 0.5) * k
  const trunk: Wood[] = []
  let a: Vec = [0, 0, 0], d = norm([j(0.3), 1, j(0.3)])
  for (const t of [{ len: 0.7, r: 0.2, birth: 1 / LEVELS }, { len: 0.55, r: 0.15, birth: 0.22 }]) {
    d = norm(add(d, [j(0.2), 0, j(0.2)]))
    trunk.push({ a, dir: d, len: t.len, r: t.r, birth: t.birth, dur: 0.1 })
    a = add(a, mul(d, t.len))
  }
  const top = a, mid = add(trunk[1]!.a, mul(trunk[1]!.dir, 0.4)), az0 = r() * Math.PI * 2
  const limbs = [0, 1, 2].map((i): Wood => {
    const az = az0 + i * 2.09 + j(0.5)
    return { a: mid, dir: norm([Math.cos(az), 0.55, Math.sin(az)]), len: 0.5, r: 0.07, birth: 0.33 + i * 0.03, dur: 0.08 }
  })
  const blobs: Blob[] = []
  const blob = (c: Vec, rad: number, birth: number) => blobs.push({ c, r: rad, birth, shade: Math.floor(r() * 4), gold: r() < 0.45 })
  blob(add(top, [0, 0.1, 0]), 0.5, 0.25)
  for (const l of limbs) blob(add(l.a, mul(l.dir, l.len)), 0.42, l.birth + 0.05)
  blob(add(top, [j(0.2), 0.5, j(0.2)]), 0.55, 0.47)
  for (let i = 0; i < 2; i++) {
    const az = az0 + 1.05 + i * Math.PI + j(0.4)
    blob(add(top, [Math.cos(az) * 0.7, 0.12, Math.sin(az) * 0.7]), 0.5, 0.56 + i * 0.1)
  }
  const deco = (n: number, from: number, low: boolean) => Array.from({ length: n }, (): Deco => ({
    blob: Math.floor(r() * blobs.length), dir: norm([r() - 0.5, low ? -0.3 - r() * 0.5 : 0.15 + r() * 0.8, r() - 0.5]), t: r(), from, c: Math.floor(r() * 3),
  }))
  const roots = [0, 1, 2].map((i): Wood => { const t = az0 + i * 2.09 + 1; return { a: [0, 0.05, 0], dir: norm([Math.cos(t), -0.35, Math.sin(t)]), len: 0.6, r: 0.1, birth: 7 / LEVELS + i * 0.015, dur: 0.08 } })
  const stones = [0, 1, 2].map((i) => { const t = az0 + i * 2.3 + 0.4, dd = 0.8 + r() * 0.3; return { p: [Math.cos(t) * dd, 0.08, Math.sin(t) * dd] as Vec, s: 0.11 + r() * 0.06, moss: i === 1, birth: 8 / LEVELS + i * 0.02 } })
  const spots = Array.from({ length: 48 }, () => norm([r() - 0.5, 0.2 + r() * 0.8, r() - 0.5]))
  return { trunk, limbs, blobs, flowers: deco(14, 5 / LEVELS, false), fruits: deco(7, 6 / LEVELS, true), roots, stones, spots }
}

/** Where the trunk enters the grass. */
const GROUND = 0.1
/** One fresh leaf per this many minutes registered today. */
export const MINUTES_PER_LEAF = 15
const MAX_TODAY_LEAVES = 48

/**
 * The shapes alive at `growth` (0…1), with one fresh leaf per 15 minutes of `todayMinutes` (the newest one swelling
 * while the timer runs), and the height of the tree for the camera.
 */
export function buildScene(plan: TreePlan, growth: number, todayMinutes: number, pal: Palette) {
  const p = clamp01(growth)
  const s = 0.42 + 0.58 * p ** 0.85
  const W = (v: Vec): Vec => [v[0] * s, v[1] * s + GROUND, v[2] * s] // tree space → world
  const items: Item[] = [
    { shape: 'soil', p: [0, -0.36, 0], s: [1.22, 0.36, 1.22], c: pal.soil },
    { shape: 'ball', p: [0, 0, 0], s: [1.35, 0.11, 1.35], c: pal.grass },
  ]
  const shadow: Item = { shape: 'disc', p: [0, 0.111, 0], s: [0.3, 1, 0.3], c: pal.shadow, shadow: 0.3 }
  items.push(shadow)
  let height = 0.2, spread = 0.3
  const age = (b: number) => clamp01((p - b) / 0.5)
  const log = (a: Vec, dir: Vec, len: number, rad: number) => {
    items.push({ shape: 'log', p: W(a), q: turnUp(dir), s: [rad * s, len * s, rad * s], c: pal.wood })
    const k = rad * 0.72 * s // a round knot hides the joint
    items.push({ shape: 'ball', p: W(add(a, mul(dir, len))), s: [k, k, k], c: pal.wood })
  }

  if (p < 1 / LEVELS) items.push({ shape: 'ball', p: [0, GROUND + 0.04, 0], q: tilt(0.3), s: [0.17, 0.12, 0.13], c: pal.seed })

  // The sprout starts at a visible size, so the tree never vanishes on the step from seed to sprout.
  const sprout = (x: number, from = 0.25) => from + (1 - from) * ease(x)
  let tip: Vec | null = null
  plan.trunk.forEach((t, i) => {
    if (p < t.birth) return
    const len = t.len * (i === 0 ? sprout((p - t.birth) / t.dur) : ease((p - t.birth) / t.dur))
    log(t.a, t.dir, len, t.r * (0.3 + 0.7 * age(t.birth)))
    tip = add(t.a, mul(t.dir, len))
    height = Math.max(height, tip[1] * s + GROUND)
  })
  for (const l of plan.limbs) if (p > l.birth) log(l.a, l.dir, l.len * ease((p - l.birth) / l.dur), l.r * (0.4 + 0.6 * age(l.birth)))
  for (const rt of plan.roots) if (p > rt.birth) log(rt.a, rt.dir, rt.len * ease((p - rt.birth) / rt.dur), rt.r)

  // The sprout's first two leaves, until the first puff of crown takes over.
  if (tip && p < 0.3) {
    const g = sprout((p - 1 / LEVELS) / 0.05, 0.6) * (1 - clamp01((p - 0.27) / 0.03))
    for (const side of [-1, 1]) items.push({ shape: 'ball', p: W(add(tip, [side * 0.13, 0.03, 0])), q: tilt(side * 0.45), s: [0.15 * g * s, 0.05 * g * s, 0.09 * g * s], c: pal.leaf[0]! })
  }

  // The crown: soft blobs that swell in and keep filling out over the years.
  const live: number[] = []
  plan.blobs.forEach((b, i) => {
    if (p <= b.birth) return
    const rad = b.r * ease((p - b.birth) / 0.07) * (0.85 + 0.5 * clamp01((p - b.birth) / 0.6))
    items.push({ shape: 'ball', p: W(b.c), s: [rad * s, rad * 0.9 * s, rad * s], c: p >= 1 && b.gold ? pal.gold[b.shade % 2]! : pal.leaf[b.shade]! })
    live[i] = rad
    height = Math.max(height, (b.c[1] + rad) * s + GROUND)
    spread = Math.max(spread, (Math.hypot(b.c[0], b.c[2]) + rad) * s)
  })
  for (const [list, flower] of [[plan.flowers, true], [plan.fruits, false]] as const) {
    for (const f of list) {
      const rad = live[f.blob], at = f.from + f.t * 0.09
      if (!rad || p < at) continue
      const z = (flower ? 0.08 : 0.09) * ease((p - at) / 0.03)
      items.push({ shape: 'ball', p: W(add(plan.blobs[f.blob]!.c, mul(f.dir, rad * 0.97))), s: [z, z * (flower ? 0.7 : 1), z], c: flower ? pal.flower[f.c]! : pal.fruit })
    }
  }

  // Today's leaves.
  const count = Math.min(MAX_TODAY_LEAVES, Math.ceil(Math.max(0, todayMinutes) / MINUTES_PER_LEAF))
  const hosts = live.flatMap((rad, i) => (rad > 0.2 ? [i] : []))
  for (let i = 0; i < count; i++) {
    const rest = todayMinutes % MINUTES_PER_LEAF
    const z = 0.048 * (0.35 + 0.65 * ease(i === count - 1 && rest ? rest / MINUTES_PER_LEAF : 1))
    const spot = plan.spots[i]!
    const at: Vec = hosts.length
      ? W(add(plan.blobs[hosts[i % hosts.length]!]!.c, mul(spot, live[hosts[i % hosts.length]!]! * 0.96)))
      : tip ? W(add(tip, [spot[0] * 0.2, 0.05 + spot[1] * 0.1, spot[2] * 0.2])) : [spot[0] * 0.3, GROUND + 0.14 + spot[1] * 0.08, spot[2] * 0.3]
    items.push({ shape: 'ball', p: at, s: [z, z * 0.8, z], c: pal.today })
  }

  for (const st of plan.stones) {
    if (p <= st.birth) continue
    const g = ease((p - st.birth) / 0.03)
    items.push({ shape: 'ball', p: st.p, s: [st.s * 1.3 * g, st.s * 0.7 * g, st.s * g], c: st.moss ? pal.moss : pal.stone })
  }

  const r = Math.min(1.2, spread * 0.9 + 0.15)
  shadow.s = [r, 1, r]
  return { items, height }
}

/** The camera: close on a seed, wider on an old tree, so the island is the yardstick for the size. */
export const frameTree = (height: number, aspect: number) => ({ y: Math.max(0.1, (height - 0.55) * 0.5), dist: Math.max((height + 0.8) * 2.05, 2.9 / Math.min(1.4, aspect)) + 0.5 })

export const PALETTES: Record<'light' | 'dark', Palette> = {
  light: { soil: '#a27b58', grass: '#a9cb90', wood: '#8a6246', leaf: ['#7db36a', '#6ea65e', '#8fc077', '#629a57'], today: '#cdef6a', flower: ['#f6c6d8', '#eac6ef', '#fff4ec'], fruit: '#eea53f', gold: ['#e6bb4f', '#efcb68'], stone: '#c4bcae', moss: '#86a865', seed: '#a37a52', shadow: '#2f3a28' },
  dark: { soil: '#8f6a4b', grass: '#8fb878', wood: '#7f5a40', leaf: ['#73a862', '#64995a', '#85b86f', '#598f50'], today: '#cdef6a', flower: ['#f6c6d8', '#eac6ef', '#fff4ec'], fruit: '#eea53f', gold: ['#e6bb4f', '#efcb68'], stone: '#b5ad9f', moss: '#7c9d5d', seed: '#a37a52', shadow: '#0d1410' },
}

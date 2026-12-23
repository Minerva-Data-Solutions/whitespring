// The crown of a work tree (work-tree, v0.44.0): soft volumes that melt into one surface, described by a distance (how
// far a point is from it, negative inside). The same distance gives the surface, its normals, the shade it casts and
// where a leaf can sit. Called hundreds of thousands of times per tree: `distance` takes plain numbers and allocates nothing.
import type { MeshBuilder, Light } from './mesh'
import type { Traits } from './species'
import { add, clamp01, dot, mix, normalize, scale, smoothstep, type Vec } from './vector'

/** One puff as it is now: centre, radius and half height. */
export type Volume = { centre: Vec, radius: number, halfHeight: number }
export type SurfacePoint = { at: Vec, normal: Vec }
export type Crown = ReturnType<typeof createCrown>

export const SUN: Vec = [0.4964, 0.8007, 0.3363]
const FAR = 9
const CONE_TAPER = 0.78
/** A surface turned further away than this gets no sun whatever stands in front (the shader's own wrap ends here). */
const AWAY_FROM_SUN = -0.62

export function createCrown(volumes: Volume[], traits: Traits, size: number) {
  const { puff: shape } = traits
  const blend = traits.blend * size, bumpHeight = traits.bump.height * size, bumpFrequency = traits.bump.frequency / size

  function distance(x: number, y: number, z: number) {
    let nearest = FAR
    for (const { centre, radius, halfHeight } of volumes) {
      const dx = x - centre[0], dy = y - centre[1], dz = z - centre[2], level = dy / halfHeight
      let r = radius, h = halfHeight
      if (shape === 'flat') h *= mix(0.62, 1, smoothstep(-0.5, 0.5, level))
      else if (shape === 'cone') { h *= mix(0.6, 1.15, smoothstep(-0.6, 0.4, level)); r *= 1 - CONE_TAPER * smoothstep(-0.7, 1.25, level) }
      const d = (Math.sqrt((dx * dx + dz * dz) / (r * r) + dy * dy / (h * h)) - 1) * Math.min(r, h) * (shape === 'cone' ? 0.8 : 1)
      const overlap = Math.max(blend - Math.abs(nearest - d), 0) / blend
      nearest = Math.min(nearest, d) - overlap * overlap * blend * 0.25
    }
    return nearest + bumpHeight * Math.sin(x * bumpFrequency + 1) * Math.sin(y * bumpFrequency + 2) * Math.sin(z * bumpFrequency)
  }

  /** The nearest point of the surface, for a point already close to it. */
  function settle([x, y, z]: Vec): SurfacePoint {
    const step = 0.01, d = distance(x, y, z)
    const gx = (distance(x + step, y, z) - d) / step, gy = (distance(x, y + step, z) - d) / step, gz = (distance(x, y, z + step) - d) / step
    // The distance is not exact where a volume is flattened: its slope says how far the surface really is.
    const slope = Math.max(0.2, Math.sqrt(gx * gx + gy * gy + gz * gz)), away = d / slope
    const normal = normalize([gx, gy, gz])
    return { at: [x - normal[0] * away, y - normal[1] * away, z - normal[2] * away], normal }
  }

  /** The first point of the surface from `from` along `direction`; null when the ray misses it. */
  function meet(from: Vec, direction: Vec, reach: number): SurfacePoint | null {
    for (let travelled = 0, i = 0; i < 40 && travelled < reach; i++) {
      const at = add(from, scale(direction, travelled)), d = distance(...at)
      if (d < 0.003) return settle(at)
      travelled += Math.max(0.002, d * 0.8)
    }
    return null
  }

  /** How much sun reaches a point: a walk towards the sun that softens near the crown's edge. */
  function sunAt(at: Vec, normal: Vec) {
    if (!volumes.length || at[1] > top) return 1
    if (dot(normal, SUN) < AWAY_FROM_SUN) return 0
    const x = at[0] + normal[0] * 0.05, y = at[1] + normal[1] * 0.05, z = at[2] + normal[2] * 0.05
    let open = 1
    for (let travelled = 0.06, i = 0; i < 11 && travelled < 3.4; i++) {
      const d = distance(x + SUN[0] * travelled, y + SUN[1] * travelled, z + SUN[2] * travelled)
      open = Math.min(open, 0.5 + 0.5 * d / (0.16 * travelled + 0.03))
      if (open <= 0) return 0
      travelled += Math.max(0.07, d * 0.9)
    }
    return smoothstep(0, 1, open)
  }

  /** How open the sky is around a point: less in the folds and under the crown. */
  function skyAt(at: Vec, normal: Vec) {
    if (!volumes.length) return 1
    let closed = 0
    for (const reach of [0.1 * size, 0.24 * size, 0.45 * size]) {
      closed += Math.max(0, reach - distance(at[0] + normal[0] * reach, at[1] + normal[1] * reach, at[2] + normal[2] * reach)) / reach * 0.34
    }
    return clamp01(1 - closed)
  }

  const top = Math.max(0, ...volumes.map(v => v.centre[1] + v.halfHeight)), bottom = Math.min(FAR, ...volumes.map(v => v.centre[1] - v.halfHeight))
  return {
    volumes, top, bottom, distance, settle, meet, sunAt,
    lightAt: (at: Vec, normal: Vec): Light => ({ sky: skyAt(at, normal), sun: sunAt(at, normal) }),
  }
}

/** The box around the crown, cut into cubes: `cells` along its longest side. */
function gridAround(volumes: Volume[], cells: number) {
  const margin = 0.06, low: Vec = [FAR, FAR, FAR], high: Vec = [-FAR, -FAR, -FAR]
  for (const { centre, radius, halfHeight } of volumes) for (const axis of [0, 1, 2] as const) {
    const reach = (axis === 1 ? halfHeight * 1.15 : radius) + margin
    low[axis] = Math.min(low[axis], centre[axis] - reach)
    high[axis] = Math.max(high[axis], centre[axis] + reach)
  }
  const cell = Math.max(high[0] - low[0], high[1] - low[1], high[2] - low[2]) / cells
  const count = (axis: 0 | 1 | 2) => Math.ceil((high[axis] - low[axis]) / cell) + 2
  return { low, cell, nx: count(0), ny: count(1), nz: count(2) }
}

/** Cells per side of the blocks that are skipped whole when the surface is far from them. */
const BLOCK = 4
/** How fast `distance` can change per unit walked, at most: it runs ahead of the real one where a volume is flattened. */
const STEEPEST = 2
/** The crown's distance at every corner of the grid; far from the surface only its sign is right. */
function sampleField(crown: Crown, { low, cell, nx, ny, nz }: ReturnType<typeof gridAround>) {
  const field = new Float32Array(nx * ny * nz), half = (BLOCK - 1) / 2, far = STEEPEST * half * Math.sqrt(3) * cell
  for (let bz = 0; bz < nz; bz += BLOCK) for (let by = 0; by < ny; by += BLOCK) for (let bx = 0; bx < nx; bx += BLOCK) {
    const middle = crown.distance(low[0] + (bx + half) * cell, low[1] + (by + half) * cell, low[2] + (bz + half) * cell), isFar = Math.abs(middle) > far
    for (let z = bz; z < Math.min(nz, bz + BLOCK); z++) for (let y = by; y < Math.min(ny, by + BLOCK); y++) for (let x = bx; x < Math.min(nx, bx + BLOCK); x++) {
      field[x + nx * (y + ny * z)] = isFar ? middle : crown.distance(low[0] + x * cell, low[1] + y * cell, low[2] + z * cell)
    }
  }
  return field
}

/** The twelve edges of a cube, as pairs of its corners (bit 0 is x, bit 1 y, bit 2 z). */
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]] as const

/**
 * Turns the crown into triangles (surface nets): one vertex in every cube the surface crosses, joined with its
 * neighbours', so it stays smooth without a table of cases.
 */
export function addCrownSurface(mesh: MeshBuilder, crown: Crown, cells: number, colour: (point: SurfacePoint) => Vec) {
  if (!crown.volumes.length) return
  const grid = gridAround(crown.volumes, cells), { low, cell, nx, ny, nz } = grid, layer = nx * ny
  const field = sampleField(crown, grid)
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(k => (k & 1) + nx * ((k >> 1) & 1) + layer * (k >> 2))

  /** Where the surface crosses the cube at `i`: the middle of its crossed edges; null when it does not. */
  function crossing(i: number): Vec | null {
    let inside = 0
    for (let k = 0; k < 8; k++) if (field[i + corners[k]!]! < 0) inside++
    if (inside === 0 || inside === 8) return null
    let count = 0, x = 0, y = 0, z = 0
    for (const [a, b] of EDGES) {
      const from = field[i + corners[a]!]!, to = field[i + corners[b]!]!
      if (from < 0 === to < 0) continue
      const t = from / (from - to)
      x += mix(a & 1, b & 1, t); y += mix((a >> 1) & 1, (b >> 1) & 1, t); z += mix(a >> 2, b >> 2, t)
      count++
    }
    return [x / count, y / count, z / count]
  }

  const vertexOf = new Int32Array(layer * nz).fill(-1)
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const i = x + nx * y + layer * z, inCube = crossing(i)
    if (!inCube) continue
    const point = crown.settle([low[0] + (x + inCube[0]) * cell, low[1] + (y + inCube[1]) * cell, low[2] + (z + inCube[2]) * cell])
    vertexOf[i] = mesh.vertex(point.at, point.normal, colour(point), crown.lightAt(point.at, point.normal), true)
  }
  const quad = (a: number, b: number, c: number, d: number) => { mesh.triangle(a, b, c); mesh.triangle(a, c, d) }
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const i = x + nx * y + layer * z, isInside = field[i]! < 0
    if (isInside !== field[i + 1]! < 0) quad(vertexOf[i - nx - layer]!, vertexOf[i - layer]!, vertexOf[i]!, vertexOf[i - nx]!)
    if (isInside !== field[i + nx]! < 0) quad(vertexOf[i - 1 - layer]!, vertexOf[i - layer]!, vertexOf[i]!, vertexOf[i - 1]!)
    if (isInside !== field[i + layer]! < 0) quad(vertexOf[i - 1 - nx]!, vertexOf[i - nx]!, vertexOf[i]!, vertexOf[i - 1]!)
  }
}

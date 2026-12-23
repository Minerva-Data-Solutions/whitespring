// The mesh of one work tree (work-tree, v0.44.0): every shape goes into the same two arrays, so the whole tree is one
// draw. Light is baked in: each vertex carries how open its sky is and how much sun reaches it.
import { add, cross, dot, mix, normalize, pointOn, scale, smoothstep, subtract, type Curve, type Vec } from './vector'

/** Numbers per vertex: position 3, normal 3, colour 3, sky, sun, softness. */
export const VERTEX_SIZE = 12
export type Light = { sky: number, sun: number }
export type Mesh = { vertices: Float32Array, indices: Uint16Array }
export const FULL_LIGHT: Light = { sky: 1, sun: 1 }

export type MeshBuilder = ReturnType<typeof createMeshBuilder>

export function createMeshBuilder() {
  let vertices = new Float32Array(16384 * VERTEX_SIZE), indices = new Uint16Array(98304)
  let vertexCount = 0, indexCount = 0

  /** `soft` lets light through the surface, as leaves do. */
  function vertex(at: Vec, normal: Vec, colour: Vec, light: Light, soft = false) {
    const o = vertexCount * VERTEX_SIZE
    if (o + VERTEX_SIZE > vertices.length) { const grown = new Float32Array(vertices.length * 2); grown.set(vertices); vertices = grown }
    vertices[o] = at[0]; vertices[o + 1] = at[1]; vertices[o + 2] = at[2]
    vertices[o + 3] = normal[0]; vertices[o + 4] = normal[1]; vertices[o + 5] = normal[2]
    vertices[o + 6] = colour[0]; vertices[o + 7] = colour[1]; vertices[o + 8] = colour[2]
    vertices[o + 9] = light.sky; vertices[o + 10] = light.sun; vertices[o + 11] = soft ? 1 : 0
    return vertexCount++
  }
  function triangle(a: number, b: number, c: number) {
    if (indexCount + 3 > indices.length) { const grown = new Uint16Array(indices.length * 2); grown.set(indices); indices = grown }
    indices[indexCount++] = a; indices[indexCount++] = b; indices[indexCount++] = c
  }
  /** Joins `rows` × `columns` vertices, laid out row by row from `first`, into a sheet. */
  function sheet(first: number, rows: number, columns: number) {
    for (let row = 0; row < rows - 1; row++) for (let column = 0; column < columns - 1; column++) {
      const a = first + row * columns + column
      triangle(a, a + 1, a + columns); triangle(a + 1, a + columns + 1, a + columns)
    }
  }
  const finish = (): Mesh => ({ vertices: vertices.slice(0, vertexCount * VERTEX_SIZE), indices: indices.slice(0, indexCount) })
  return { vertex, triangle, sheet, finish, nextVertex: () => vertexCount }
}

export function addBall(mesh: MeshBuilder, centre: Vec, radii: Vec, colour: Vec, light = FULL_LIGHT, detail = 8) {
  const first = mesh.nextVertex(), rows = detail + 1, columns = detail * 2 + 1
  for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
    const polar = row * Math.PI / detail, around = column * Math.PI / detail
    const v: Vec = [Math.sin(polar) * Math.cos(around), Math.cos(polar), Math.sin(polar) * Math.sin(around)]
    mesh.vertex([centre[0] + v[0] * radii[0], centre[1] + v[1] * radii[1], centre[2] + v[2] * radii[2]], normalize([v[0] / radii[0], v[1] / radii[1], v[2] / radii[2]]), colour, light)
  }
  mesh.sheet(first, rows, columns)
}

/** Where along a leaf its edge has a point: more of them for a leaf big enough to see its edge. */
const LEAF_OUTLINE = [0.14, 0.34, 0.58, 0.8, 0.94]
const PETAL_OUTLINE = [0.45, 0.85]
export type Leaf = { at: Vec, direction: Vec, normal: Vec, length: number, width: number, colour: Vec, light: Light, isPetal?: boolean }
/** A rounded leaf, folded a little along its middle and with its tip curling down, lit as part of the surface it sits on. */
export function addLeaf(mesh: MeshBuilder, { at, direction, normal, length, width, colour, light, isPetal = false }: Leaf) {
  const side = normalize(cross(direction, normal)), up = cross(side, direction), lit = normalize(add(normal, scale(up, 0.35)))
  const fold = isPetal ? 0.05 : 0.32, curl = isPetal ? 0 : 0.08
  const point = (along: number, across: number) => {
    const lift = Math.abs(across) * 2 * fold * width - curl * length * along * along
    return mesh.vertex(add(at, add(scale(direction, along * length), add(scale(side, across * width), scale(up, lift)))), normalize(add(lit, scale(side, -across * 0.7))), colour, light, true)
  }
  const base = point(0, 0)
  let left = base, right = base
  for (const along of isPetal ? PETAL_OUTLINE : LEAF_OUTLINE) {
    const half = 0.5 * Math.sin(Math.PI * along ** 0.85) ** 0.8, nextLeft = point(along, half), nextRight = point(along, -half)
    if (left !== right) mesh.triangle(left, nextLeft, right)
    mesh.triangle(nextLeft, nextRight, right)
    left = nextLeft; right = nextRight
  }
  mesh.triangle(left, point(1, 0), right)
}

/** A vertical profile (radius, height) turned around the axis. */
export function addRevolved(mesh: MeshBuilder, profile: [radius: number, height: number][], colour: (height: number) => Vec, light: (at: Vec) => Light = () => FULL_LIGHT) {
  const sides = 64, first = mesh.nextVertex()
  profile.forEach(([radius, height], i) => {
    const before = profile[Math.max(0, i - 1)]!, after = profile[Math.min(profile.length - 1, i + 1)]!
    const outwards = before[1] - after[1], upwards = after[0] - before[0], ringColour = colour(height)
    for (let k = 0; k <= sides; k++) {
      const angle = k * 2 * Math.PI / sides, c = Math.cos(angle), s = Math.sin(angle), at: Vec = [radius * c, height, radius * s]
      mesh.vertex(at, normalize([outwards * c, upwards, outwards * s]), ringColour, light(at))
    }
  })
  mesh.sheet(first, profile.length, sides + 1)
}

export type Tube = {
  curve: Curve
  /** How much of the curve is out, 0…1. */
  reach: number
  rings: number
  sides: number
  /** The radius at `along` (0…1) of the tube, `height` above its foot, on the side facing `angle`. */
  radius: (along: number, height: number, angle: number) => number
  colour: (height: number) => Vec
  light: (at: Vec, normal: Vec) => Light
  /** The height its first ring lies flat at, whatever way the curve leaves; for a limb that stands on something. */
  standsAt?: number
}
/** A limb: rings along a curve, closing at the tip. */
export function addTube(mesh: MeshBuilder, { curve, reach, rings, sides, radius, colour, light, standsAt }: Tube) {
  const first = mesh.nextVertex()
  let reference: Vec = [1, 0, 0]
  for (let i = 0; i <= rings; i++) {
    const along = i / rings, t = along * reach, centre = pointOn(curve, t)
    const direction = normalize(subtract(pointOn(curve, t + 0.02), pointOn(curve, Math.max(0, t - 0.02))))
    reference = normalize(subtract(reference, scale(direction, dot(reference, direction))))
    const other = cross(direction, reference), height = centre[1] - curve[0][1], ringColour = colour(centre[1])
    for (let k = 0; k <= sides; k++) {
      const angle = k * 2 * Math.PI / sides, out = add(scale(reference, Math.cos(angle)), scale(other, Math.sin(angle)))
      const at = add(centre, scale(out, radius(along, height, angle) * (i === rings ? 0.35 : 1)))
      if (standsAt !== undefined) at[1] = mix(standsAt, at[1], smoothstep(0, 0.12, along))
      mesh.vertex(at, normalize([out[0], out[1] - 0.4 * (1 - smoothstep(0, 0.15, height)), out[2]]), ringColour, light(at, out))
    }
  }
  mesh.sheet(first, rings + 1, sides + 1)
}

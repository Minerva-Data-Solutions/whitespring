// Small vector maths for the work tree's drawing (work-tree).
export type Vec = [number, number, number]
/** A cubic Bézier curve. */
export type Curve = [Vec, Vec, Vec, Vec]

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** 0 at `from`, 1 at `to`, flat at both ends. */
export const smoothstep = (from: number, to: number, x: number) => {
  const t = clamp01((x - from) / (to - from))
  return t * t * (3 - 2 * t)
}
export const easeOut = (x: number) => 1 - (1 - clamp01(x)) ** 3

export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const subtract = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const scale = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const normalize = (a: Vec): Vec => scale(a, 1 / (Math.sqrt(dot(a, a)) || 1))
export const mixVec = (a: Vec, b: Vec, t: number): Vec => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
/** The unit vector on the horizontal plane at an angle. */
export const heading = (angle: number): Vec => [Math.cos(angle), 0, Math.sin(angle)]

export function pointOn([a, b, c, d]: Curve, t: number): Vec {
  const u = 1 - t, wa = u * u * u, wb = 3 * u * u * t, wc = 3 * u * t * t, wd = t * t * t
  return [
    wa * a[0] + wb * b[0] + wc * c[0] + wd * d[0],
    wa * a[1] + wb * b[1] + wc * c[1] + wd * d[1],
    wa * a[2] + wb * b[2] + wc * c[2] + wd * d[2],
  ]
}

/** A direction lying on the surface with normal `n`, turned by `angle` around it. */
export function tangent(n: Vec, angle: number): Vec {
  const side = normalize(cross(n, Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]))
  return add(scale(side, Math.cos(angle)), scale(cross(n, side), Math.sin(angle)))
}

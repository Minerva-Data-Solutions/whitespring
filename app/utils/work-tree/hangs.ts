// Where the strips of «Coses ben fetes» hang from a work tree and how they swing (well-done 02, v0.49.0). Pure: the
// places depend on the tree alone, so they stay the same however often it is drawn. A tree whose crown is still
// too small for them has them on little sticks in the grass.
import { START_VIEW } from './gl'
import type { Crown } from './crown'
import { inGrass, type Tree } from './scene'
import { dot, heading, mix, scale, type Vec } from './vector'

export const MAX_HANGS = 6
/** From how one looks at the tree at first: how far around, and how high in the crown (0…1). The first ones are in sight. */
const PLACES: [turn: number, height: number][] = [[-0.85, 0.3], [0.62, 0.22], [-0.2, 0.62], [1.35, 0.55], [2.5, 0.35], [-2.2, 0.45]]
const OUTSIDE = 3
/** Six strips do not fit on a narrower crown (half its width). */
const WIDE_ENOUGH = 0.2

export type Hang = { at: Vec, onStick: boolean }

/** The crown seen from one side at one height: where one touches it first, walking towards the trunk. */
const touch = (crown: Crown, out: Vec, height: number) => crown.meet([out[0] * OUTSIDE, height, out[2] * OUTSIDE], scale(out, -1), OUTSIDE)?.at

export function hangPlaces({ crown, base }: Pick<Tree, 'crown' | 'base'>): Hang[] {
  const halfWidth = Math.max(0, ...crown.volumes.map(({ centre: [x, , z], radius }) => Math.hypot(x, z) + radius))
  return PLACES.map(([turn, height]) => {
    const angle = Math.PI / 2 - START_VIEW.yaw + turn, out = heading(angle)
    const onStick: Hang = { at: inGrass(base, angle, 0.62).at, onStick: true }
    if (halfWidth < WIDE_ENOUGH) return onStick
    // Where the crown sticks out the most on that side, near that height: a bonsai's has gaps.
    const wanted = mix(crown.bottom, crown.top, height)
    const reach = (at: Vec) => dot(at, out) - 2 * Math.abs(at[1] - wanted)
    const found = [wanted, ...crown.volumes.map(({ centre }) => centre[1])].map(at => touch(crown, out, at)).filter(at => !!at)
    return found.length ? { at: found.reduce((best, at) => (reach(at) > reach(best) ? at : best)), onStick: false } : onStick
  })
}

/** A strip on its thread: how far it leans (radians) and how fast it is going. */
export type Sway = { tilt: number, speed: number }
/** One picture later: it swings back and settles, or follows a `push`. At rest it is exactly still. */
export function swing({ tilt, speed }: Sway, push = 0): Sway {
  const next = speed - tilt * 0.022 - speed * 0.045 + push
  return Math.abs(tilt + next) + Math.abs(next) > 0.002 ? { tilt: tilt + next, speed: next } : { tilt: 0, speed: 0 }
}

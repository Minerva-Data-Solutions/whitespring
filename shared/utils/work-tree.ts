// L'arbre de la feina (work-tree, v0.42.0): the ten levels, shared by the server (which answers `GET /me/tree`) and
// the app (which keeps the tree growing between two answers while the timer runs).

/** The species a person can choose (v0.44.0); the first is everyone's until they do. */
export const TREE_SPECIES = ['oak', 'bonsai', 'fir', 'pine', 'cherry'] as const
export type TreeSpecies = typeof TREE_SPECIES[number]

/** What `GET /me/tree` (and `tree` in `GET /today`) answers. */
export interface WorkTree { species: TreeSpecies, totalMinutes: number, todayMinutes: number, level: number, levelFromMinutes: number, nextLevelMinutes: number | null, growth: number, growingNow: boolean, seed: number }

/** What the team sees of a person's tree: its level, never the hours or the exact growth behind it. */
export interface SharedTree { species: TreeSpecies, level: number, seed: number }
/** Someone and the tree they share. */
export type TreeOwner = { person: { id: string, name: string }, tree: SharedTree }

/** Where each level starts, in hours of registered work (CONFIRMAT 2026-12-16). A full-time year is about 1.700 h. */
export const TREE_LEVEL_HOURS = [0, 5, 25, 75, 200, 500, 1000, 2000, 4000, 8000] as const
const LAST = TREE_LEVEL_HOURS.length - 1

/**
 * The level (1–10) for a total, where it started and where the next one starts (null on the last), and the growth
 * 0…1 the drawing uses: each level is an equal step, so the first ones come within days and the last ones take years.
 */
export function treeLevel(totalMinutes: number) {
  const hours = Math.max(0, totalMinutes) / 60
  let i = 0
  while (i < LAST && hours >= TREE_LEVEL_HOURS[i + 1]!) i++
  const from = TREE_LEVEL_HOURS[i]!, to = TREE_LEVEL_HOURS[i + 1]
  const growth = to == null ? 1 : (i + (hours - from) / (to - from)) / LAST
  return { level: i + 1, levelFromMinutes: from * 60, nextLevelMinutes: to == null ? null : to * 60, growth: Math.min(1, growth) }
}

/** The growth that stands for a whole level (its middle), for a tree of which only the level is known. */
export const levelGrowth = (level: number) => Math.min(1, (level - 0.5) / LAST)

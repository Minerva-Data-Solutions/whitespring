// Which drafts the publication review has ticked (client-portal J10).

export const draftKey = (d: { kind: string, id: string }) => `${d.kind}:${d.id}`

/** How many drafts go out in one publication. */
export const PUBLISH_MAX = 50

interface Tickable { kind: string, id: string, newerPublished?: number | null }

/**
 * A new review ticks your only draft when there is nothing else. A colleague's draft is never ticked on its own, not
 * even when it is the only one left, and neither is one that can no longer be published.
 */
export function preselectedDrafts(drafts: (Tickable & { mine: boolean })[]) {
  return drafts.filter(d => !d.newerPublished && d.mine && drafts.length === 1).map(draftKey)
}

/** While a review goes on, only what was already ticked and can still be published stays ticked. */
export function keptTicks(drafts: Tickable[], ticked: ReadonlySet<string>) {
  return drafts.filter(d => !d.newerPublished && ticked.has(draftKey(d))).map(draftKey)
}

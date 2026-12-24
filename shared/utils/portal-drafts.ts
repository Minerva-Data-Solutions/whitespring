// Which drafts the publication review starts with ticked (client-portal J10).

export const draftKey = (d: { kind: string, id: string }) => `${d.kind}:${d.id}`

/** How many drafts go out in one publication. */
export const PUBLISH_MAX = 50

/**
 * The one just saved or opened from, or your only draft when there is nothing else. A colleague's draft is never
 * ticked on its own, not even when it is the only one left, and neither is one that can no longer be published.
 */
export function preselectedDrafts(drafts: { kind: string, id: string, mine: boolean, newerPublished?: number | null }[], opened?: string | null) {
  return drafts.filter(d => !d.newerPublished && (draftKey(d) === opened || (d.mine && drafts.length === 1))).map(draftKey)
}

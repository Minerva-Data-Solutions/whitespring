// Which drafts the publication review has ticked (client-portal J10).

export const draftKey = (d: { kind: string, id: string }) => `${d.kind}:${d.id}`

/** How many drafts go out in one publication. */
export const PUBLISH_MAX = 50

interface Tickable { kind: string, id: string, revision: number, title?: string, text?: string | null, authorName?: string | null, newerPublished?: number | null }

/** What is ticked: each draft with the state of it that was looked at. */
export type Ticks = ReadonlyMap<string, string>

/**
 * The state of a draft that a tick holds for. The project's sentence and its contact share one counter and keep their id
 * when they are discarded and written again, so they are told by what they say and who prepared it.
 */
export const stateOf = (d: Tickable) => (d.kind === 'info' || d.kind === 'contact' ? JSON.stringify([d.title, d.text, d.authorName]) : String(d.revision))

/**
 * A new review ticks your only draft when there is nothing else. A colleague's draft is never ticked on its own, not
 * even when it is the only one left, and neither is one that can no longer be published.
 */
export function preselectedDrafts<T extends Tickable & { mine: boolean }>(drafts: T[]) {
  return drafts.filter(d => !d.newerPublished && d.mine && drafts.length === 1)
}

/**
 * While a review goes on, only what was already ticked, can still be published and says what it said stays ticked: a
 * draft somebody else changed or replaced has to be read again (`moved`). `own`: what this person has just saved.
 */
export function keptTicks(drafts: Tickable[], ticked: Ticks, own: (d: Tickable) => boolean = () => false) {
  const kept = new Map<string, string>()
  const moved: string[] = []
  for (const d of drafts) {
    const [key, state] = [draftKey(d), stateOf(d)]
    if (d.newerPublished || !ticked.has(key)) continue
    if (ticked.get(key) === state || own(d)) kept.set(key, state)
    else moved.push(key)
  }
  return { kept, moved }
}

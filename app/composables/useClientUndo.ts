// «Desfés» for the Clients screens (visual-redesign OR-11/12): right after a stage move, a step done or cancelled, or
// an offer sent or lost, the screen pins the event it just made (the newest of mine in the client's feed that matches)
// and the toast reverts exactly that one. If someone changed it since, the server refuses (`409 undo_stale`): the toast
// never reverts another person's move. The rule lives in `server/services/pipeline/feed.ts`; the screens only ask.
export interface FeedEvent { action: string, resourceId: string, from: string | null, to: string | null, undo: boolean }
interface Feed { items: { id: string, type: 'activity' | 'event', authorId: string | null, event?: FeedEvent }[] }

const stale = () => createError({ statusCode: 409, data: { code: 'undo_stale' } })

export function useClientUndo() {
  const me = useMe()
  /** Call right after the change; the returned function is the toast's action. */
  return async function pinUndo(clientId: string, match: (e: FeedEvent) => boolean): Promise<() => Promise<void>> {
    const feed = await $fetch<Feed>(`/api/v1/clients/${clientId}/feed` as string, { query: { limit: 20 } }).catch(() => null)
    const it = feed?.items.find(i => i.type === 'event' && i.authorId === me.value?.id && i.event!.undo && match(i.event!))
    if (!it) return async () => { throw stale() }
    return async () => { await $fetch(`/api/v1/clients/${clientId}/feed/${it.id}/undo` as string, { method: 'POST' }) }
  }
}

// «Desfés» for the Clients screens (visual-redesign OR-11/12): the server reverts the newest event of the client's feed
// that matches (a stage move, a step done or cancelled, an offer sent or lost) while its state still holds, and retires
// it from «Activitat». The screens only ask; the rule lives in `server/services/pipeline/feed.ts`.
export interface FeedEvent { action: string, resourceId: string, from: string | null, to: string | null, undo: boolean }
interface Feed { items: { id: string, type: 'activity' | 'event', event?: FeedEvent }[] }

export function useClientUndo() {
  return async function undoLast(clientId: string, match: (e: FeedEvent) => boolean) {
    const feed = await $fetch<Feed>(`/api/v1/clients/${clientId}/feed` as string, { query: { limit: 20 } })
    const it = feed.items.find(i => i.type === 'event' && i.event!.undo && match(i.event!))
    if (!it) throw createError({ statusCode: 409, data: { code: 'undo_stale' } })
    await $fetch(`/api/v1/clients/${clientId}/feed/${it.id}/undo` as string, { method: 'POST' })
  }
}

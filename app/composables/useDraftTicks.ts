// What is ticked to publish on a project's portal (client-portal J10), for the review and for the first opening. A tick
// holds for what was on screen: a draft somebody else changes loses it and is named, so nobody publishes it unread.
import type { PortalDraft } from '~/utils/portal-team'
import { draftKey, keptTicks, stateOf } from '#shared/utils/portal-drafts'

type Match = (d: PortalDraft) => boolean

export function useDraftTicks(drafts: Ref<PortalDraft[]>) {
  const ticked = ref(new Map<string, string>())
  const moved = ref(new Set<string>())
  let own: Match = () => false

  function set(d: PortalDraft, on: boolean) {
    if (on) ticked.value.set(draftKey(d), stateOf(d))
    else ticked.value.delete(draftKey(d))
    moved.value.delete(draftKey(d))
  }
  function start(first: PortalDraft[]) {
    ticked.value = new Map(first.map(d => [draftKey(d), stateOf(d)]))
    moved.value = new Set()
  }
  // At once, so what was read while saving is already compared when the save is over.
  watch(drafts, (now) => {
    const next = keptTicks(now, ticked.value, d => own(d as PortalDraft))
    ticked.value = next.kept
    const here = new Set(now.map(draftKey))
    moved.value = new Set([...moved.value, ...next.moved].filter(key => here.has(key)))
  }, { flush: 'sync' })

  return {
    moved, set, start,
    has: (d: PortalDraft) => ticked.value.has(draftKey(d)),
    /** The server says these are not what was looked at. */
    drop(items: { kind: string, id: string }[]) {
      for (const key of items.map(draftKey)) if (ticked.value.delete(key)) moved.value.add(key)
    },
    /** What this person has just saved keeps its tick through the reading that follows. */
    async keeping(match: Match, reload: () => Promise<unknown>) {
      own = match
      try { await reload() }
      finally { own = () => false }
    },
  }
}
export type DraftTicks = ReturnType<typeof useDraftTicks>

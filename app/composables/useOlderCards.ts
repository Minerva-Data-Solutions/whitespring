// A list of cards read page by page (well-done, v0.49.0): the first page comes with the page itself (`useRead`), and
// «Mostra'n més» asks for the ones after the last one on screen.
import type { WellDoneCard } from '~/utils/well-done'

export const CARDS_PER_PAGE = 50

export function useOlderCards(first: Ref<WellDoneCard[]>, refreshFirst: () => Promise<unknown>, readAfter: (id: string) => Promise<WellDoneCard[]>) {
  const { t } = useI18n()
  const toasts = useToasts()
  const older = ref<WellDoneCard[]>([])
  const hasMore = ref(false)
  const isLoading = ref(false)
  /** Changes with the first page: older cards on their way then belong to a list that is no longer on screen. */
  let list = 0
  function startOver() {
    list++
    older.value = []
    isLoading.value = false
    hasMore.value = first.value.length === CARDS_PER_PAGE
  }
  watch(first, startOver, { immediate: true })
  const cards = computed(() => [...first.value, ...older.value])
  async function loadMore() {
    const last = cards.value.at(-1), asked = list
    if (isLoading.value || !last) return
    isLoading.value = true
    try {
      const page = await readAfter(last.id)
      if (asked !== list) return
      older.value = [...older.value, ...page]
      hasMore.value = page.length === CARDS_PER_PAGE
    }
    catch (error) {
      console.error('[well-done] reading older cards failed', errorCode(error))
      if (asked !== list) return
      if (errorCode(error) !== 'invalid_cursor') { toasts.error(error); return }
      // The last card on screen is gone, and with it the place to go on from.
      startOver()
      await refreshFirst()
      toasts.warning(t('wellDone.listChanged'))
    }
    finally { if (asked === list) isLoading.value = false }
  }
  return { cards, hasMore, isLoading, loadMore }
}

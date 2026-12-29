// A list of cards read page by page (well-done, v0.49.0): the first page comes with the page itself (`useRead`), and
// «Mostra'n més» asks for the ones from before the last one on screen.
import type { WellDoneCard } from '~/utils/well-done'

export const CARDS_PER_PAGE = 50

export function useOlderCards(first: Ref<WellDoneCard[]>, readBefore: (before: string) => Promise<WellDoneCard[]>) {
  const toasts = useToasts()
  const older = ref<WellDoneCard[]>([])
  const hasMore = ref(false)
  // The first page read again starts the list over.
  watch(first, (page) => { older.value = []; hasMore.value = page.length === CARDS_PER_PAGE }, { immediate: true })
  const cards = computed(() => [...first.value, ...older.value])
  async function loadMore() {
    try {
      const page = await readBefore(cards.value.at(-1)!.createdAt)
      older.value = [...older.value, ...page]
      hasMore.value = page.length === CARDS_PER_PAGE
    }
    catch (error) { toasts.error(error) }
  }
  return { cards, hasMore, loadMore }
}

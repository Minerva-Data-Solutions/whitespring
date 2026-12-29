<script setup lang="ts">
// «Coses ben fetes» (well-done, v0.49.0): the cards waiting for me, then everything I have — what I was sent, what I
// took from projects and my private notes — newest first. `?card=<id>` (a notice) opens on that card, wherever it is.
import { cardKeepsake, newestFirst, noteKeepsake, type Keepsake, type WellDoneCard } from '~/utils/well-done'
import type { PrivateNote } from '~/composables/usePrivateNotes'
const FILTERS = ['all', 'received', 'project', 'private', 'written'] as const
type Filter = typeof FILTERS[number]
const { t } = useI18n()
useHead({ title: t('wellDone.title') })
const route = useRoute()
const toasts = useToasts()
const { notes, state: notesState, unsavedCode, load: loadNotes } = usePrivateNotes()
const filter = usePersistedRef<Filter>('well-done.filter', 'all')
const box = computed(() => (filter.value === 'written' ? 'written' : 'collection'))

const [{ data: waiting, refresh: refreshWaiting, error: waitingError }, { data: cards, refresh, error }] = await Promise.all([
  useRead<WellDoneCard[]>('/api/v1/well-done', { query: { box: 'pending', limit: CARDS_PER_PAGE }, default: () => [] }),
  useRead<WellDoneCard[]>('/api/v1/well-done', { query: computed(() => ({ box: box.value, limit: CARDS_PER_PAGE })), default: () => [] }),
])
const readAfter = (box: string, after: string) => $fetch<WellDoneCard[]>('/api/v1/well-done' as string, { query: { box, limit: CARDS_PER_PAGE, after } })
const { cards: pending, hasMore: hasMoreWaiting, isLoading: isLoadingWaiting, loadMore: loadMoreWaiting } = useOlderCards(waiting, refreshWaiting, after => readAfter('pending', after))
const { cards: loaded, hasMore, isLoading, loadMore } = useOlderCards(cards, refresh, after => readAfter(box.value, after))

onMounted(() => loadNotes())
/** In «Totes», only when they are there and closed: preparing them can wait until the first one. */
const showsGate = computed(() => !!unsavedCode.value || (filter.value === 'private' ? notesState.value !== 'open' : filter.value === 'all' && ['locked', 'failed'].includes(notesState.value)))
const entries = computed(() => {
  const shownCards = filter.value === 'private' ? [] : loaded.value.map(cardKeepsake).filter(({ kind }) => filter.value === 'all' || filter.value === 'written' || kind === filter.value)
  // While older cards are still to come, the notes from before them wait, so the order never changes on screen.
  const until = filter.value === 'all' && hasMore.value ? loaded.value.at(-1)!.createdAt : ''
  const shownNotes = filter.value === 'all' || filter.value === 'private' ? notes.value.filter(note => note.createdAt >= until) : []
  return [...shownCards, ...shownNotes.map(noteKeepsake)].sort(newestFirst)
})

/** Not all of them at once: notes come all together, and there may be hundreds. */
const room = ref(CARDS_PER_PAGE)
watch(filter, () => { room.value = CARDS_PER_PAGE })
const shown = computed(() => entries.value.slice(0, room.value))
const hasMoreToShow = computed(() => entries.value.length > room.value || (filter.value !== 'private' && hasMore.value))
async function showMore() {
  room.value += CARDS_PER_PAGE
  if (entries.value.length < room.value && filter.value !== 'private' && hasMore.value) await loadMore()
}

const form = ref<{ open: (options?: { card?: WellDoneCard, note?: PrivateNote }) => void } | null>(null)
const newCode = ref<{ open: () => void } | null>(null)
const reload = () => Promise.all([refreshWaiting(), refresh()])

const collectionTitle = ref<HTMLElement>()
const decided = (id?: string) => keepCardFocus(id, reload, () => collectionTitle.value)
const opened = ref<{ open: (keepsake: Keepsake) => void } | null>(null)
/** Where it is on the page, or apart when it is further down than what was read. */
async function showCard(id: string) {
  await nextTick()
  const onPage = [...document.querySelectorAll<HTMLElement>('[data-card]')].find(el => el.dataset.card === id)
  if (onPage) {
    onPage.scrollIntoView({ block: 'center' })
    onPage.focus({ preventScroll: true })
    return
  }
  try { opened.value?.open(cardKeepsake(await $fetch<WellDoneCard>(`/api/v1/well-done/${id}` as string))) }
  catch (error) {
    console.error('[well-done] opening a card failed', errorCode(error))
    toasts.error(errorCode(error) === 'not_found' ? t('wellDone.gone') : error)
  }
}
onMounted(() => watch(() => route.query.card, (id) => { if (typeof id === 'string') void showCard(id) }, { immediate: true }))
</script>

<template>
  <div class="flex flex-col gap-6 sm:gap-8">
    <PageHeader :title="t('wellDone.title')" :subtitle="t('wellDone.subtitle')">
      <template #actions><button type="button" class="btn btn-primary btn-sm gap-2" @click="form?.open()"><AppIcon name="plus" :size="16" />{{ t('wellDone.write') }}</button></template>
    </PageHeader>
    <div v-if="error" class="card bg-base-100"><LoadError @retry="reload()" /></div>
    <template v-else>
      <LoadError v-if="waitingError" compact :text="t('wellDone.pendingFailed')" @retry="refreshWaiting()" />
      <section v-else-if="pending.length" class="flex flex-col gap-3" aria-labelledby="well-done-pending">
        <div>
          <h2 id="well-done-pending" class="section-title">{{ t('wellDone.pending') }}</h2>
          <p class="text-sm muted">{{ t('wellDone.pendingHelp') }}</p>
        </div>
        <ul class="wish-strips"><li v-for="card in pending" :key="card.id"><WellDoneCardItem :card="card" @changed="c => decided(c.id)" @left="decided" /></li></ul>
        <button v-if="hasMoreWaiting" type="button" class="btn btn-sm w-fit self-center" :disabled="isLoadingWaiting" @click="loadMoreWaiting">{{ t('wellDone.more') }}</button>
      </section>

      <section class="flex flex-col gap-4" aria-labelledby="well-done-collection">
        <h2 id="well-done-collection" ref="collectionTitle" tabindex="-1" class="section-title">{{ t('wellDone.collection') }}</h2>
        <div class="flex flex-wrap items-center gap-2">
          <div class="flex flex-wrap gap-1.5" role="group" :aria-label="t('wellDone.filterLabel')">
            <button v-for="option in FILTERS" :key="option" type="button" class="btn btn-sm" :class="filter === option ? 'pick-on' : 'btn-ghost'" :aria-pressed="filter === option" @click="filter = option">{{ t(`wellDone.filters.${option}`) }}</button>
          </div>
          <button v-if="filter === 'private' && notesState === 'open'" type="button" class="btn btn-ghost btn-sm sm:ml-auto" @click="newCode?.open()">{{ t('wellDone.vault.newCode') }}</button>
        </div>
        <div v-if="showsGate" class="card bg-base-100"><div class="card-body"><PrivateNotesGate /></div></div>
        <ul v-if="entries.length" class="wish-strips">
          <li v-for="{ id, card, note } in shown" :key="id">
            <WellDoneCardItem v-if="card" :card="card" @changed="c => decided(c.id)" @left="decided" @edit="c => form?.open({ card: c })" />
            <PrivateNoteItem v-else-if="note" :note="note" @edit="n => form?.open({ note: n })" @left="collectionTitle?.focus()" />
          </li>
        </ul>
        <EmptyState v-else-if="filter === 'private' ? notesState === 'open' : !hasMore" icon="heart" :title="t(filter === 'written' ? 'wellDone.emptyWritten' : 'wellDone.empty')" :text="t(filter === 'written' ? 'wellDone.emptyWrittenText' : 'wellDone.emptyText')">
          <button type="button" class="btn btn-sm" @click="form?.open()">{{ t('wellDone.write') }}</button>
        </EmptyState>
        <button v-if="hasMoreToShow" type="button" class="btn btn-sm w-fit self-center" :disabled="isLoading" @click="showMore">{{ t('wellDone.more') }}</button>
      </section>
    </template>
    <WellDoneForm ref="form" @saved="reload" />
    <OpenedKeepsake ref="opened" @changed="decided()" @edit="card => form?.open({ card })" />
    <NewRecoveryCode ref="newCode" />
  </div>
</template>

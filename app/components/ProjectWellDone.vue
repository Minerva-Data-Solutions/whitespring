<script setup lang="ts">
// A project's «Coses ben fetes» (well-done 03): what went well, read by whoever of the team sees the project. Anyone
// can hang one on their own tree.
import type { WellDoneCard } from '~/utils/well-done'
const props = defineProps<{ project: { id: string, name: string } }>()
const { t } = useI18n()
const { data: cards, refresh, error, status } = useRead<WellDoneCard[]>(() => `/api/v1/projects/${props.project.id}/well-done`, { query: { limit: CARDS_PER_PAGE }, default: () => [] })
const { cards: loaded, hasMore, isLoading, loadMore } = useOlderCards(cards, refresh, after => $fetch<WellDoneCard[]>(`/api/v1/projects/${props.project.id}/well-done` as string, { query: { limit: CARDS_PER_PAGE, after } }))
const title = ref<HTMLElement>()
const decided = (id: string) => keepCardFocus(id, refresh, () => title.value)
const form = ref<{ open: (options?: { card?: WellDoneCard }) => void } | null>(null)
</script>

<template>
  <section class="flex flex-col gap-4" aria-labelledby="project-well-done">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 id="project-well-done" ref="title" tabindex="-1" class="section-title">{{ t('wellDone.title') }}</h2>
        <p class="text-sm muted">{{ t('wellDone.projectHelp') }}</p>
      </div>
      <button type="button" class="btn btn-primary btn-sm gap-2" @click="form?.open()"><AppIcon name="plus" :size="16" />{{ t('wellDone.write') }}</button>
    </div>
    <LoadError v-if="error" @retry="refresh()" />
    <div v-else-if="!loaded.length && status === 'pending'" class="skeleton h-48 w-full" />
    <EmptyState v-else-if="!loaded.length" icon="heart" :title="t('wellDone.projectEmpty')" :text="t('wellDone.projectEmptyText')" />
    <ul v-else class="wish-strips">
      <li v-for="card in loaded" :key="card.id"><WellDoneCardItem :card="card" @changed="c => decided(c.id)" @left="decided" @edit="c => form?.open({ card: c })" /></li>
    </ul>
    <button v-if="hasMore" type="button" class="btn btn-sm w-fit self-center" :disabled="isLoading" @click="loadMore">{{ t('wellDone.more') }}</button>
    <WellDoneForm ref="form" :project="project" @saved="refresh()" />
  </section>
</template>

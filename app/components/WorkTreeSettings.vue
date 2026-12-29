<script setup lang="ts">
// Configuració › Temps, «L'arbre de la feina» (work-tree, v0.42.0): whether I see it on Today and, since v0.44.0, which
// species it is and whether the team sees it; and, since v0.49.0, whether «Coses ben fetes» show on Today too. Each
// choice is saved at once.
import { TREE_SPECIES, type TreeSpecies } from '#shared/utils/work-tree'

const { t } = useI18n()
const me = useMe()
const toasts = useToasts()
const { data: tree } = useRead('/api/v1/me/tree', { lazy: true })

const { ask, shown, busy } = useAsked()
const isShown = computed(() => shown('show', me.value?.showWorkTree !== false))
const isShared = computed(() => shown('share', me.value?.shareWorkTree !== false))
const showsWellDone = computed(() => shown('wellDone', me.value?.showWellDone !== false))

async function save(change: Partial<Pick<Me, 'showWorkTree' | 'shareWorkTree' | 'treeSpecies' | 'showWellDone'>>, done: string) {
  try {
    me.value = await $fetch<Me>('/api/v1/me/preferences' as string, { method: 'PATCH', body: change })
    toasts.success(done)
    return true
  }
  catch (error) {
    toasts.error(error)
    return false
  }
}
const saveShown = (event: Event) => ask<boolean>(event, 'show', on => save({ showWorkTree: on }, t(on ? 'settings.workTreeOn' : 'settings.workTreeOff')))
const saveShared = (event: Event) => ask<boolean>(event, 'share', on => save({ shareWorkTree: on }, t(on ? 'settings.workTreeShareOn' : 'settings.workTreeShareOff')))
const saveWellDone = (event: Event) => ask<boolean>(event, 'wellDone', on => save({ showWellDone: on }, t(on ? 'settings.wellDoneOn' : 'settings.wellDoneOff')))

// The arrows move and choose, so several may come in a row: they are saved in order, only the last one asked for.
const species = ref<TreeSpecies>(me.value?.treeSpecies ?? 'oak')
let saving = Promise.resolve()
function saveSpecies() {
  saving = saving.then(async () => {
    const asked = species.value
    if (asked === me.value?.treeSpecies) return
    const isSaved = await save({ treeSpecies: asked }, t('settings.workTreeSpeciesSaved', { name: t(`today.tree.species.${asked}`) }))
    if (!isSaved && species.value === asked) species.value = me.value?.treeSpecies ?? 'oak'
  })
}
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="work-tree-title">
    <div class="card-body gap-4">
      <div class="flex flex-col gap-1">
        <h2 id="work-tree-title" class="section-title">{{ t('settings.workTree') }}</h2>
        <p class="text-sm">{{ t('settings.workTreeHelp') }}</p>
      </div>
      <label class="label cursor-pointer justify-start gap-3 min-h-6 w-fit">
        <input type="checkbox" role="switch" class="toggle toggle-sm" :checked="isShown" :aria-busy="busy('show')" @change="saveShown">
        <span>{{ t('settings.workTreeShow') }}</span>
      </label>
      <div class="flex flex-col gap-1">
        <label class="label cursor-pointer justify-start gap-3 min-h-6 w-fit">
          <input type="checkbox" role="switch" class="toggle toggle-sm" :checked="isShared" :aria-busy="busy('share')" aria-describedby="work-tree-share-help" @change="saveShared">
          <span>{{ t('settings.workTreeShare') }}</span>
        </label>
        <p id="work-tree-share-help" class="text-sm muted">{{ t(isShared ? 'settings.workTreeShared' : 'settings.workTreeUnshared') }}</p>
      </div>
      <div class="flex flex-col gap-1">
        <label class="label cursor-pointer justify-start gap-3 min-h-6 w-fit">
          <input type="checkbox" role="switch" class="toggle toggle-sm" :checked="showsWellDone" :aria-busy="busy('wellDone')" aria-describedby="well-done-show-help" @change="saveWellDone">
          <span>{{ t('settings.wellDoneShow') }}</span>
        </label>
        <p id="well-done-show-help" class="text-sm muted">{{ t('settings.wellDoneHelp') }}</p>
      </div>
      <fieldset aria-describedby="work-tree-species-help">
        <legend class="font-semibold">{{ t('settings.workTreeSpecies') }}</legend>
        <p id="work-tree-species-help" class="text-sm muted">{{ t('settings.workTreeSpeciesHelp') }}</p>
        <div class="species mt-3 grid gap-3">
          <label v-for="kind in TREE_SPECIES" :key="kind" class="species-card relative flex flex-col items-center gap-1 rounded-box border border-(--edge) p-3 cursor-pointer">
            <input v-model="species" type="radio" name="work-tree-species" :value="kind" class="radio radio-sm absolute left-3 top-3" @change="saveSpecies">
            <ClientOnly>
              <LazyTreePicture v-if="tree" :tree="{ species: kind, level: tree.level, seed: tree.seed }" class="w-full h-36" />
              <div v-else class="h-36" />
              <template #fallback><div class="h-36" /></template>
            </ClientOnly>
            <span class="font-semibold">{{ t(`today.tree.species.${kind}`) }}</span>
          </label>
        </div>
      </fieldset>
    </div>
  </section>
</template>

<style scoped>
.species { grid-template-columns: repeat(auto-fill, minmax(min(8rem, 45%), 1fr)); }
.species-card { background: color-mix(in oklab, var(--tone-sky) 45%, var(--color-base-100)); }
.species-card:has(:checked) { background: var(--tone-sky); box-shadow: 3px 3px 0 var(--edge-ink); }
.species-card:has(:focus-visible) { outline: 2px solid var(--focus); outline-offset: 2px; }
</style>

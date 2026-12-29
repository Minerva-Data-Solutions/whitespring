<script setup lang="ts">
// Someone's tree opened from «Equip» or the forest (well-done, v0.49.0): it can be turned, and the «coses ben fetes»
// they hung on it can be read, those this reader may see.
import { levelGrowth, type SharedTree } from '#shared/utils/work-tree'
import { MAX_HANGS } from '~/utils/work-tree/hangs'
import { cardKeepsake, type Keepsake, type WellDoneCard } from '~/utils/well-done'
type Shared = { person: { id: string, name: string }, tree: SharedTree }
const { t } = useI18n()
const stripOf = useStripLabel()
const dialog = ref<HTMLDialogElement>()
const shared = shallowRef<Shared | null>(null)
const cards = ref<WellDoneCard[]>([])
const state = ref<'loading' | 'ready' | 'failed'>('loading')
let opener: HTMLElement | null = null

const keepsakes = computed(() => cards.value.map(cardKeepsake))
const opened = ref<{ open: (keepsake: Keepsake) => void } | null>(null)
const openStrip = (id: string) => opened.value?.open(keepsakes.value.find(keepsake => keepsake.id === id)!)

async function read() {
  const { id } = shared.value!.person
  state.value = 'loading'
  try {
    const found = await $fetch<WellDoneCard[]>(`/api/v1/users/${id}/well-done` as string, { query: { limit: MAX_HANGS } })
    if (shared.value?.person.id !== id) return
    cards.value = found
    state.value = 'ready'
  }
  catch (error) {
    console.error('[well-done] could not read the cards of a tree', errorCode(error))
    state.value = 'failed'
  }
}
function open(asked: Shared) {
  opener = document.activeElement as HTMLElement | null
  shared.value = asked
  cards.value = []
  dialog.value?.showModal()
  void read()
}
function closed() {
  shared.value = null
  opener?.focus()
}
defineExpose({ open })
</script>

<template>
  <dialog ref="dialog" class="modal modal-bottom sm:modal-middle" aria-labelledby="person-tree-title" @close="closed">
    <div v-if="shared" class="modal-box max-w-xl flex flex-col gap-3">
      <div class="flex items-start justify-between gap-3">
        <div>
          <h2 id="person-tree-title" class="text-lg font-bold">{{ t('wellDone.treeOf', { name: shared.person.name }) }}</h2>
          <p class="text-sm muted">{{ t('today.tree.level', { n: shared.tree.level, name: t(`today.tree.levels.${shared.tree.level}`) }) }}</p>
        </div>
        <form method="dialog"><button class="btn btn-ghost btn-sm btn-square" :aria-label="t('common.close')"><AppIcon name="close" :size="18" /></button></form>
      </div>
      <LazyHungTree
        class="h-80" :species="shared.tree.species" :seed="shared.tree.seed" :growth="levelGrowth(shared.tree.level)" :today-minutes="0" :strips="keepsakes.map(stripOf)"
        :label="t('wellDone.treeAlt', { level: t(`today.tree.levels.${shared.tree.level}`) })" @open="openStrip"
      />
      <LoadError v-if="state === 'failed'" compact @retry="read()" />
      <p v-else-if="state === 'ready' && !cards.length" class="text-sm muted">{{ t('wellDone.treeEmpty') }}</p>
    </div>
    <OpenedKeepsake ref="opened" @changed="read()" />
    <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
  </dialog>
</template>

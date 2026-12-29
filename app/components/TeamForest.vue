<script setup lang="ts">
// «El bosc de l'equip» (work-tree, v0.44.0): the trees people share, side by side at the same scale, from more to fewer
// registered hours. The server only says species and level (GET /team/trees), so nobody's hours can be read here. Each
// one opens larger, with the «coses ben fetes» that hang from it (well-done, v0.49.0).
import type { SharedTree } from '#shared/utils/work-tree'

const { t } = useI18n()
const { data: trees, error, refresh, status } = useRead<{ person: { id: string, name: string }, me: boolean, tree: SharedTree }[]>('/api/v1/team/trees', { immediate: false })
const dialog = ref<HTMLDialogElement>()
const personTree = ref<{ open: (shared: { person: { id: string, name: string }, tree: SharedTree }) => void } | null>(null)
const isOpen = ref(false)
let opener: HTMLElement | null = null

function open() {
  opener = document.activeElement as HTMLElement | null
  isOpen.value = true
  dialog.value?.showModal()
  void refresh()
}
function closed() {
  isOpen.value = false
  opener?.focus()
}
defineExpose({ open })
</script>

<template>
  <dialog ref="dialog" class="modal modal-bottom sm:modal-middle" aria-labelledby="team-forest-title" @close="closed">
    <div v-if="isOpen" class="modal-box max-w-5xl flex flex-col gap-4">
      <div class="flex items-start justify-between gap-3">
        <div>
          <h2 id="team-forest-title" class="text-lg font-bold">{{ t('team.forest.title') }}</h2>
          <p class="text-sm muted">{{ t('team.forest.order') }}</p>
        </div>
        <form method="dialog"><button class="btn btn-ghost btn-sm btn-square" :aria-label="t('common.close')"><AppIcon name="close" :size="18" /></button></form>
      </div>
      <LoadError v-if="error" @retry="refresh()" />
      <div v-else-if="!trees && status !== 'success'" class="skeleton h-72 w-full" />
      <EmptyState v-else-if="!trees?.length" icon="clients" :title="t('team.forest.empty')" :text="t('team.forest.emptyText')" />
      <ol v-else class="forest grid gap-x-2 gap-y-8 rounded-box border border-(--edge) p-4">
        <li v-for="({ person, me, tree }, i) in trees" :key="person.id" :style="{ '--i': i }" class="forest-tree flex flex-col items-center text-center min-w-0">
          <button type="button" class="forest-open w-full" :aria-label="t('wellDone.openTree', { name: person.name })" @click="personTree?.open({ person, tree })"><LazyTreePicture :tree="tree" :same-scale="1" class="w-full h-44" /></button>
          <AvatarDot :name="person.name" size="xl" class="mt-2" />
          <p class="mt-2 font-semibold break-words max-w-full">{{ person.name }}<span v-if="me" class="font-normal muted">{{ ` ${t('team.you')}` }}</span></p>
          <p class="text-sm">{{ t(`today.tree.levels.${tree.level}`) }}</p>
          <p class="text-meta muted">{{ t('team.forest.level', { n: tree.level }) }}</p>
        </li>
      </ol>
    </div>
    <PersonTree ref="personTree" />
    <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
  </dialog>
</template>

<style scoped>
.forest-open { cursor: pointer; border-radius: var(--radius-field); }
.forest-open:focus-visible { outline: 2px solid var(--color-base-content); outline-offset: 2px; }
.forest { grid-template-columns: repeat(auto-fill, minmax(min(9rem, 45%), 1fr)); background: color-mix(in oklab, var(--tone-sky) 60%, var(--color-base-100)); }
</style>

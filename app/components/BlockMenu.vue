<script setup lang="ts">
// The block button's menu (block-editor 03): move up or down, turn into another block, duplicate, delete. A menu of
// buttons: ↑/↓, Home/End move between them, Esc closes and gives the focus back to the block button.
defineProps<{ id: string, canUp: boolean, canDown: boolean, items: { id: string, label: string }[], askAgent?: boolean }>()
const emit = defineEmits<{ up: [], down: [], duplicate: [], remove: [], turn: [item: { id: string, label: string, run: () => void }], close: [], ask: [] }>()
const { t } = useI18n()
const menu = ref<HTMLElement>()
const entries = () => [...(menu.value?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not([disabled])') ?? [])]
onMounted(() => entries()[0]?.focus())
function onKey(ev: KeyboardEvent) {
  const list = entries()
  const i = list.indexOf(document.activeElement as HTMLButtonElement)
  const go = (n: number) => { ev.preventDefault(); list[(n + list.length) % list.length]?.focus() }
  if (ev.key === 'ArrowDown') go(i + 1)
  else if (ev.key === 'ArrowUp') go(i - 1)
  else if (ev.key === 'Home') go(0)
  else if (ev.key === 'End') go(list.length - 1)
  else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); emit('close') }
  else if (ev.key === 'Tab') emit('close')
}
const turn = (item: { id: string, label: string }) => emit('turn', item as { id: string, label: string, run: () => void })
</script>

<template>
  <div :id="id" ref="menu" role="menu" :aria-label="t('editor.blockMenu')" class="absolute right-0 z-20 mt-1 w-56 rounded-box border border-base-300 bg-base-100 shadow-lg p-1 text-sm flex flex-col" @keydown="onKey">
    <button type="button" role="menuitem" class="be-mi" :disabled="!canUp" @click="emit('up')">{{ t('editor.up') }} <kbd class="muted text-xs ml-auto">Alt⇧↑</kbd></button>
    <button type="button" role="menuitem" class="be-mi" :disabled="!canDown" @click="emit('down')">{{ t('editor.down') }} <kbd class="muted text-xs ml-auto">Alt⇧↓</kbd></button>
    <div role="separator" class="my-1 border-t border-base-300" />
    <span class="px-2 pt-1 text-xs muted" aria-hidden="true">{{ t('editor.turnInto') }}</span>
    <button v-for="item in items" :key="item.id" type="button" role="menuitem" class="be-mi" :aria-label="t('editor.turnIntoItem', { what: item.label })" @click="turn(item)">{{ item.label }}</button>
    <div role="separator" class="my-1 border-t border-base-300" />
    <button v-if="askAgent" type="button" role="menuitem" class="be-mi" @click="emit('ask')">{{ t('editor.askAgentBlock') }}</button>
    <button type="button" role="menuitem" class="be-mi" @click="emit('duplicate')">{{ t('editor.duplicate') }}</button>
    <button type="button" role="menuitem" class="be-mi text-error" @click="emit('remove')">{{ t('editor.remove') }}</button>
  </div>
</template>

<style>
.be-mi { display: flex; align-items: center; gap: .5rem; min-height: 2rem; padding: .25rem .5rem; border-radius: var(--radius-field); text-align: left }
.be-mi:hover:not([disabled]), .be-mi:focus-visible { background: var(--color-base-200) }
.be-mi[disabled] { opacity: .5; cursor: not-allowed }
</style>

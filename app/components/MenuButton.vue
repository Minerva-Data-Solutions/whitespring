<script setup lang="ts">
import type { IconName } from '~/utils/icons'
// A button that opens a small menu (visual-redesign OR-11: «Mou a», the «···» of a step, «Més»). `role="menu"`: opening
// it focuses the checked item (or the first); the arrows, Home and End move; Esc, Tab away or a pick close it and give the
// focus back to the button before the pick runs (a dialog it opens returns the focus there).
export interface MenuItem { key: string, label: string, checked?: boolean, separated?: boolean, danger?: boolean }
const props = defineProps<{ id: string, label: string, items: MenuItem[], icon?: IconName, text?: string, buttonClass?: string, radio?: boolean, /** The button is named by what it shows (the slot), not by `label`. */ fromContent?: boolean }>()
const emit = defineEmits<{ pick: [key: string] }>()

const open = ref(false)
const alignEnd = ref(false)
const up = ref(false)
const button = ref<HTMLButtonElement>()
const list = ref<HTMLElement>()
const entries = () => [...(list.value?.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]') ?? [])]
function show(at: 'checked' | 'last' = 'checked') {
  const r = button.value?.getBoundingClientRect()
  alignEnd.value = !!r && r.left + 240 > window.innerWidth - 16
  up.value = !!r && r.bottom + 280 > window.innerHeight && r.top > 300
  open.value = true
  void nextTick(() => (at === 'last' ? entries().at(-1) : entries().find(e => e.getAttribute('aria-checked') === 'true') ?? entries()[0])?.focus())
}
function close(focus = true) {
  open.value = false
  if (focus) button.value?.focus({ preventScroll: true })
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && open.value) { e.preventDefault(); e.stopPropagation(); close(); return }
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
  e.preventDefault()
  if (!open.value) return show(e.key === 'ArrowUp' || e.key === 'End' ? 'last' : 'checked')
  const all = entries()
  const i = all.indexOf(document.activeElement as HTMLButtonElement)
  const next = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : (i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length
  all[next]?.focus()
}
function onLeave(e: FocusEvent) {
  if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) open.value = false
}
function pick(key: string) {
  close()
  emit('pick', key)
}
defineExpose({ focus: () => button.value?.focus({ preventScroll: true }) })
</script>

<template>
  <div class="relative shrink-0" @keydown="onKey" @focusout="onLeave">
    <button
      :id="`${props.id}-button`" ref="button" type="button" :class="buttonClass ?? 'btn btn-ghost btn-sm btn-square'" aria-haspopup="menu" :aria-expanded="open"
      :aria-controls="open ? `${props.id}-menu` : undefined" :aria-label="fromContent ? undefined : label" :title="text || fromContent ? undefined : label" @click="open ? close() : show()"
    >
      <AppIcon v-if="icon" :name="icon" :size="16" /><slot>{{ text }}</slot>
    </button>
    <ul
      v-if="open" :id="`${props.id}-menu`" ref="list" role="menu" :aria-label="label"
      class="popover menu menu-sm absolute z-30 w-60 max-w-[calc(100vw-2rem)] bg-base-100 p-1" :class="[alignEnd ? 'right-0' : 'left-0', up ? 'bottom-full mb-1.5' : 'mt-1.5']"
    >
      <template v-for="it in items" :key="it.key">
        <li v-if="it.separated" role="separator" class="my-1 border-t border-(--line)" />
        <li role="none">
          <button
            type="button" :role="radio ? 'menuitemradio' : 'menuitem'" :aria-checked="radio ? !!it.checked : undefined" tabindex="-1"
            class="text-sm flex items-center gap-2" :class="{ 'text-error': it.danger, 'font-semibold': it.checked }" @click="pick(it.key)"
          >
            <span class="w-4 shrink-0" aria-hidden="true"><AppIcon v-if="it.checked" name="check" :size="14" /></span>{{ it.label }}
          </button>
        </li>
      </template>
    </ul>
  </div>
</template>

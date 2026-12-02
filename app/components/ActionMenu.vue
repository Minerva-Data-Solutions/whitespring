<script setup lang="ts">
// «Més accions»: a page's less frequent actions behind one button (a disclosure, like the «Mou…» menus). Opening it puts
// the focus on the first item; the arrows, Home and End move between items; Esc, or the focus leaving, closes it and the
// focus goes back to the button. Choosing an item closes the menu and puts the focus on the button before the action
// runs, so a dialog the action opens gives the focus back there.
export interface MenuAction { key: string, label: string, danger?: boolean }
const props = defineProps<{ id: string, items: MenuAction[], label?: string }>()
const emit = defineEmits<{ pick: [key: string] }>()
const { t } = useI18n()

const open = ref(false)
const alignEnd = ref(false)
const button = ref<HTMLButtonElement>()
const list = ref<HTMLElement>()
const entries = () => [...(list.value?.querySelectorAll<HTMLButtonElement>('button') ?? [])]

function show() {
  // The menu opens towards the side with room for it (a phone's narrow row must never scroll sideways).
  const r = button.value?.getBoundingClientRect()
  alignEnd.value = !!r && r.left + 240 > window.innerWidth - 16
  open.value = true
  void nextTick(() => entries()[0]?.focus())
}
function close(focus = true) {
  open.value = false
  if (focus) button.value?.focus()
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && open.value) {
    e.preventDefault()
    close()
    return
  }
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
  e.preventDefault()
  if (!open.value) return show()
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
</script>

<template>
  <div class="relative" @keydown="onKey" @focusout="onLeave">
    <button :id="`${props.id}-button`" ref="button" type="button" class="btn btn-sm" aria-haspopup="true" :aria-expanded="open" :aria-controls="`${props.id}-menu`" @click="open ? close() : show()">
      {{ label ?? t('common.moreActions') }}<AppIcon name="right" :size="14" class="rotate-90" />
    </button>
    <ul v-if="open" :id="`${props.id}-menu`" ref="list" class="popover menu menu-sm absolute z-30 mt-1.5 w-60 max-w-[calc(100vw-2rem)] bg-base-100 p-1" :class="alignEnd ? 'right-0' : 'left-0'" :aria-label="label ?? t('common.moreActions')">
      <li v-for="it in items" :key="it.key">
        <button type="button" class="text-sm" :class="{ 'text-error': it.danger }" @click="pick(it.key)">{{ it.label }}</button>
      </li>
    </ul>
  </div>
</template>

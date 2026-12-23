<script setup lang="ts">
// One row of the quick list (quick-list-goals 02–03): done checkbox, title with «carried N days», links, and the
// actions menu (move to another day, edit, delete). Alt+↑/↓ anywhere in the row asks the list to reorder it; the list does the work.
// A repetition (quick-list-goals 07) shows its rule; editing it can apply to the following ones, and it can be stopped
// or deleted alone or with its whole series.
import type { QuickDraft } from './QuickItemFields.vue'
import type { RepeatRule } from '~/utils/repeat'
export interface Item {
  id: string, title: string, note: string | null, noteHtml: string | null, day: string | null, plannedOn: string | null, status: 'open' | 'done' | 'missed',
  doneOn: string | null, carriedDays: number, client: { id: string, name: string } | null, project: { id: string, name: string } | null,
  goal: { id: string, title: string, scope: 'company' | 'personal' } | null, taskId: string | null,
  series: { id: string, rule: RepeatRule, version: number } | null, occurrenceOn: string | null, version: number,
}
const props = defineProps<{ item: Item, today: string, decide?: boolean }>()
const emit = defineEmits<{ toggle: [Item], move: [Item, string | null], reorder: [Item, -1 | 1], save: [Item, QuickDraft, boolean, (ok: boolean) => void], remove: [Item, boolean], stop: [Item], convert: [Item, { projectId: string, assigneeId: string | null, dueDate: string | null }], dragstart: [Item], dragend: [] }>()
const { t, locale } = useI18n()
const menu = ref(false)
const picking = ref(false)
const picked = ref('')
const editing = ref(false)
const showNote = ref(false)
const draft = reactive<QuickDraft>({ title: '', day: '', note: '', clientId: '', projectId: '', goalId: '', repeat: null })
const applySeries = ref(false)
const converting = ref(false)
const open = computed(() => props.item.status === 'open')
const choices = computed(() => [
  { key: 'today', day: props.today }, { key: 'tomorrow', day: addDays(props.today, 1) },
  { key: 'nextMonday', day: mondayOf(addDays(props.today, 7)) }, { key: 'noDay', day: null },
].filter(c => c.day !== props.item.day || props.item.carriedDays > 0))
function pick(day: string | null) { menu.value = false; picking.value = false; emit('move', props.item, day) }
function startEdit() {
  Object.assign(draft, { title: props.item.title, day: props.item.day ?? '', note: props.item.note ?? '', clientId: props.item.client?.id ?? '', projectId: props.item.project?.id ?? '', goalId: props.item.goal?.id ?? '', repeat: props.item.series ? { ...props.item.series.rule } : null })
  applySeries.value = false
  editing.value = true
  // The form takes the focus on its first field; cancelling gives it back to «Actions».
  void nextTick(() => document.getElementById(`qedit-${props.item.id}`)?.querySelector<HTMLElement>('input, textarea, select')?.focus())
}
// The form closes only once the server took it; on an error it stays, with what was typed and the focus.
const saving = ref(false)
function submitEdit() {
  if (saving.value) return
  saving.value = true
  emit('save', props.item, { ...draft }, applySeries.value, (ok) => {
    saving.value = false
    if (ok) editing.value = false
  })
}
function cancelEdit() {
  editing.value = false
  void nextTick(() => document.getElementById(`qmove-${props.item.id}`)?.focus())
}
function onKey(e: KeyboardEvent) {
  if (!e.altKey || !open.value || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
  if ((e.target as HTMLElement).closest('input:not([type=checkbox]), textarea, select')) return
  e.preventDefault()
  emit('reorder', props.item, e.key === 'ArrowUp' ? -1 : 1)
}
/** Close a small menu once focus leaves it (click elsewhere, Tab away). */
function leave(e: FocusEvent, close: () => void) {
  const box = e.currentTarget as HTMLElement
  if (!box.contains(e.relatedTarget as Node | null)) close()
}
function closeMenu() { menu.value = false; picking.value = false }
// The menu is placed against the screen, not the row: on Today the list scrolls inside its card, which would clip a
// menu hanging from the last rows. It opens upwards when there is no room below and follows the button on scroll.
const menuBox = ref<HTMLElement>()
const menuPos = ref<Record<string, string>>({})
function placeMenu() {
  const btn = document.getElementById(`qmove-${props.item.id}`)
  const b = btn?.getBoundingClientRect()
  if (!btn || !b) return
  // Its button scrolled out of the list's own scroll area: the menu goes rather than float over something else.
  const port = btn.closest('.quick-scroll')
  const p = port && port.scrollHeight > port.clientHeight ? port.getBoundingClientRect() : null
  if (p && (b.bottom <= p.top || b.top >= p.bottom)) {
    // The focus was on its button or in the menu: it goes to the list's scroll area, which is in sight (its button is
    // not), without undoing the scroll; Tab carries on from there.
    const active = document.activeElement
    const had = active === btn || !!menuBox.value?.contains(active)
    closeMenu()
    if (had) (port as HTMLElement).focus({ preventScroll: true })
    return
  }
  const room = overlayRoom(btn, 16)
  const h = menuBox.value?.scrollHeight ?? 0
  const below = room.bottom - b.bottom - 4
  const above = b.top - 4 - room.top
  const up = h > below && above > below
  const space = Math.max(0, up ? above : below)
  const top = up ? b.top - 4 - Math.min(h, space) : b.bottom + 4
  const { left, width } = overlayAlign(b, room, 208)
  menuPos.value = { position: 'fixed', top: `${top}px`, left: `${b.left + left}px`, width: `${width}px`, maxHeight: `${space}px`, overflowY: 'auto' }
}
watch([menu, picking], async () => { if (menu.value) { placeMenu(); await nextTick(); placeMenu() } })
watch(menu, (on) => {
  if (!import.meta.client) return
  const act = on ? 'addEventListener' : 'removeEventListener'
  window[act]('scroll', placeMenu, true)
  window[act]('resize', placeMenu)
  window.visualViewport?.[act]('resize', placeMenu)
  window.visualViewport?.[act]('scroll', placeMenu)
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', placeMenu, true)
  window.removeEventListener('resize', placeMenu)
  window.visualViewport?.removeEventListener('resize', placeMenu)
  window.visualViewport?.removeEventListener('scroll', placeMenu)
})
function menuKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && menu.value) { e.stopPropagation(); closeMenu(); document.getElementById(`qmove-${props.item.id}`)?.focus() }
}
const ruleLabel = computed(() => (props.item.series ? repeatLabel(props.item.series.rule, t, locale.value) : ''))
const dayLabel = (d: string) => formatLongDay(d, locale.value).toLocaleLowerCase(locale.value)
</script>

<template>
  <li class="flex flex-col gap-2 py-2" :draggable="open && !editing" @keydown="onKey" @dragstart="emit('dragstart', item)" @dragend="emit('dragend')">
    <div class="quick-row flex items-start gap-3" :class="{ 'quick-row-decide': decide }">
      <!-- A 36 px target around the small box; the links stay outside it. -->
      <label class="p-2 -m-2 shrink-0 cursor-pointer inline-flex"><input
        :id="`qi-${item.id}`" type="checkbox" class="checkbox checkbox-sm mt-0.5" :checked="!open"
        :aria-label="`${open ? t('quickList.markDone') : t('quickList.undo')}: ${item.title}`" aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown" @change="emit('toggle', item)"
      ></label>
      <div class="min-w-0 flex-1">
        <p class="break-words" :class="{ 'line-through muted': !open }">{{ item.title }}</p>
        <p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-meta">
          <span v-if="item.carriedDays" class="badge badge-sm badge-warning gap-1 whitespace-nowrap"><AppIcon name="time" :size="12" />{{ t('quickList.carried', { n: item.carriedDays }, item.carriedDays) }}</span>
          <span v-if="decide && item.day" class="muted">{{ t('quickList.plannedFor', { day: dayLabel(item.day) }) }}</span>
          <span v-if="item.series" class="muted whitespace-nowrap">↻ {{ ruleLabel }}</span>
          <span v-if="!open" class="muted">{{ item.taskId ? t('quickList.convertedLabel') : t('quickList.done') }}</span>
 <NuxtLink v-if="item.goal" :to="`/goals/${item.goal.id}`" class="link link-hover muted inline-flex items-center min-h-6">◎ {{ item.goal.title }}</NuxtLink>
          <NuxtLink v-if="item.client" :to="`/clients/${item.client.id}`" class="link link-hover muted inline-flex items-center min-h-6">{{ item.client.name }}</NuxtLink>
          <NuxtLink v-if="item.project" :to="`/projects/${item.project.id}`" class="link link-hover muted inline-flex items-center min-h-6">{{ item.project.name }}</NuxtLink>
          <button v-if="item.noteHtml" type="button" class="link link-hover muted inline-flex items-center min-h-6" :aria-expanded="showNote" @click="showNote = !showNote">{{ showNote ? t('quickList.hideNote') : t('quickList.showNote') }}</button>
        </p>
        <div v-if="showNote && item.noteHtml" class="prose prose-sm max-w-none mt-1" v-html="item.noteHtml" />
      </div>
      <!-- Carried over 5 days or more: one «Reschedule» on the row; the date, «no day» and delete open on demand below. -->
      <button v-if="decide" type="button" class="quick-decide-btn btn btn-sm shrink-0" :aria-expanded="picking" :aria-controls="`qdecide-${item.id}`" :aria-label="`${t('quickList.reschedule')}: ${item.title}`" @click="picking = !picking">{{ t('quickList.reschedule') }}</button>
      <!-- One «Actions» menu per row (ui-review v0.24.0): the title keeps the width; move, edit and delete live inside. -->
      <div v-if="!decide" class="relative shrink-0" @keydown="menuKey" @focusout="leave($event, closeMenu)">
        <button
          :id="`qmove-${item.id}`" type="button" class="btn btn-ghost btn-sm btn-square" :aria-expanded="menu" :aria-controls="`qmenu-${item.id}`"
          :aria-label="t('common.actionsFor', { name: item.title })" :title="t('common.actions')" @click="menu ? closeMenu() : (menu = true)"
        ><AppIcon name="dots" :size="18" /></button>
        <div v-if="menu" :id="`qmenu-${item.id}`" ref="menuBox" class="popover z-30 bg-base-100 p-1" :style="menuPos">
          <template v-if="open">
            <p class="px-3 pt-1.5 pb-0.5 text-meta muted">{{ t('quickList.moveTo', { title: item.title }) }}</p>
            <ul class="menu p-0 w-full" :aria-label="t('quickList.moveTo', { title: item.title })">
              <li v-for="c in choices" :key="c.key"><button type="button" @click="pick(c.day)">{{ t(`quickList.to.${c.key}`) }}</button></li>
              <li><button type="button" :aria-expanded="picking" @click="picking = !picking">{{ t('quickList.to.pick') }}</button></li>
            </ul>
            <form v-if="picking" class="flex gap-1 p-1" @submit.prevent="picked && pick(picked)">
              <input v-model="picked" type="date" required class="input input-sm flex-1 min-w-0" :aria-label="t('quickList.day')">
              <button class="btn btn-primary btn-sm">{{ t('quickList.moveOk') }}</button>
            </form>
            <div class="border-t border-[var(--line)] my-1" />
          </template>
          <ul class="menu p-0 w-full" :aria-label="t('common.actionsFor', { name: item.title })">
            <li><button type="button" @click="closeMenu(); startEdit()">{{ t('common.edit') }}</button></li>
            <template v-if="item.series">
              <li><button type="button" @click="closeMenu(); emit('remove', item, false)">{{ t('quickList.deleteThis') }}</button></li>
              <li><button type="button" @click="closeMenu(); emit('remove', item, true)">{{ t('quickList.deleteSeries') }}</button></li>
            </template>
            <li v-else><button type="button" @click="closeMenu(); emit('remove', item, false)">{{ t('common.delete') }}</button></li>
          </ul>
        </div>
      </div>
    </div>
    <div v-if="decide && picking" :id="`qdecide-${item.id}`" class="flex flex-wrap items-center gap-2 pl-8">
      <form class="flex gap-1" @submit.prevent="picked && pick(picked)">
        <input v-model="picked" type="date" required class="input input-sm" :aria-label="`${t('quickList.day')}: ${item.title}`">
        <button class="btn btn-sm btn-primary" :aria-label="`${t('quickList.plan')}: ${item.title}`">{{ t('quickList.plan') }}</button>
      </form>
      <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${t('quickList.to.noDay')}: ${item.title}`" @click="pick(null)">{{ t('quickList.to.noDay') }}</button>
      <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${t('common.delete')}: ${item.title}`" @click="emit('remove', item, false)">{{ t('common.delete') }}</button>
    </div>
    <form v-if="editing" :id="`qedit-${item.id}`" class="unfold flex flex-col gap-3 border border-[var(--line)] rounded-box p-3" @submit.prevent="submitEdit">
      <QuickItemFields v-model="draft" with-title :with-repeat="!!item.series && applySeries" />
      <label v-if="item.series" class="flex items-center gap-2 text-sm"><input v-model="applySeries" type="checkbox" class="checkbox checkbox-sm"> {{ t('quickList.applySeries') }}</label>
      <div class="flex flex-wrap gap-2">
        <button class="btn btn-primary btn-sm" :disabled="saving">{{ t('common.save') }}</button>
        <button type="button" class="btn btn-ghost btn-sm" @click="cancelEdit">{{ t('common.cancel') }}</button>
        <button type="button" class="btn btn-ghost btn-sm" :class="{ 'ml-auto': !item.series }" @click="editing = false; converting = true">{{ t('quickList.convert') }}</button>
        <button v-if="item.series" type="button" class="btn btn-ghost btn-sm ml-auto" @click="editing = false; emit('stop', item)">{{ t('quickList.stopRepeat') }}</button>
      </div>
    </form>
    <QuickConvert v-if="converting && open" :title="item.title" :day="item.day" @convert="(x) => { converting = false; emit('convert', item, x) }" @cancel="converting = false" />
  </li>
</template>

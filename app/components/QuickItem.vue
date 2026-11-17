<script setup lang="ts">
// One row of the quick list (quick-list-goals 02–03): done checkbox, title with «carried N days», links, and the
// «Move…», Edit and Delete actions. Alt+↑/↓ anywhere in the row asks the list to reorder it; the list does the work.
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
const emit = defineEmits<{ toggle: [Item], move: [Item, string | null], reorder: [Item, -1 | 1], save: [Item, QuickDraft, boolean], remove: [Item, boolean], stop: [Item], convert: [Item, { projectId: string, assigneeId: string | null, dueDate: string | null }], dragstart: [Item], dragend: [] }>()
const { t, locale } = useI18n()
const menu = ref(false)
const picking = ref(false)
const picked = ref('')
const editing = ref(false)
const showNote = ref(false)
const draft = reactive<QuickDraft>({ title: '', day: '', note: '', clientId: '', projectId: '', goalId: '', repeat: null })
const applySeries = ref(false)
const converting = ref(false)
const deleting = ref(false)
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
function menuKey(e: KeyboardEvent) {
  if (e.key === 'Escape') { menu.value = false; document.getElementById(`qmove-${props.item.id}`)?.focus() }
}
const ruleLabel = computed(() => (props.item.series ? repeatLabel(props.item.series.rule, t, locale.value) : ''))
function removeClick() {
  if (props.item.series) deleting.value = !deleting.value
  else emit('remove', props.item, false)
}
const dayLabel = (d: string) => formatLongDay(d, locale.value).toLocaleLowerCase(locale.value)
</script>

<template>
  <li class="flex flex-col gap-2 py-2" :draggable="open && !editing" @keydown="onKey" @dragstart="emit('dragstart', item)" @dragend="emit('dragend')">
    <div class="flex items-start gap-3">
      <input
        :id="`qi-${item.id}`" type="checkbox" class="checkbox checkbox-sm mt-0.5" :checked="!open"
        :aria-label="`${open ? t('quickList.markDone') : t('quickList.undo')}: ${item.title}`" aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown" @change="emit('toggle', item)"
      >
      <div class="min-w-0 flex-1">
        <p class="break-words" :class="{ 'line-through muted': !open }">{{ item.title }}</p>
        <p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-meta">
          <span v-if="item.carriedDays" class="badge badge-sm badge-warning gap-1 whitespace-nowrap"><AppIcon name="time" :size="12" />{{ t('quickList.carried', { n: item.carriedDays }, item.carriedDays) }}</span>
          <span v-if="item.series" class="muted whitespace-nowrap">↻ {{ ruleLabel }}</span>
          <span v-if="!open" class="muted">{{ item.taskId ? t('quickList.convertedLabel') : t('quickList.done') }}</span>
 <NuxtLink v-if="item.goal" :to="`/goals/${item.goal.id}`" class="link link-hover muted inline-flex items-center min-h-6">◎ {{ item.goal.title }}</NuxtLink>
          <NuxtLink v-if="item.client" :to="`/clients/${item.client.id}`" class="link link-hover muted inline-flex items-center min-h-6">{{ item.client.name }}</NuxtLink>
          <NuxtLink v-if="item.project" :to="`/projects/${item.project.id}`" class="link link-hover muted inline-flex items-center min-h-6">{{ item.project.name }}</NuxtLink>
          <button v-if="item.noteHtml" type="button" class="link link-hover muted inline-flex items-center min-h-6" :aria-expanded="showNote" @click="showNote = !showNote">{{ showNote ? t('quickList.hideNote') : t('quickList.showNote') }}</button>
        </p>
        <div v-if="showNote && item.noteHtml" class="prose prose-sm max-w-none mt-1" v-html="item.noteHtml" />
      </div>
      <div v-if="!decide" class="flex items-center gap-1 shrink-0">
        <div v-if="open" class="relative" @keydown="menuKey" @focusout="leave($event, () => (menu = false))">
          <button
            :id="`qmove-${item.id}`" type="button" class="btn btn-ghost btn-xs" aria-haspopup="true" :aria-expanded="menu" :aria-controls="`qmenu-${item.id}`"
            :aria-label="`${t('quickList.move')} ${item.title}`" @click="menu = !menu; picking = false"
          >{{ t('quickList.move') }}</button>
          <div v-if="menu" :id="`qmenu-${item.id}`" class="absolute right-0 z-10 mt-1 w-56 bg-base-100 border border-base-300 rounded-box shadow p-1">
            <ul class="menu menu-sm p-0" :aria-label="t('quickList.moveTo', { title: item.title })">
              <li v-for="c in choices" :key="c.key"><button type="button" @click="pick(c.day)">{{ t(`quickList.to.${c.key}`) }}</button></li>
              <li><button type="button" :aria-expanded="picking" @click="picking = !picking">{{ t('quickList.to.pick') }}</button></li>
            </ul>
            <form v-if="picking" class="flex gap-1 p-1" @submit.prevent="picked && pick(picked)">
              <input v-model="picked" type="date" required class="input input-xs flex-1" :aria-label="t('quickList.day')">
              <button class="btn btn-primary btn-xs">{{ t('quickList.moveOk') }}</button>
            </form>
          </div>
        </div>
        <button type="button" class="btn btn-ghost btn-xs" :aria-expanded="editing" :aria-label="`${t('common.edit')}: ${item.title}`" @click="editing ? (editing = false) : startEdit()">{{ t('common.edit') }}</button>
        <div class="relative" @keydown.esc="deleting = false" @focusout="leave($event, () => (deleting = false))">
          <button type="button" class="btn btn-ghost btn-xs" :aria-label="`${t('common.delete')}: ${item.title}`" :aria-expanded="item.series ? deleting : undefined" @click="removeClick"><AppIcon name="trash" :size="14" /></button>
          <ul v-if="deleting" class="absolute right-0 z-10 mt-1 w-56 menu menu-sm bg-base-100 border border-base-300 rounded-box shadow" :aria-label="t('quickList.deleteWhich')">
            <li><button type="button" @click="deleting = false; emit('remove', item, false)">{{ t('quickList.deleteThis') }}</button></li>
            <li><button type="button" @click="deleting = false; emit('remove', item, true)">{{ t('quickList.deleteSeries') }}</button></li>
          </ul>
        </div>
      </div>
    </div>
    <div v-if="decide" class="flex flex-wrap items-center gap-2 pl-7">
      <form class="flex gap-1" @submit.prevent="picked && pick(picked)">
        <input v-model="picked" type="date" required class="input input-sm" :aria-label="`${t('quickList.day')}: ${item.title}`">
        <button class="btn btn-sm" :aria-label="`${t('quickList.plan')}: ${item.title}`">{{ t('quickList.plan') }}</button>
      </form>
      <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${t('quickList.to.noDay')}: ${item.title}`" @click="pick(null)">{{ t('quickList.to.noDay') }}</button>
      <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${t('common.delete')}: ${item.title}`" @click="emit('remove', item, false)">{{ t('common.delete') }}</button>
      <span class="text-meta muted">{{ t('quickList.plannedFor', { day: dayLabel(item.day!) }) }}</span>
    </div>
    <form v-if="editing" class="flex flex-col gap-3 border border-[var(--line)] rounded-box p-3" @submit.prevent="emit('save', item, { ...draft }, applySeries); editing = false">
      <QuickItemFields v-model="draft" with-title :with-repeat="!!item.series && applySeries" />
      <label v-if="item.series" class="flex items-center gap-2 text-sm"><input v-model="applySeries" type="checkbox" class="checkbox checkbox-sm"> {{ t('quickList.applySeries') }}</label>
      <div class="flex flex-wrap gap-2">
        <button class="btn btn-primary btn-sm">{{ t('common.save') }}</button>
        <button type="button" class="btn btn-ghost btn-sm" @click="editing = false">{{ t('common.cancel') }}</button>
        <button type="button" class="btn btn-ghost btn-sm" :class="{ 'ml-auto': !item.series }" @click="editing = false; converting = true">{{ t('quickList.convert') }}</button>
        <button v-if="item.series" type="button" class="btn btn-ghost btn-sm ml-auto" @click="editing = false; emit('stop', item)">{{ t('quickList.stopRepeat') }}</button>
      </div>
    </form>
    <QuickConvert v-if="converting && open" :title="item.title" :day="item.day" @convert="(x) => { converting = false; emit('convert', item, x) }" @cancel="converting = false" />
  </li>
</template>

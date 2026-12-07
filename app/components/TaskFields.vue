<script setup lang="ts">
// A task's assignee (default) or due date (`due`) as a quiet in-row field. `patch` asks the page to make the change
// and resolves when the server has answered: meanwhile the field shows what was asked, marked as busy; afterwards it
// shows what the server gave — the new value, or the old one if refused. A due date in the past on open work (`closed`
// false) carries the warning once: the date's own icon, in the late colour and bold, with the word «Vençuda» in its
// accessible name and its tooltip (never only a colour, never said twice in the row).
// The due date reads the way the other lists say it («Ahir», «dv., 4 de des.») and becomes a date field only while it
// is edited: a click (with the browser's calendar), Enter, Space or F2 on it opens the field; picking a day saves it, a
// typed date is saved with Enter or on leaving the field, and Esc puts the old one back. The read and edit states have
// the same height, so the row never jumps. On a phone the pencil is left out (the row's line is short): the date is
// still a button, named and titled as one. The assignee stays a select (one click opens the list); with a mouse it reads
// as a name until pointed at or focused, like the date.
type Fields = { assigneeId: string | null } | { dueDate: string | null }
const props = defineProps<{ task: { title: string, assigneeId: string | null, dueDate: string | null }, due?: boolean, closed?: boolean, users?: { id: string, name: string, kind?: string }[], who?: (u: { name: string, kind?: string }) => string, patch: (fields: Fields) => unknown }>()
const { t, locale } = useI18n()
const busy = ref(false)
let inFlight = ''
const tz = useTz()
const late = computed(() => props.due && !props.closed && !!props.task.dueDate && daysUntil(props.task.dueDate, todayInTz(tz.value)) < 0)
const current = () => (props.due ? props.task.dueDate : props.task.assigneeId) ?? ''
async function onChange(ev: Event) {
  const el = ev.target as HTMLInputElement | HTMLSelectElement
  // One change at a time: a second one while the first is on its way is put back at once, where the person can see it.
  if (busy.value) { el.value = inFlight; return }
  const asked = el.value || null
  inFlight = el.value
  busy.value = true
  try { await props.patch(props.due ? { dueDate: asked } : { assigneeId: asked }) }
  finally {
    busy.value = false
    await nextTick()
    el.value = current()
  }
}

// ---- the due date: read, then edit
const editing = ref(false)
const shown = ref<string | null>(null) // what was asked while it travels (the read state shows it, marked busy)
const field = ref<HTMLInputElement>()
const button = ref<HTMLButtonElement>()
/** Typed with the keyboard (digits, arrows): saved with Enter or on leaving, not at every complete date. */
let typed = false
let done = false
/** `picker`: opened with the pointer, so the browser's calendar opens too; from the keyboard the field is typed into
 *  (Alt+↓ opens the calendar) and one Esc cancels. */
async function edit(picker: boolean) {
  if (busy.value) return
  editing.value = true
  typed = false
  done = false
  await nextTick()
  const el = field.value
  if (!el) return
  el.focus()
  if (!picker) return
  try { el.showPicker?.() }
  catch { /* not allowed here (no user gesture, an old browser): the field is there to type into */ }
}
async function finish(save: boolean) {
  if (done || !editing.value) return
  done = true
  const el = field.value
  const value = el?.value || null
  const refocus = !!el && document.activeElement === el
  editing.value = false
  if (refocus) void nextTick(() => button.value?.focus())
  if (!save || value === (props.task.dueDate ?? null)) return
  shown.value = value
  busy.value = true
  try { await props.patch({ dueDate: value }) }
  finally { busy.value = false; shown.value = null }
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); void finish(false) }
  else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); void finish(true) }
  else if (e.key !== 'Tab' && !e.metaKey && !e.ctrlKey) typed = true
}
/** A day picked in the calendar (or the field cleared with the mouse) is saved at once; typing waits for Enter. */
function onPicked() { if (!typed) void finish(true) }
const readDate = computed(() => (busy.value ? shown.value : props.task.dueDate))
/** Holds what the button shows (WCAG 2.5.3, label in name), then the long date and «Vençuda». */
const editLabel = computed(() => {
  const d = readDate.value
  if (!d) return `${t('common.dueDate')}: ${props.task.title}: ${t('projectView.noDueDate')}`
  const said = `${dueWords(d, todayInTz(tz.value), locale.value, t)} (${formatLongDay(d, locale.value)}${late.value ? `, ${t('due.overdue')}` : ''})`
  return `${t('common.dueDate')}: ${props.task.title}: ${said}`
})
</script>

<template>
  <span v-if="due" class="inline-flex items-center gap-1 min-w-0" :class="late ? 'text-[var(--late)] font-bold' : ''">
    <input
      v-if="editing" ref="field" type="date" class="input input-sm min-w-0 flex-1" :value="task.dueDate ?? ''"
      :aria-label="`${t('common.dueDate')}: ${task.title}`" @keydown="onKey" @change="onPicked" @blur="finish(true)"
    >
    <button
      v-else ref="button" type="button" class="group btn btn-sm btn-ghost min-w-0 justify-start gap-1.5 px-1.5 sm:px-2 font-normal!" :class="{ 'opacity-70 pointer-events-none': busy }"
      :aria-busy="busy" :aria-label="editLabel" :title="late ? `${t('due.overdue')} · ${t('projectView.editDue')}` : t('projectView.editDue')" @click="edit($event.detail > 0)" @keydown.f2.prevent="edit(false)"
    >
      <DueDate v-if="readDate" :date="readDate" :closed="closed" class="min-w-0" />
      <span v-else class="muted">{{ t('projectView.noDueDate') }}</span>
      <AppIcon name="edit" :size="14" class="shrink-0 opacity-0 group-hover:opacity-60 group-focus-visible:opacity-60 pointer-coarse:opacity-60 max-sm:hidden" />
    </button>
  </span>
  <select v-else class="select select-sm field-quiet pointer-fine:[&:not(:hover):not(:focus-visible)]:bg-none" :class="{ 'opacity-70 pointer-events-none': busy }" :value="task.assigneeId ?? ''" :aria-busy="busy" :aria-label="`${t('tasks.assignee')}: ${task.title}`" @change="onChange">
    <option value="">{{ t('tasks.unassigned') }}</option><option v-for="u in users" :key="u.id" :value="u.id">{{ who ? who(u) : u.name }}</option>
  </select>
</template>

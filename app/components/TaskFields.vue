<script setup lang="ts">
// A task's assignee (default) or due date (`due`) as a quiet in-row field. `patch` asks the page to make the change
// and resolves when the server has answered: meanwhile the field shows what was asked, marked as busy; afterwards it
// shows what the server gave — the new value, or the old one if refused. A due date in the past on open work (`closed`
// false) carries the same warning as on the board: an icon and the word, never only a colour.
type Fields = { assigneeId: string | null } | { dueDate: string | null }
const props = defineProps<{ task: { title: string, assigneeId: string | null, dueDate: string | null }, due?: boolean, closed?: boolean, users?: { id: string, name: string, kind?: string }[], who?: (u: { name: string, kind?: string }) => string, patch: (fields: Fields) => unknown }>()
const { t } = useI18n()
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
</script>

<template>
  <span v-if="due" class="inline-flex items-center gap-1 min-w-0" :class="late ? 'text-[var(--late)] font-bold' : ''">
    <input type="date" class="input input-sm field-quiet min-w-0 flex-1" :class="{ 'opacity-70 pointer-events-none': busy, 'text-[var(--late)]': late }" :value="task.dueDate ?? ''" :aria-busy="busy" :aria-label="`${t('common.dueDate')}: ${task.title}${late ? ` (${t('due.overdue')})` : ''}`" @change="onChange">
    <span v-if="late" class="inline-flex items-center gap-1 text-[0.8125rem] whitespace-nowrap shrink-0" aria-hidden="true"><AppIcon name="warn" :size="14" />{{ t('due.overdue') }}</span>
  </span>
  <select v-else class="select select-sm field-quiet" :class="{ 'opacity-70 pointer-events-none': busy }" :value="task.assigneeId ?? ''" :aria-busy="busy" :aria-label="`${t('tasks.assignee')}: ${task.title}`" @change="onChange">
    <option value="">{{ t('tasks.unassigned') }}</option><option v-for="u in users" :key="u.id" :value="u.id">{{ who ? who(u) : u.name }}</option>
  </select>
</template>

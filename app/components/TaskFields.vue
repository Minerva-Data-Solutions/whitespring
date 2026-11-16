<script setup lang="ts">
// A task's assignee (default) or due date (`due`) as a quiet in-row field. `patch` asks the page to make the change
// and resolves when the server has answered: meanwhile the field shows what was asked, marked as busy; afterwards it
// shows what the server gave — the new value, or the old one if refused.
type Fields = { assigneeId: string | null } | { dueDate: string | null }
const props = defineProps<{ task: { title: string, assigneeId: string | null, dueDate: string | null }, due?: boolean, users?: { id: string, name: string, kind?: string }[], who?: (u: { name: string, kind?: string }) => string, patch: (fields: Fields) => unknown }>()
const { t } = useI18n()
const busy = ref(false)
let inFlight = ''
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
  <input v-if="due" type="date" class="input input-sm field-quiet" :class="{ 'opacity-70 pointer-events-none': busy }" :value="task.dueDate ?? ''" :aria-busy="busy" :aria-label="`${t('common.dueDate')}: ${task.title}`" @change="onChange">
  <select v-else class="select select-sm field-quiet" :class="{ 'opacity-70 pointer-events-none': busy }" :value="task.assigneeId ?? ''" :aria-busy="busy" :aria-label="`${t('tasks.assignee')}: ${task.title}`" @change="onChange">
    <option value="">{{ t('tasks.unassigned') }}</option><option v-for="u in users" :key="u.id" :value="u.id">{{ who ? who(u) : u.name }}</option>
  </select>
</template>

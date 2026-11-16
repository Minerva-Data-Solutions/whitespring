<script setup lang="ts">
// Task status as a pill you can change in place: a native select (keyboard and screen reader friendly) tinted by status.
// `change` asks the page to make the change and resolves when the server has answered. Meanwhile the pill shows what
// was asked, marked as busy; afterwards it shows the status the server gave — the new one, or the old one if refused.
const props = defineProps<{ status: string, label: string, change: (status: string) => unknown }>()
const { t } = useI18n()
const asked = ref<string | null>(null)
async function onChange(ev: Event) {
  const el = ev.target as HTMLSelectElement
  if (asked.value !== null) { el.value = asked.value; return } // one change at a time
  asked.value = el.value
  try { await props.change(el.value) }
  finally {
    asked.value = null
    await nextTick()
    el.value = props.status
  }
}
</script>

<template>
  <select class="select select-xs status-pill w-auto" :class="[`status-${asked ?? status}`, { 'opacity-70 pointer-events-none': asked !== null }]" :value="status" :aria-busy="asked !== null" :aria-label="`${t('common.status')}: ${label}`" @change="onChange">
    <option v-for="s in TASK_STATUSES" :key="s" :value="s">{{ t(`tasks.status.${s}`) }}</option>
  </select>
</template>

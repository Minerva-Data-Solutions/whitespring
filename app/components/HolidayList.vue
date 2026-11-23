<script setup lang="ts">
// The company's holidays (capacity 02, admin): nobody is available those days. Added one by one or pasted as CSV
// (`date,name` per line).
interface Holiday { id: string, date: string, name: string }
const { t } = useI18n()
const { day } = useFormat()
const toasts = useToasts()
const tz = useTz()
const year = todayInTz(tz.value).slice(0, 4)
const { data: list, refresh, error } = await useFetch<Holiday[]>('/api/v1/holidays', { query: { from: `${year}-01-01` }, default: () => [] })
const form = reactive({ date: '', name: '' })
const csv = ref('')
const importOpen = ref(false)

async function add() {
  try {
    await $fetch('/api/v1/holidays' as string, { method: 'POST', body: { ...form } })
    Object.assign(form, { date: '', name: '' })
  }
  catch (e) { toasts.error(e) }
  await refresh()
}
async function remove(h: Holiday) {
  try { await $fetch(`/api/v1/holidays/${h.id}` as string, { method: 'DELETE' }) }
  catch (e) { toasts.error(e) }
  await refresh()
}
async function importCsv() {
  try {
    const r = await $fetch<{ imported: number }>('/api/v1/holidays/import' as string, { method: 'POST', body: { csv: csv.value } })
    toasts.success(t('capacity.holiday.imported', { n: r.imported }, r.imported))
    csv.value = ''
    importOpen.value = false
  }
  catch (e) { toasts.error(e) }
  await refresh()
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <LoadError v-if="error" compact @retry="refresh()" />
    <template v-else>
      <p v-if="!list.length" class="text-sm muted">{{ t('capacity.holiday.none') }}</p>
      <ul v-else class="rows">
        <li v-for="h in list" :key="h.id" class="flex items-center gap-3 py-1 text-sm">
          <span class="font-semibold w-28">{{ day(h.date) }}</span><span class="flex-1">{{ h.name }}</span>
          <button type="button" class="btn btn-ghost btn-sm" @click="remove(h)">{{ t('common.delete') }}<span class="sr-only">: {{ h.name }}</span></button>
        </li>
      </ul>
      <form class="flex flex-wrap gap-2 items-end" @submit.prevent="add">
        <label class="form-control"><span class="label">{{ t('common.date') }}</span><input v-model="form.date" required type="date" class="input input-sm"></label>
        <label class="form-control flex-1 min-w-40"><span class="label">{{ t('capacity.holiday.name') }}</span><input v-model="form.name" required maxlength="200" class="input input-sm w-full"></label>
        <button class="btn btn-sm btn-primary">{{ t('capacity.holiday.add') }}</button>
      </form>
      <details :open="importOpen" @toggle="importOpen = ($event.target as HTMLDetailsElement).open">
        <summary class="cursor-pointer text-sm font-medium">{{ t('capacity.holiday.import') }}</summary>
        <form class="flex flex-col gap-2 mt-2" @submit.prevent="importCsv">
          <label class="form-control"><span class="label">{{ t('capacity.holiday.csv') }}</span><textarea v-model="csv" required rows="4" class="textarea textarea-sm w-full font-mono" placeholder="2026-12-25,Nadal" /></label>
          <div><button class="btn btn-sm">{{ t('capacity.holiday.importButton') }}</button></div>
        </form>
      </details>
    </template>
  </div>
</template>

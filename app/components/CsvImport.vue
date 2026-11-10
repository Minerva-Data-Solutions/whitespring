<script setup lang="ts">
// CSV import of clients, projects and tasks: pick a file → preview (nothing written) → import (all rows or none).
// Re-importing the same file creates nothing: rows whose key was already imported are skipped.
interface Report { preview: boolean, rows: number, created: Counts, skipped: Counts, errors: { row: number, column: string | null, code: string }[] }
interface Counts { clients: number, projects: number, tasks: number }

const { t } = useI18n()
const toasts = useToasts()
const csv = ref('')
const fileName = ref('')
const report = ref<Report | null>(null)
const busy = ref(false)
const done = ref(false)

async function pick(ev: Event) {
  const f = (ev.target as HTMLInputElement).files?.[0]
  report.value = null
  done.value = false
  if (!f) return
  if (f.size > 2_000_000) return toasts.warning(t('imports.tooBig'))
  fileName.value = f.name
  csv.value = await f.text()
  await run(true)
}
async function run(preview: boolean) {
  busy.value = true
  try {
    report.value = await $fetch<Report>('/api/v1/imports/csv', { method: 'POST', headers: preview ? {} : { 'Idempotency-Key': newKey() }, body: { csv: csv.value, preview } })
    if (!preview) { done.value = true; toasts.success(t('imports.done')); await refreshNuxtData() }
  }
  catch (e) {
    const r = (e as { data?: { data?: { report?: Report } } }).data?.data?.report
    if (r) report.value = r
    toasts.error(e)
  }
  finally { busy.value = false }
}
const total = (c: Counts) => c.clients + c.projects + c.tasks
</script>

<template>
  <section class="flex flex-col gap-3">
    <div class="card bg-base-100 border border-base-300">
      <div class="card-body p-4 gap-3">
        <h2 class="card-title text-base">{{ t('imports.title') }}</h2>
        <p class="text-sm">{{ t('imports.help') }}</p>
        <ul class="text-sm list-disc ml-5 opacity-80">
          <li>{{ t('imports.rule1') }}</li>
          <li>{{ t('imports.rule2') }}</li>
          <li>{{ t('imports.rule3') }}</li>
        </ul>
        <div class="flex flex-wrap items-end gap-2">
          <a href="/api/v1/imports/csv/template" class="btn btn-sm btn-ghost">{{ t('imports.template') }}</a>
          <label class="form-control"><span class="label text-sm">{{ t('imports.file') }}</span>
            <input type="file" accept=".csv,text/csv" class="file-input file-input-sm" :disabled="busy" @change="pick">
          </label>
        </div>
      </div>
    </div>

    <div v-if="report" class="card bg-base-100 border border-base-300" aria-live="polite">
      <div class="card-body p-4 gap-3">
        <h2 class="card-title text-base">{{ done ? t('imports.reportTitle') : t('imports.previewTitle') }} <span class="font-normal text-sm opacity-70">{{ fileName }} · {{ t('imports.rows', { n: report.rows }, report.rows) }}</span></h2>
        <table class="table table-sm w-auto">
          <thead><tr><th /><th class="text-right">{{ done ? t('imports.created') : t('imports.toCreate') }}</th><th class="text-right">{{ t('imports.skipped') }}</th></tr></thead>
          <tbody>
            <tr v-for="k in (['clients', 'projects', 'tasks'] as const)" :key="k">
              <th scope="row">{{ t(`imports.${k}`) }}</th><td class="text-right tabular-nums">{{ report.created[k] }}</td><td class="text-right tabular-nums">{{ report.skipped[k] }}</td>
            </tr>
          </tbody>
        </table>
        <div v-if="report.errors.length" role="alert" class="alert alert-error block">
          <p class="font-medium text-sm">{{ t('imports.errors', { n: report.errors.length }, report.errors.length) }}</p>
          <ul class="text-sm mt-1 max-h-64 overflow-y-auto">
            <li v-for="(e, i) in report.errors" :key="i">{{ t('imports.errorLine', { row: e.row, column: e.column ?? '—' }) }}: {{ t(`imports.code.${e.code}`) }}</li>
          </ul>
        </div>
        <p v-else-if="!done && !total(report.created)" class="text-sm opacity-70">{{ t('imports.nothingNew') }}</p>
        <div v-if="!done" class="flex gap-2">
          <button class="btn btn-primary btn-sm" :disabled="busy || !!report.errors.length || !total(report.created)" @click="run(false)">{{ t('imports.confirm', { n: total(report.created) }) }}</button>
        </div>
      </div>
    </div>
  </section>
</template>

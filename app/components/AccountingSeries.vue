<script setup lang="ts">
// Accounting → Configuració (OR-2): the issuing company's numbering series (invoices, credit notes, quotes). The number
// the next document would get comes from the API (`preview: true`): the page never formats numbers itself. Once a
// series has issued something, the API only lets the next number go up, with a reason.
interface Series { id: string, kind: 'invoice' | 'credit_note' | 'quote' | 'expense' | 'asset', pattern: string, nextNumber: number, resetYearly: boolean, issuedCount: number, locked: boolean, nextPreview: string, version: number }
interface Draft { pattern: string, nextNumber: number, resetYearly: boolean, reason: string, preview: string, problem: string, saving: boolean }

const props = defineProps<{ entityId: string, canEdit: boolean }>()
const { t } = useI18n()
const toasts = useToasts()
const errorMessage = useErrorMessage()

const { data: series, refresh, error } = await useFetch<Series[]>(() => `/api/v1/legal-entities/${props.entityId}/number-series`, { default: () => [] })
const drafts = reactive<Record<string, Draft>>({})
watch(series, (list) => {
  for (const s of list) drafts[s.id] = { pattern: s.pattern, nextNumber: s.nextNumber, resetYearly: s.resetYearly, reason: '', preview: s.nextPreview, problem: '', saving: false }
}, { immediate: true })

const changed = (s: Series) => {
  const d = drafts[s.id]
  return !!d && (d.pattern !== s.pattern || d.nextNumber !== s.nextNumber || d.resetYearly !== s.resetYearly)
}
const body = (s: Series, d: Draft) => ({ pattern: d.pattern, nextNumber: Number(d.nextNumber), resetYearly: d.resetYearly, version: s.version, ...(s.locked && d.reason.trim() ? { reason: d.reason.trim() } : {}) })

// Ask the API what the next number would be, a moment after the person stops typing.
const timers = new Map<string, ReturnType<typeof setTimeout>>()
function previewSoon(s: Series) {
  clearTimeout(timers.get(s.id))
  timers.set(s.id, setTimeout(() => preview(s), 300))
}
async function preview(s: Series) {
  const d = drafts[s.id]
  if (!d || !d.pattern.trim() || !(Number(d.nextNumber) >= 1)) return
  try {
    const r = await $fetch<Series>(`/api/v1/number-series/${s.id}` as string, { method: 'PUT', body: { ...body(s, d), preview: true } })
    Object.assign(d, { preview: r.nextPreview, problem: '' })
  }
  catch (e) { Object.assign(d, { preview: '', problem: errorMessage(e) }) }
}
onBeforeUnmount(() => timers.forEach(clearTimeout))

async function save(s: Series) {
  const d = drafts[s.id]
  if (!d) return
  d.saving = true
  try {
    await $fetch<unknown>(`/api/v1/number-series/${s.id}` as string, { method: 'PUT', body: body(s, d) })
    toasts.success(t('common.saved'))
  }
  catch (e) { toasts.error(e) }
  finally { d.saving = false }
  await refresh()
}
</script>

<template>
  <section id="cfg-series" class="card bg-base-100 scroll-mt-20" aria-labelledby="h-series">
    <div class="card-body gap-3">
      <div><h2 id="h-series" class="section-title">{{ t('accounting.seriesTitle') }}</h2><p class="text-sm muted mt-1">{{ t('accounting.seriesHelp') }}</p></div>
      <LoadError v-if="error" compact @retry="refresh()" />
      <ul v-else class="rows">
        <li v-for="s in series" :key="s.id">
          <form v-if="drafts[s.id]" class="flex flex-col gap-2" :aria-labelledby="`h-series-${s.id}`" v-submit="() => save(s)">
            <h3 :id="`h-series-${s.id}`" class="font-semibold">{{ t(`accounting.seriesKinds.${s.kind}`) }}
              <span v-if="s.locked" class="badge badge-sm ml-1 align-middle">{{ t('accounting.seriesIssued', { n: s.issuedCount }, s.issuedCount) }}</span>
            </h3>
            <fieldset class="flex flex-wrap items-end gap-3" :disabled="!canEdit">
              <label class="form-control"><span class="label">{{ t('accounting.pattern') }}</span>
                <input v-model="drafts[s.id]!.pattern" required maxlength="40" class="input input-sm w-52 font-mono" autocomplete="off" :aria-describedby="`series-help-${s.id}`" @input="previewSoon(s)">
              </label>
              <label class="form-control"><span class="label">{{ t('accounting.nextNumber') }}</span>
                <input v-model.number="drafts[s.id]!.nextNumber" required type="number" :min="s.locked ? s.nextNumber : 1" step="1" class="input input-sm w-28 num" @input="previewSoon(s)">
              </label>
              <label class="flex items-center gap-2 cursor-pointer text-sm min-h-8"><input v-model="drafts[s.id]!.resetYearly" type="checkbox" class="checkbox checkbox-sm" @change="previewSoon(s)">{{ t('accounting.resetYearly') }}</label>
            </fieldset>
            <p :id="`series-help-${s.id}`" class="text-meta muted">{{ t('accounting.patternHelp', { yyyy: '{YYYY}', yy: '{YY}', n: '{N:4}' }) }}</p>
            <p class="text-sm" aria-live="polite">
              <template v-if="drafts[s.id]!.problem"><span class="text-error">{{ drafts[s.id]!.problem }}</span></template>
              <template v-else>{{ t('accounting.nextPreview') }} <strong class="font-mono">{{ drafts[s.id]!.preview }}</strong></template>
            </p>
            <template v-if="canEdit">
              <p v-if="s.locked" class="text-meta muted">{{ t('accounting.seriesLockedHelp') }}</p>
              <label v-if="s.locked && changed(s)" class="form-control max-w-xl"><span class="label">{{ t('budget.reason') }}</span>
                <input v-model="drafts[s.id]!.reason" required maxlength="500" class="input input-sm w-full">
              </label>
              <div><button class="btn btn-sm" :disabled="!changed(s) || drafts[s.id]!.saving" :aria-busy="drafts[s.id]!.saving">{{ t('common.save') }}</button></div>
            </template>
          </form>
        </li>
      </ul>
    </div>
  </section>
</template>

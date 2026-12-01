<script setup lang="ts">
// Accounting → Configuració (OR-2): the issuing company's tax rates and «no tax» reasons. Nothing comes preset: the
// admin creates them. Everyone with the accounting flag reads them; only an admin changes them (the API decides).
interface TaxRate { id: string, name: string, percent: string, validFrom: string | null, validTo: string | null, active: boolean, isDefault: boolean, version: number }
interface Exemption { id: string, code: string, label: string, legalText: string, active: boolean, isForeignDefault: boolean, version: number }

const props = defineProps<{ entityId: string, canEdit: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const { t, locale } = useI18n()
const { day } = useFormat()
const toasts = useToasts()

const { data: rates, refresh: refreshRates, error: ratesError } = await useFetch<TaxRate[]>(() => `/api/v1/legal-entities/${props.entityId}/tax-rates`, { default: () => [] })
const { data: exemptions, refresh: refreshExemptions, error: exemptionsError } = await useFetch<Exemption[]>(() => `/api/v1/legal-entities/${props.entityId}/tax-exemptions`, { default: () => [] })

const period = (r: TaxRate) => r.validFrom && r.validTo ? t('accounting.validBetween', { from: day(r.validFrom), to: day(r.validTo) })
  : r.validFrom ? t('accounting.validSince', { from: day(r.validFrom) })
    : r.validTo ? t('accounting.validUntil', { to: day(r.validTo) }) : t('accounting.validAlways')

// ---- tax rates
const rate = reactive({ editing: null as TaxRate | null, name: '', percent: '', validFrom: '', validTo: '', isDefault: false })
function resetRate() { Object.assign(rate, { editing: null, name: '', percent: '', validFrom: '', validTo: '', isDefault: false }) }
function editRate(r: TaxRate) {
  Object.assign(rate, { editing: r, name: r.name, percent: formatPercentInput(r.percent), validFrom: r.validFrom ?? '', validTo: r.validTo ?? '', isDefault: r.isDefault })
}
async function saveRate() {
  const target = rate.editing
  const body = { name: rate.name, percent: toApiAmount(rate.percent), validFrom: rate.validFrom || null, validTo: rate.validTo || null, isDefault: rate.isDefault }
  try {
    if (target) await $fetch<unknown>(`/api/v1/tax-rates/${target.id}` as string, { method: 'PATCH', body: { ...body, version: target.version } })
    else await $fetch<unknown>(`/api/v1/legal-entities/${props.entityId}/tax-rates` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body })
    toasts.success(t('common.saved'))
    resetRate()
    emit('changed')
  }
  catch (e) { toasts.error(e) }
  await refreshRates()
}
async function patchRate(r: TaxRate, patch: { isDefault?: boolean, active?: boolean }) {
  try {
    await $fetch<unknown>(`/api/v1/tax-rates/${r.id}` as string, { method: 'PATCH', body: { ...patch, version: r.version } })
    emit('changed')
  }
  catch (e) { toasts.error(e) }
  await refreshRates()
}

// ---- «no tax» reasons
const exemption = reactive({ editing: null as Exemption | null, code: '', label: '', legalText: '', isForeignDefault: false })
function resetExemption() { Object.assign(exemption, { editing: null, code: '', label: '', legalText: '', isForeignDefault: false }) }
function editExemption(x: Exemption) {
  Object.assign(exemption, { editing: x, code: x.code, label: x.label, legalText: x.legalText, isForeignDefault: x.isForeignDefault })
}
async function saveExemption() {
  const target = exemption.editing
  const body = { code: exemption.code, label: exemption.label, legalText: exemption.legalText, isForeignDefault: exemption.isForeignDefault }
  try {
    if (target) await $fetch<unknown>(`/api/v1/tax-exemptions/${target.id}` as string, { method: 'PATCH', body: { ...body, version: target.version } })
    else await $fetch<unknown>(`/api/v1/legal-entities/${props.entityId}/tax-exemptions` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body })
    toasts.success(t('common.saved'))
    resetExemption()
    emit('changed')
  }
  catch (e) { toasts.error(e) }
  await refreshExemptions()
}
async function patchExemption(x: Exemption, patch: { isForeignDefault?: boolean, active?: boolean }) {
  try {
    await $fetch<unknown>(`/api/v1/tax-exemptions/${x.id}` as string, { method: 'PATCH', body: { ...patch, version: x.version } })
    emit('changed')
  }
  catch (e) { toasts.error(e) }
  await refreshExemptions()
}

watch(() => props.entityId, () => { resetRate(); resetExemption() })
const percent = (v: string) => formatPercent(v, locale.value)
/** "4.500" → "4.5" in the edit field; sent back as typed (comma or point), turned into the API's decimal string. */
function formatPercentInput(v: string) { return v.includes('.') ? v.replace(/\.?0+$/, '') : v }
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <section class="card bg-base-100" aria-labelledby="h-tax-rates">
      <div class="card-body gap-3">
        <div><h2 id="h-tax-rates" class="section-title">{{ t('accounting.taxRatesTitle') }}</h2><p class="text-sm muted mt-1">{{ t('accounting.taxRatesHelp') }}</p></div>
        <LoadError v-if="ratesError" compact @retry="refreshRates()" />
        <p v-else-if="!rates.length" class="text-sm muted">{{ t('accounting.noTaxRates') }}</p>
        <ul v-else class="rows">
          <li v-for="r in rates" :key="r.id" class="flex flex-wrap items-center gap-x-4 gap-y-1" :class="{ 'opacity-70': !r.active }">
            <div class="flex-1 min-w-56">
              <div class="font-semibold">{{ r.name }} <span class="num">· {{ percent(r.percent) }}</span>
                <span v-if="r.isDefault" class="badge badge-sm ml-1 align-middle">{{ t('accounting.default') }}</span>
                <span v-if="!r.active" class="badge badge-sm status-pill pstatus-archived ml-1 align-middle">{{ t('accounting.archived') }}</span>
              </div>
              <div class="text-meta muted">{{ period(r) }}</div>
            </div>
            <div v-if="canEdit" class="flex flex-wrap gap-1">
              <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${t('common.edit')}: ${r.name}`" @click="editRate(r)">{{ t('common.edit') }}</button>
              <button v-if="r.active && !r.isDefault" type="button" class="btn btn-ghost btn-sm" :aria-label="`${t('accounting.makeDefault')}: ${r.name}`" @click="patchRate(r, { isDefault: true })">{{ t('accounting.makeDefault') }}</button>
              <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${r.active ? t('accounting.archive') : t('accounting.unarchive')}: ${r.name}`" @click="patchRate(r, { active: !r.active })">{{ r.active ? t('accounting.archive') : t('accounting.unarchive') }}</button>
            </div>
          </li>
        </ul>
        <form v-if="canEdit" class="grid sm:grid-cols-2 gap-3 mt-2 pt-4 border-t border-[var(--line)]" aria-labelledby="h-rate-form" v-submit="saveRate">
          <h3 id="h-rate-form" class="font-semibold sm:col-span-2">{{ rate.editing ? t('accounting.editTaxRate', { name: rate.editing.name }) : t('accounting.newTaxRate') }}</h3>
          <label class="form-control"><span class="label">{{ t('common.name') }}</span><input v-model="rate.name" required maxlength="100" class="input input-sm w-full"></label>
          <label class="form-control"><span class="label">{{ t('accounting.percent') }}</span>
            <span class="flex items-center gap-2"><input v-model="rate.percent" required inputmode="decimal" pattern="\d{1,3}([.,]\d{1,3})?" class="input input-sm w-28 num" aria-describedby="rate-percent-help"><span aria-hidden="true">%</span></span>
            <span id="rate-percent-help" class="text-meta muted">{{ t('accounting.percentHelp') }}</span>
          </label>
          <label class="form-control"><span class="label">{{ t('accounting.validFrom') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="rate.validFrom" type="date" class="input input-sm w-full"></label>
          <label class="form-control"><span class="label">{{ t('accounting.validTo') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="rate.validTo" type="date" :min="rate.validFrom || undefined" class="input input-sm w-full"></label>
          <label class="flex items-center gap-2 cursor-pointer text-sm sm:col-span-2 min-h-8"><input v-model="rate.isDefault" type="checkbox" class="checkbox checkbox-sm">{{ t('accounting.defaultRateCheck') }}</label>
          <div class="sm:col-span-2 flex gap-2">
            <button class="btn btn-sm">{{ rate.editing ? t('common.save') : t('common.add') }}</button>
            <button v-if="rate.editing" type="button" class="btn btn-ghost btn-sm" @click="resetRate">{{ t('common.cancel') }}</button>
          </div>
        </form>
      </div>
    </section>

    <section class="card bg-base-100" aria-labelledby="h-exemptions">
      <div class="card-body gap-3">
        <div><h2 id="h-exemptions" class="section-title">{{ t('accounting.exemptionsTitle') }}</h2><p class="text-sm muted mt-1">{{ t('accounting.exemptionsHelp') }}</p></div>
        <LoadError v-if="exemptionsError" compact @retry="refreshExemptions()" />
        <p v-else-if="!exemptions.length" class="text-sm muted">{{ t('accounting.noExemptions') }}</p>
        <ul v-else class="rows">
          <li v-for="x in exemptions" :key="x.id" class="flex flex-wrap items-center gap-x-4 gap-y-1" :class="{ 'opacity-70': !x.active }">
            <div class="flex-1 min-w-56">
              <div class="font-semibold">{{ x.label }} <span class="font-mono text-meta muted">{{ x.code }}</span>
                <span v-if="x.isForeignDefault" class="badge badge-sm ml-1 align-middle">{{ t('accounting.foreignDefault') }}</span>
                <span v-if="!x.active" class="badge badge-sm status-pill pstatus-archived ml-1 align-middle">{{ t('accounting.archived') }}</span>
              </div>
              <div class="text-meta muted whitespace-pre-line">{{ x.legalText }}</div>
            </div>
            <div v-if="canEdit" class="flex flex-wrap gap-1">
              <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${t('common.edit')}: ${x.label}`" @click="editExemption(x)">{{ t('common.edit') }}</button>
              <button v-if="x.active && !x.isForeignDefault" type="button" class="btn btn-ghost btn-sm" :aria-label="`${t('accounting.makeForeignDefault')}: ${x.label}`" @click="patchExemption(x, { isForeignDefault: true })">{{ t('accounting.makeForeignDefault') }}</button>
              <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${x.active ? t('accounting.archive') : t('accounting.unarchive')}: ${x.label}`" @click="patchExemption(x, { active: !x.active })">{{ x.active ? t('accounting.archive') : t('accounting.unarchive') }}</button>
            </div>
          </li>
        </ul>
        <form v-if="canEdit" class="grid sm:grid-cols-2 gap-3 mt-2 pt-4 border-t border-[var(--line)]" aria-labelledby="h-exemption-form" v-submit="saveExemption">
          <h3 id="h-exemption-form" class="font-semibold sm:col-span-2">{{ exemption.editing ? t('accounting.editExemption', { name: exemption.editing.label }) : t('accounting.newExemption') }}</h3>
          <label class="form-control"><span class="label">{{ t('accounting.exemptionCode') }}</span><input v-model="exemption.code" required maxlength="30" class="input input-sm w-full font-mono" autocomplete="off"></label>
          <label class="form-control"><span class="label">{{ t('common.label') }}</span><input v-model="exemption.label" required maxlength="200" class="input input-sm w-full"></label>
          <label class="form-control sm:col-span-2"><span class="label">{{ t('accounting.legalText') }}</span><textarea v-model="exemption.legalText" required maxlength="2000" rows="2" class="textarea textarea-sm w-full" aria-describedby="exemption-legal-help" /><span id="exemption-legal-help" class="text-meta muted">{{ t('accounting.legalTextHelp') }}</span></label>
          <label class="flex items-center gap-2 cursor-pointer text-sm sm:col-span-2 min-h-8"><input v-model="exemption.isForeignDefault" type="checkbox" class="checkbox checkbox-sm">{{ t('accounting.foreignDefaultCheck') }}</label>
          <div class="sm:col-span-2 flex gap-2">
            <button class="btn btn-sm">{{ exemption.editing ? t('common.save') : t('common.add') }}</button>
            <button v-if="exemption.editing" type="button" class="btn btn-ghost btn-sm" @click="resetExemption">{{ t('common.cancel') }}</button>
          </div>
        </form>
      </div>
    </section>
  </div>
</template>

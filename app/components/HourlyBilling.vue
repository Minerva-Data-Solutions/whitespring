<script setup lang="ts">
// Contract type, rounding and hourly prices of a project (finance permission). Like cost rates, every save first asks
// the API which worked sessions it would revalue; if any, the change becomes a correction with a reason.
interface Price { id: string, hourlyAmount: string, validFrom: string, validTo: string | null, version: number }
interface Impact { sessions: number, seconds: number, before: Record<string, string>, after: Record<string, string>, unknownBefore: number, unknownAfter: number }

const props = defineProps<{ projectId: string, version: number, currency: string, contractType: 'fixed_price' | 'hourly', incrementMinutes: number, personal: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const toasts = useToasts()
const tz = useTz()
const base = `/api/v1/projects/${props.projectId}`
const { data: prices, refresh } = await useFetch<Price[]>(`${base}/hourly-rates`, { default: () => [] })
const totals = (m: Record<string, string>) => Object.entries(m).map(([c, v]) => `${v} ${c}`).join(' · ') || '—'

// ---- contract type and rounding
const billing = reactive({ contractType: props.contractType, incrementMinutes: props.incrementMinutes })
watch(() => [props.contractType, props.incrementMinutes], () => Object.assign(billing, { contractType: props.contractType, incrementMinutes: props.incrementMinutes }))
const billingImpact = ref<Impact | null>(null)
const billingReason = ref('')
async function saveBilling() {
  const body = { contractType: billing.contractType, incrementMinutes: billing.incrementMinutes }
  try {
    if (!billingImpact.value) {
      const preview = await $fetch<Impact>(`${base}/billing/impact`, { method: 'POST', body: { billing: body } })
      if (preview.sessions > 0) { billingImpact.value = preview; return }
    }
    await $fetch(`${base}/billing`, { method: 'PATCH', body: { ...body, version: props.version, ...(billingImpact.value ? { reason: billingReason.value } : {}) } })
    toasts.success(t('common.saved'))
    billingImpact.value = null
    billingReason.value = ''
    emit('changed')
  }
  catch (e) { toasts.error(e) }
}

// ---- prices
const today = todayInTz(tz.value)
const form = reactive({ editing: null as Price | null, hourlyAmount: '', validFrom: today, validTo: '' })
const impact = ref<Impact | null>(null)
const reason = ref('')
function reset() {
  Object.assign(form, { editing: null, hourlyAmount: '', validFrom: today, validTo: '' })
  impact.value = null
  reason.value = ''
}
function edit(p: Price) {
  Object.assign(form, { editing: p, hourlyAmount: p.hourlyAmount, validFrom: p.validFrom, validTo: p.validTo ?? '' })
  impact.value = null
  reason.value = ''
}
async function savePrice() {
  const payload = { hourlyAmount: form.hourlyAmount, validFrom: form.validFrom, validTo: form.validTo || null }
  try {
    if (!impact.value) {
      const preview = await $fetch<Impact>(`${base}/billing/impact`, { method: 'POST', body: { price: form.editing ? { id: form.editing.id, ...payload } : payload } })
      if (preview.sessions > 0) { impact.value = preview; return }
    }
    const extra = impact.value ? { reason: reason.value } : {}
    if (form.editing) await $fetch(`${base}/hourly-rates/${form.editing.id}`, { method: 'PATCH', body: { version: form.editing.version, ...payload, ...extra } })
    else await $fetch(`${base}/hourly-rates`, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { ...payload, ...extra } })
    toasts.success(t('common.saved'))
    reset()
    emit('changed')
  }
  catch (e) { toasts.error(e) }
  await refresh()
}
</script>

<template>
  <section class="card bg-base-100 border border-base-300">
    <div class="card-body p-4 gap-3">
      <h2 class="card-title text-base">{{ t('hourly.title') }}</h2>
      <form class="flex flex-wrap items-end gap-2" @submit.prevent="saveBilling">
        <label class="form-control"><span class="label text-sm">{{ t('hourly.contractType') }}</span>
          <select v-model="billing.contractType" class="select select-sm" :disabled="personal" @change="billingImpact = null">
            <option value="fixed_price">{{ t('hourly.fixed_price') }}</option>
            <option value="hourly">{{ t('hourly.hourly') }}</option>
          </select>
        </label>
        <label v-if="billing.contractType === 'hourly'" class="form-control"><span class="label text-sm">{{ t('hourly.rounding') }}</span>
          <select v-model.number="billing.incrementMinutes" class="select select-sm" @change="billingImpact = null">
            <option v-for="m in [1, 6, 15, 30]" :key="m" :value="m">{{ t('hourly.roundTo', { n: m }, m) }}</option>
          </select>
        </label>
        <button class="btn btn-sm" :disabled="billing.contractType === contractType && billing.incrementMinutes === incrementMinutes">{{ billingImpact ? t('rates.confirmCorrection') : t('common.save') }}</button>
        <div v-if="billingImpact" role="alert" class="alert alert-warning block w-full">
          <p class="text-sm font-medium">{{ t('rates.retroactive', { n: billingImpact.sessions, hours: formatDuration(billingImpact.seconds) }, billingImpact.sessions) }}</p>
          <p class="text-sm">{{ t('hourly.accruedBefore') }}: {{ totals(billingImpact.before) }} → {{ totals(billingImpact.after) }}</p>
          <label class="form-control mt-2"><span class="label text-sm">{{ t('budget.reason') }}</span><textarea v-model="billingReason" required maxlength="500" rows="2" class="textarea textarea-sm w-full text-base-content" /></label>
        </div>
      </form>
      <p class="text-xs opacity-70">{{ personal ? t('hourly.personal') : t('hourly.help') }}</p>

      <template v-if="contractType === 'hourly'">
        <h3 class="text-sm font-medium">{{ t('hourly.prices') }}</h3>
        <p v-if="!prices.length" class="text-sm opacity-70">{{ t('hourly.noPrice') }}</p>
        <ul>
          <li v-for="p in prices" :key="p.id" class="py-1 flex flex-wrap items-center gap-2 text-sm">
            <span class="font-mono">{{ p.hourlyAmount }} {{ currency }}/h</span>
            <span class="opacity-70 flex-1">{{ p.validTo ? t('rates.between', { from: p.validFrom, to: p.validTo }) : t('rates.since', { from: p.validFrom }) }}</span>
            <button type="button" class="btn btn-ghost btn-xs" @click="edit(p)">{{ t('rates.correct') }}</button>
          </li>
        </ul>
        <form class="flex flex-col gap-2 border-t border-base-300 pt-3" @submit.prevent="savePrice">
          <p class="text-xs opacity-70">{{ form.editing ? t('rates.correctHelp') : t('hourly.newHelp') }}</p>
          <div class="flex flex-wrap gap-2 items-end">
            <label class="form-control"><span class="label text-sm">{{ t('hourly.price', { currency }) }}</span><input v-model="form.hourlyAmount" required inputmode="decimal" pattern="\d+(\.\d{1,2})?" class="input input-sm w-28" @input="impact = null"></label>
            <label class="form-control"><span class="label text-sm">{{ t('rates.from') }}</span><input v-model="form.validFrom" required type="date" class="input input-sm" @input="impact = null"></label>
            <label class="form-control"><span class="label text-sm">{{ t('rates.to') }} ({{ t('common.optional') }})</span><input v-model="form.validTo" type="date" class="input input-sm" @input="impact = null"></label>
          </div>
          <div v-if="impact" role="alert" class="alert alert-warning block">
            <p class="text-sm font-medium">{{ t('rates.retroactive', { n: impact.sessions, hours: formatDuration(impact.seconds) }, impact.sessions) }}</p>
            <p class="text-sm">{{ t('hourly.accruedBefore') }}: {{ totals(impact.before) }}<span v-if="impact.unknownBefore"> · {{ t('hourly.unpriced', { n: impact.unknownBefore }, impact.unknownBefore) }}</span></p>
            <p class="text-sm">{{ t('hourly.accruedAfter') }}: {{ totals(impact.after) }}<span v-if="impact.unknownAfter"> · {{ t('hourly.unpriced', { n: impact.unknownAfter }, impact.unknownAfter) }}</span></p>
            <label class="form-control mt-2"><span class="label text-sm">{{ t('budget.reason') }}</span><textarea v-model="reason" required maxlength="500" rows="2" class="textarea textarea-sm w-full text-base-content" /></label>
          </div>
          <div class="flex gap-2">
            <button class="btn btn-primary btn-sm">{{ impact ? t('rates.confirmCorrection') : (form.editing ? t('rates.correct') : t('hourly.addPrice')) }}</button>
            <button v-if="form.editing || impact" type="button" class="btn btn-ghost btn-sm" @click="reset">{{ t('common.cancel') }}</button>
          </div>
        </form>
      </template>
    </div>
  </section>
</template>

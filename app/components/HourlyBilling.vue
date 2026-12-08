<script setup lang="ts">
// Contract type, rounding and hourly prices of a project (finance permission). Like cost rates, every save first asks
// the API which worked sessions it would revalue; if any, the change becomes a correction with a reason.
interface Price { id: string, hourlyAmount: string, validFrom: string, validTo: string | null, version: number }
interface Impact { sessions: number, seconds: number, before: Record<string, string>, after: Record<string, string>, unknownBefore: number, unknownAfter: number }

const props = defineProps<{ projectId: string, version: number, currency: string, contractType: 'fixed_price' | 'hourly' | 'hour_bank', incrementMinutes: number, personal: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const { day, money } = useFormat()
const toasts = useToasts()
const tz = useTz()
const base = `/api/v1/projects/${props.projectId}`
const { data: prices, refresh, error: pricesError } = await useFetch<Price[]>(`${base}/hourly-rates`, { default: () => [] })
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
const saving = ref(false)
// Unsaved: a contract or rounding not saved yet, or a price being typed (the page asks before discarding them).
const priceDirty = computed(() => form.editing ? form.hourlyAmount !== form.editing.hourlyAmount || form.validFrom !== form.editing.validFrom || form.validTo !== (form.editing.validTo ?? '') : !!form.hourlyAmount || form.validFrom !== today || !!form.validTo)
useUnsavedForm(() => billing.contractType !== props.contractType || billing.incrementMinutes !== props.incrementMinutes || priceDirty.value)
const discard = useDiscard()
const priceInput = useId()
async function edit(p: Price) {
  // The price already being edited: just go back to its form, never copy the saved values over what was typed.
  if (form.editing?.id === p.id) { document.getElementById(priceInput)?.focus(); return }
  if (!await discard(priceDirty.value)) return
  if (saving.value) return // a save is on its way for the price in the form: do not swap it for another one
  Object.assign(form, { editing: p, hourlyAmount: p.hourlyAmount, validFrom: p.validFrom, validTo: p.validTo ?? '' })
  impact.value = null
  reason.value = ''
}
async function savePrice() {
  // Which price, which version and which values: all fixed now. The form may show something else by the time the
  // server answers, and the request must not follow it.
  const target = form.editing ? { id: form.editing.id, version: form.editing.version } : null
  const payload = { hourlyAmount: toApiAmount(form.hourlyAmount), validFrom: form.validFrom, validTo: form.validTo || null }
  const confirmed = impact.value ? { reason: reason.value } : null
  saving.value = true
  try {
    if (!confirmed) {
      const preview = await $fetch<Impact>(`${base}/billing/impact`, { method: 'POST', body: { price: target ? { id: target.id, ...payload } : payload } })
      if (preview.sessions > 0) { impact.value = preview; return }
    }
    if (target) await $fetch(`${base}/hourly-rates/${target.id}`, { method: 'PATCH', body: { version: target.version, ...payload, ...confirmed } })
    else await $fetch(`${base}/hourly-rates`, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { ...payload, ...confirmed } })
    toasts.success(t('common.saved'))
    reset()
    emit('changed')
  }
  catch (e) { toasts.error(e) }
  finally { saving.value = false }
  await refresh()
}
</script>

<template>
  <section class="card bg-base-100">
    <div class="card-body gap-3">
      <h2 class="card-title">{{ t('hourly.title') }}</h2>
      <form class="flex flex-wrap items-end gap-2" v-submit="saveBilling">
        <label class="form-control"><span class="label">{{ t('hourly.contractType') }}</span>
          <select v-model="billing.contractType" class="select select-sm" :disabled="personal" @change="billingImpact = null">
            <option value="fixed_price">{{ t('hourly.fixed_price') }}</option>
            <option value="hourly">{{ t('hourly.hourly') }}</option>
            <option value="hour_bank">{{ t('hourly.hour_bank') }}</option>
          </select>
        </label>
        <label v-if="billing.contractType !== 'fixed_price'" class="form-control"><span class="label">{{ t('hourly.rounding') }}</span>
          <select v-model.number="billing.incrementMinutes" class="select select-sm" @change="billingImpact = null">
            <option v-for="m in [1, 6, 15, 30]" :key="m" :value="m">{{ t('hourly.roundTo', { n: m }, m) }}</option>
          </select>
        </label>
        <button class="btn btn-sm" :disabled="billing.contractType === contractType && billing.incrementMinutes === incrementMinutes">{{ billingImpact ? t('rates.confirmCorrection') : t('common.save') }}</button>
        <div v-if="billingImpact" role="alert" class="alert alert-warning block w-full">
          <p class="text-sm font-medium">{{ t('rates.retroactive', { n: billingImpact.sessions, hours: formatDuration(billingImpact.seconds) }, billingImpact.sessions) }}</p>
          <p class="text-sm">{{ t('hourly.accruedBefore') }}: {{ totals(billingImpact.before) }} → {{ totals(billingImpact.after) }}</p>
          <label class="form-control mt-2"><span class="label">{{ t('budget.reason') }}</span><textarea v-model="billingReason" required maxlength="500" rows="2" class="textarea textarea-sm w-full text-base-content" /></label>
        </div>
      </form>
      <!-- The explanation of the contract chosen in the form (fixed price, hours or hour bank), not of another one. -->
      <p class="text-sm muted">{{ personal ? t('hourly.personal') : billing.contractType === 'hourly' ? t('hourly.help') : t(`projectView.contractHelp.${billing.contractType}`) }}</p>

      <!-- Hour banks have prices too: those of the hours over the bank. -->
      <template v-if="contractType !== 'fixed_price'">
        <h3 class="text-sm font-medium">{{ contractType === 'hour_bank' ? t('hourly.overPrices') : t('hourly.prices') }}</h3>
        <LoadError v-if="pricesError" compact @retry="refresh()" />
        <p v-else-if="!prices.length" class="text-sm muted">{{ t('hourly.noPrice') }}</p>
        <ul>
          <li v-for="p in prices" :key="p.id" class="py-1 flex flex-wrap items-center gap-2 text-sm">
            <span class="num font-semibold">{{ t('finance.perHour', { amount: money(p.hourlyAmount, currency) }) }}</span>
            <span class="muted flex-1">{{ p.validTo ? t('rates.between', { from: day(p.validFrom), to: day(p.validTo) }) : t('rates.since', { from: day(p.validFrom) }) }}</span>
            <button type="button" class="btn btn-ghost btn-sm" :disabled="saving" @click="edit(p)">{{ t('rates.correct') }}</button>
          </li>
        </ul>
        <form class="flex flex-col gap-2 border-t border-(--edge) pt-3" v-submit="savePrice">
          <p class="text-meta muted">{{ form.editing ? t('rates.correctHelp') : t('hourly.newHelp') }}</p>
          <div class="flex flex-wrap gap-2 items-end">
            <label class="form-control"><span class="label">{{ t('hourly.price', { currency }) }}</span><input :id="priceInput" v-model="form.hourlyAmount" required inputmode="decimal" :pattern="AMOUNT_PATTERN" class="input input-sm w-28" @input="impact = null"></label>
            <label class="form-control"><span class="label">{{ t('rates.from') }}</span><input v-model="form.validFrom" required type="date" class="input input-sm" @input="impact = null"></label>
            <label class="form-control"><span class="label">{{ t('rates.to') }} ({{ t('common.optional') }})</span><input v-model="form.validTo" type="date" class="input input-sm" @input="impact = null"></label>
          </div>
          <div v-if="impact" role="alert" class="alert alert-warning block">
            <p class="text-sm font-medium">{{ t('rates.retroactive', { n: impact.sessions, hours: formatDuration(impact.seconds) }, impact.sessions) }}</p>
            <p class="text-sm">{{ t('hourly.accruedBefore') }}: {{ totals(impact.before) }}<span v-if="impact.unknownBefore"> · {{ t('hourly.unpriced', { n: impact.unknownBefore }, impact.unknownBefore) }}</span></p>
            <p class="text-sm">{{ t('hourly.accruedAfter') }}: {{ totals(impact.after) }}<span v-if="impact.unknownAfter"> · {{ t('hourly.unpriced', { n: impact.unknownAfter }, impact.unknownAfter) }}</span></p>
            <label class="form-control mt-2"><span class="label">{{ t('budget.reason') }}</span><textarea v-model="reason" required maxlength="500" rows="2" class="textarea textarea-sm w-full text-base-content" /></label>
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

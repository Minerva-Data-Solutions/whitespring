<script setup lang="ts">
// «Canvia el pressupost» (visual-redesign 03, OR-4): Per hores (hours × price = amount) or Preu tancat (amount + internal
// hours limit). The price opens on «Mantén» and offers the inherited one when it differs. Saving is disabled while
// nothing changes; once the project has hours a reason is required and it becomes revision N+1. PUT /projects/{id}/budget
// decides and computes: the amount shown here is only a preview of the same exact arithmetic.
import { costCents, fromCents, toCents } from '~~/shared/utils/money'
import type { Tracking } from './ProjectTracking.vue'
const props = defineProps<{ tracking: Tracking }>()
const emit = defineEmits<{ saved: [], cancel: [], stale: [] }>()
const { t } = useI18n()
const { money } = useFormat()
const toasts = useToasts()
const uid = useId()

const tr = computed(() => props.tracking)
const m = computed(() => tr.value.money!)
const isBank = computed(() => tr.value.contractType === 'hour_bank')
const hoursText = (min: number | null) => (min == null ? '' : String(Math.round((min / 60) * 100) / 100).replace('.', ','))
const form = reactive({
  mode: (tr.value.contractType === 'fixed_price' ? 'fixed_price' : 'hourly') as 'hourly' | 'fixed_price',
  hours: hoursText(tr.value.budget?.budgetMinutes ?? null),
  price: m.value.hourlyAmount ? 'keep' : m.value.available ? 'apply' : 'other' as 'keep' | 'apply' | 'other',
  otherPrice: '',
  amount: (m.value.agreedAmount ?? '').replace('.', ','),
  reason: '',
})
const HOURS_RE = /^\d{1,5}([.,]\d{1,2})?$/
const minutes = computed<number | null | undefined>(() => {
  const s = form.hours.trim()
  if (!s) return null
  return HOURS_RE.test(s) ? Math.round(Number(s.replace(',', '.')) * 60) : undefined
})
const price = computed<string | null | undefined>(() => {
  if (form.mode !== 'hourly') return undefined
  if (form.price === 'keep') return m.value.hourlyAmount
  if (form.price === 'apply') return m.value.available?.hourlyAmount ?? null
  // A price is never removed here: «Un altre» left empty is only valid while the project has none.
  if (!form.otherPrice.trim()) return m.value.hourlyAmount ? undefined : null
  return parseAmount(form.otherPrice) ?? undefined
})
/** The same amount in exact cents («48» = «48.00»), as the server compares. */
const sameAmount = (a: string | null | undefined, b: string | null | undefined) => (a == null || b == null ? a == b : toCents(a) === toCents(b))
const amount = computed<string | null | undefined>(() => {
  if (form.mode === 'hourly') return price.value && minutes.value != null ? fromCents(costCents(toCents(price.value), minutes.value * 60)) : null
  return form.amount.trim() ? parseAmount(form.amount) ?? undefined : null
})
const invalid = computed(() => minutes.value === undefined || (form.mode === 'hourly' && price.value === undefined) || amount.value === undefined)
const unchanged = computed(() => {
  const sameMode = form.mode === (tr.value.contractType === 'fixed_price' ? 'fixed_price' : 'hourly') || isBank.value
  const sameHours = (tr.value.budget?.budgetMinutes ?? null) === minutes.value
  if (form.mode === 'hourly' && !isBank.value) return sameMode && sameHours && sameAmount(m.value.hourlyAmount ?? null, price.value)
  return sameMode && sameHours && sameAmount(m.value.agreedAmount ?? null, amount.value)
})
const needsReason = computed(() => tr.value.hasSessions)
const nextRevision = computed(() => (tr.value.budget?.revision ?? 0) + 1)
// A typed change or reason is unsaved work: the project page asks before another view throws it away.
useUnsavedForm(() => !unchanged.value || !!form.reason.trim())
const canSave = computed(() => !invalid.value && !unchanged.value && (!needsReason.value || !!form.reason.trim()))
const saving = ref(false)
async function save() {
  if (!canSave.value) return
  saving.value = true
  try {
    const r = await $fetch<{ unchanged: boolean }>(`/api/v1/projects/${tr.value.projectId}/budget` as string, {
      method: 'PUT', headers: { 'Idempotency-Key': newKey() },
      body: {
        version: tr.value.version, budgetMinutes: minutes.value,
        ...(isBank.value ? { agreedAmount: amount.value } : { mode: form.mode }),
        // «Mantén» sends no price: a price changed meanwhile elsewhere (Preus per període) is never put back.
        ...(form.mode === 'hourly' && !isBank.value ? (price.value && form.price !== 'keep' ? { hourlyAmount: price.value } : {}) : { agreedAmount: amount.value }),
        reason: needsReason.value ? form.reason.trim() || null : null,
      },
    })
    toasts.success(r.unchanged ? t('tracking.editor.unchanged') : t('common.saved'))
    emit('saved')
  }
  catch (e) {
    // Someone changed the project meanwhile: the parent reloads it and what was typed stays, ready to save again.
    if (errorCode(e) === 'stale') {
      toasts.error(t('tracking.editor.stale'))
      emit('stale')
    }
    else toasts.error(e)
  }
  finally { saving.value = false }
}
onMounted(() => document.getElementById(`${uid}-hours`)?.focus())
</script>

<template>
  <form class="flex flex-col gap-3 border-t border-[var(--line)] pt-4" :aria-label="t('tracking.editor.title')" @submit.prevent="save" @keydown.esc.prevent="emit('cancel')">
    <h3 class="font-semibold">{{ t('tracking.editor.title') }}</h3>
    <fieldset v-if="!isBank" class="flex flex-wrap gap-x-4 gap-y-1">
      <legend class="label mb-1">{{ t('tracking.editor.mode') }}</legend>
      <label class="inline-flex items-center gap-2 min-h-9 cursor-pointer"><input v-model="form.mode" type="radio" :name="`${uid}-mode`" value="hourly" class="radio radio-sm">{{ t('tracking.mode.hourly') }}</label>
      <label class="inline-flex items-center gap-2 min-h-9 cursor-pointer"><input v-model="form.mode" type="radio" :name="`${uid}-mode`" value="fixed_price" class="radio radio-sm">{{ t('tracking.mode.fixed_price') }}</label>
    </fieldset>
    <label class="form-control">
      <span class="label">{{ form.mode === 'fixed_price' || isBank ? t('tracking.editor.limit') : t('tracking.editor.hours') }}</span>
      <input :id="`${uid}-hours`" v-model="form.hours" data-budget-hours inputmode="decimal" class="input input-sm w-full sm:w-40" :aria-invalid="minutes === undefined" :aria-describedby="`${uid}-hours-help`">
      <span :id="`${uid}-hours-help`" class="text-meta mt-1" :class="minutes === undefined ? 'text-[var(--late)]' : 'muted'">{{ minutes === undefined ? t('tracking.editor.hoursInvalid') : t('tracking.editor.hoursHelp') }}</span>
    </label>
    <fieldset v-if="form.mode === 'hourly' && !isBank" class="flex flex-col gap-1">
      <legend class="label mb-1">{{ t('tracking.editor.price') }}</legend>
      <label v-if="m.hourlyAmount" class="inline-flex items-center gap-2 min-h-9 cursor-pointer"><input v-model="form.price" type="radio" :name="`${uid}-price`" value="keep" class="radio radio-sm">{{ t('tracking.editor.keep', { price: money(m.hourlyAmount, tr.currency) }) }}</label>
      <label v-if="m.available" class="inline-flex items-center gap-2 min-h-9 cursor-pointer"><input v-model="form.price" type="radio" :name="`${uid}-price`" value="apply" class="radio radio-sm">{{ t(`tracking.editor.apply_${m.available.source}`, { price: money(m.available.hourlyAmount, tr.currency) }) }}</label>
      <div class="flex flex-wrap items-center gap-2">
        <label class="inline-flex items-center gap-2 min-h-9 cursor-pointer"><input v-model="form.price" type="radio" :name="`${uid}-price`" value="other" class="radio radio-sm">{{ t('tracking.editor.other') }}</label>
        <input v-if="form.price === 'other'" v-model="form.otherPrice" inputmode="decimal" class="input input-sm w-32" :aria-label="t('tracking.editor.otherPrice')" :aria-invalid="price === undefined">
      </div>
    </fieldset>
    <label v-if="form.mode === 'fixed_price' || isBank" class="form-control">
      <span class="label">{{ t('tracking.editor.amount') }}</span>
      <input v-model="form.amount" inputmode="decimal" class="input input-sm w-full sm:w-40" :aria-invalid="amount === undefined">
    </label>
    <p class="text-sm" aria-live="polite">
      <template v-if="unchanged">{{ t('tracking.editor.same') }}</template>
      <template v-else-if="form.mode === 'hourly' && !isBank">{{ amount ? t('tracking.editor.computed', { amount: money(amount, tr.currency) }) : t('tracking.editor.noAmount') }}</template>
    </p>
    <!-- Before the first session the budget in force is corrected and there is no revision to explain: no reason field. -->
    <label v-if="needsReason" class="form-control">
      <span class="label">{{ t('tracking.editor.reason') }}</span>
      <textarea v-model="form.reason" maxlength="500" rows="2" class="textarea textarea-sm w-full" required :aria-describedby="`${uid}-reason-help`" />
      <span :id="`${uid}-reason-help`" class="text-meta muted mt-1">{{ t('tracking.editor.reasonHelp', { n: nextRevision }) }}</span>
    </label>
    <p v-else class="text-meta muted">{{ t('tracking.editor.freeHelp') }}</p>
    <div class="flex flex-wrap gap-2">
      <button class="btn btn-primary btn-sm" :disabled="!canSave || saving">{{ needsReason ? t('tracking.editor.saveRevision', { n: nextRevision }) : t('common.save') }}</button>
      <button type="button" class="btn btn-ghost btn-sm" @click="emit('cancel')">{{ t('common.cancel') }}</button>
    </div>
  </form>
</template>

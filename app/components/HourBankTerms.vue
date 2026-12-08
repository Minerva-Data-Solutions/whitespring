<script setup lang="ts">
// Hour bank terms (hour-bank 02, finance permission): hours and fee from a month on, and the last month. Earlier
// months keep theirs; the server refuses a closed month (period_locked) and says why.
interface Terms { endMonth: string | null, version: number, terms: { id: string, validFrom: string, includedMinutes: number, monthlyFee?: string, reason: string, createdBy: { name: string } }[] }

const props = defineProps<{ projectId: string, currency: string }>()
const emit = defineEmits<{ changed: [] }>()
const { t, locale } = useI18n()
const { money } = useFormat()
const toasts = useToasts()
const tz = useTz()
const base = `/api/v1/projects/${props.projectId}/hour-bank`
const { data, refresh, error } = await useFetch<Terms>(base)
const label = (m: string) => formatMonth(m, locale.value)
const form = reactive({ validFrom: todayInTz(tz.value).slice(0, 7), hours: '', fee: '', reason: '' })
// Unsaved: compared with a copy of the form as it opened (or after a confirmed save), every field included.
const blank = () => JSON.stringify(form)
let formInitial = blank()
const end = ref('')
// The end month follows the server only while untouched, or after a confirmed save: an error never resets it.
const endBase = ref('')
watch(data, (d) => {
  const now = d?.endMonth ?? ''
  if (end.value === endBase.value) end.value = now
  endBase.value = now
}, { immediate: true })
useUnsavedForm(() => JSON.stringify(form) !== formInitial || end.value !== endBase.value)

async function save() {
  try {
    await $fetch(`${base}/terms` as string, {
      method: 'POST', headers: { 'Idempotency-Key': newKey() },
      body: { validFrom: form.validFrom, includedMinutes: Math.round(Number(form.hours.replace(',', '.')) * 60), monthlyFee: toApiAmount(form.fee), reason: form.reason },
    })
    toasts.success(t('common.saved'))
    Object.assign(form, { hours: '', fee: '', reason: '' })
    formInitial = blank()
    emit('changed')
  }
  catch (e) { toasts.error(e) }
  await refresh()
}
async function saveEnd() {
  try {
    await $fetch(base as string, { method: 'PATCH', body: { endMonth: end.value || null, version: data.value!.version } })
    endBase.value = end.value // confirmed: the next reload brings the same value
    toasts.success(t('common.saved'))
    emit('changed')
  }
  catch (e) { toasts.error(e) }
  await refresh()
}
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="hour-bank-terms-title">
    <div class="card-body gap-3">
      <h2 id="hour-bank-terms-title" class="card-title">{{ t('hourBank.terms') }}</h2>
      <LoadError v-if="error" compact @retry="refresh()" />
      <p v-else-if="!data?.terms.length" class="text-sm muted">{{ t('hourBank.noTerms') }}</p>
      <ul v-else class="rows">
        <li v-for="x in data.terms" :key="x.id" class="py-1 flex flex-wrap gap-x-3 text-sm">
          <span class="font-semibold">{{ t('hourBank.since', { month: label(x.validFrom) }) }}</span>
          <span class="num">{{ t('hourBank.perMonth', { hours: formatDuration(x.includedMinutes * 60) }) }}</span>
          <span v-if="x.monthlyFee" class="num">{{ money(x.monthlyFee, currency) }}</span>
          <span class="muted flex-1 min-w-40">{{ x.reason }} · {{ x.createdBy.name }}</span>
        </li>
      </ul>
      <form class="flex flex-wrap gap-2 items-end border-t border-(--edge) pt-3" @submit.prevent="save">
        <label class="form-control"><span class="label">{{ t('hourBank.from') }}</span><input v-model="form.validFrom" required type="month" class="input input-sm"></label>
        <label class="form-control"><span class="label">{{ t('hourBank.hoursPerMonth') }}</span><input v-model="form.hours" required inputmode="decimal" pattern="^\d{1,3}([.,]\d{1,2})?$" class="input input-sm w-24"></label>
        <label class="form-control"><span class="label">{{ t('hourBank.feePerMonth', { currency }) }}</span><input v-model="form.fee" required inputmode="decimal" :pattern="AMOUNT_PATTERN" class="input input-sm w-28"></label>
        <label class="form-control flex-1 min-w-48"><span class="label">{{ t('monthClose.detail.reason') }}</span><input v-model="form.reason" required maxlength="500" class="input input-sm w-full"></label>
        <button class="btn btn-sm">{{ t('hourBank.saveTerms') }}</button>
      </form>
      <p class="text-meta muted">{{ t('hourBank.termsHelp') }}</p>
      <form class="flex flex-wrap gap-2 items-end" @submit.prevent="saveEnd">
        <label class="form-control"><span class="label">{{ t('hourBank.end') }} ({{ t('common.optional') }})</span><input v-model="end" type="month" class="input input-sm"></label>
        <button class="btn btn-sm" :disabled="(end || null) === (data?.endMonth ?? null)">{{ t('common.save') }}</button>
      </form>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { recurringFields } from '~/utils/recurring-invoices'

const props = defineProps<{ entityId: string, currency: string, startOn: string, editing?: boolean }>()
const fields = defineModel<ReturnType<typeof recurringFields>>({ required: true })
const { t, locale } = useI18n()
const invalidAmount = computed(() => !!fields.value.amount && (!AMOUNT_RE.test(fields.value.amount) || !/[1-9]/.test(fields.value.amount)))
const invalidCount = computed(() => !Number.isInteger(fields.value.count) || fields.value.count < 1 || fields.value.count > 1000)
const invalidEnd = computed(() => !fields.value.endOn || fields.value.endOn < props.startOn || fields.value.endOn > '2200-12-31')
const rates = useFetch<{ id: string, name: string, percent: string, active: boolean }[]>(() => `/api/v1/legal-entities/${props.entityId}/tax-rates`, { default: () => [], immediate: !!props.entityId })
const reasons = useFetch<{ id: string, label: string, active: boolean }[]>(() => `/api/v1/legal-entities/${props.entityId}/tax-exemptions`, { default: () => [], immediate: !!props.entityId })
const failed = computed(() => !!rates.error.value || !!reasons.error.value)
const options = computed(() => [
  ...rates.data.value.filter(r => r.active).map(r => ({ value: `rate:${r.id}`, name: `${r.name} · ${formatPercent(r.percent, locale.value)}` })),
  ...reasons.data.value.filter(r => r.active).map(r => ({ value: `exempt:${r.id}`, name: t('accounting.document.exemptShort', { name: r.label }) })),
])
function retry() { void rates.refresh(); void reasons.refresh() }
</script>

<template>
  <div class="grid gap-3 @md:grid-cols-2">
    <label class="form-control min-w-0">
      <span class="label">{{ t('recurringInvoices.amount') }}<span v-if="currency"> · {{ currency }}</span></span>
      <input v-model="fields.amount" required inputmode="decimal" maxlength="15" :pattern="AMOUNT_PATTERN" class="input input-sm num w-full" autocomplete="off" :aria-invalid="invalidAmount" :aria-describedby="invalidAmount ? 'fee-error' : undefined">
      <span v-if="invalidAmount" id="fee-error" class="text-meta text-error">{{ t('recurringInvoices.invalidAmount') }}</span>
    </label>
    <label class="form-control min-w-0">
      <span class="label">{{ t('accounting.document.tax') }}</span>
      <select v-model="fields.tax" class="select select-sm w-full" :disabled="!entityId || failed">
        <option v-if="!editing" :value="undefined">{{ t('recurringInvoices.defaultTax') }}</option>
        <option v-if="editing && !fields.tax" value="" disabled>{{ t('accounting.document.taxPick') }}</option>
        <option v-if="fields.tax && !options.some(o => o.value === fields.tax)" :value="fields.tax" disabled>{{ t('accounting.document.taxSaved') }}</option>
        <option v-for="o in options" :key="o.value" :value="o.value">{{ o.name }}</option>
      </select>
    </label>
    <LoadError v-if="failed" class="col-span-full" compact @retry="retry" />
    <label class="form-control min-w-0" :class="fields.until === 'open' && 'col-span-full'">
      <span class="label">{{ t('recurringInvoices.duration') }}</span>
      <select v-model="fields.until" class="select select-sm w-full">
        <option v-for="k in ['open', 'date', 'count']" :key="k" :value="k">{{ t(`recurringInvoices.until.${k}`) }}</option>
      </select>
    </label>
    <label v-if="fields.until === 'date'" class="form-control min-w-0">
      <span class="label">{{ t('recurringInvoices.end') }}</span>
      <input v-model="fields.endOn" class="input input-sm w-full min-w-0" required type="date" :min="startOn" max="2200-12-31" :aria-invalid="invalidEnd" :aria-describedby="invalidEnd ? 'term-error' : undefined">
      <span v-if="invalidEnd" id="term-error" class="text-meta text-error">{{ t('recurringInvoices.invalidEnd') }}</span>
    </label>
    <label v-if="fields.until === 'count'" class="form-control min-w-0">
      <span class="label">{{ t('recurringInvoices.count') }}</span>
      <input v-model.number="fields.count" type="number" required min="1" max="1000" class="input input-sm w-full num" :aria-invalid="invalidCount" :aria-describedby="invalidCount ? 'count-error' : undefined">
      <span v-if="invalidCount" id="count-error" class="text-meta text-error">{{ t('recurringInvoices.invalidCount') }}</span>
    </label>
  </div>
</template>

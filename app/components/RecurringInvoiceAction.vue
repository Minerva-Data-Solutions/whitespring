<script setup lang="ts">
import type { DocumentTotals } from '~/utils/documents'
import { recurringFields, recurringTerm, type RecurringInvoice } from '~/utils/recurring-invoices'

const props = defineProps<{
  contract: RecurringInvoice
  taxLabel: string
  panel: 'authorize' | 'update' | 'extra'
  submit: (body: Record<string, unknown>) => Promise<void>
  busy: boolean
  blocked: boolean
}>()
const emit = defineEmits<{ close: [] }>()
const { t, locale } = useI18n()
const { money, day } = useFormat()
const mode = ref(props.contract.mode)
const accepted = ref(false)
const fields = ref(recurringFields(props.contract))
const extra = reactive({ description: props.contract.extra?.description ?? '', amount: props.contract.extra?.amount.replace('.', ',') ?? '' })
const title = ref<HTMLElement>()
const discard = useDiscard()
const snapshot = () => JSON.stringify([mode.value, accepted.value, fields.value, extra])
const initial = snapshot()
useUnsavedForm(() => snapshot() !== initial)
async function close() {
  if (!props.busy && await discard(snapshot() !== initial)) emit('close')
}
const conflict = ref(false)
const reviewed = ref(false)
const warning = ref<HTMLElement>()
const unavailable = computed(() => props.contract.status !== 'active'
  && !(props.contract.status === 'paused' && props.panel !== 'extra')
  && !(props.contract.canExtend && props.panel === 'update'))
onMounted(() => title.value?.focus())
const canIssue = computed(() => !!(props.contract.taxRateId || props.contract.taxExemptionId))
const canSend = computed(() => canIssue.value && !!props.contract.recipient && props.contract.mailAvailable)
// The ordinary invoice calculator supplies the actual tax and gross for the next period, even when the
// first instalment is prorated. A stale tax or a failed calculation never prevents revocation.
const totals = ref<DocumentTotals>()
const problem = ref('')
const message = useErrorMessage()
async function calculate() {
  const c = props.contract
  totals.value = undefined
  problem.value = ''
  const first = c.upcoming[0]
  if (props.panel !== 'authorize' || !canIssue.value || !first) return
  const line = (description: string, unitPrice: string) => ({ description, unitPrice, quantity: '1', taxRateId: c.taxRateId, taxExemptionId: c.taxExemptionId })
  try {
    const result = await $fetch<DocumentTotals>('/api/v1/accounting/calculate' as string, {
      method: 'POST', body: {
        legalEntityId: c.legalEntityId, clientId: c.clientId, currency: c.currency, issueDate: c.nextOn,
        lines: [line(c.description, first.amount), ...(c.extra ? [line(c.extra.description, c.extra.amount)] : [])],
      },
    })
    if (c === props.contract) totals.value = result
  }
  catch (e) {
    if (c !== props.contract) return
    console.error('[RecurringInvoiceAction] calculate', errorCode(e))
    problem.value = message(e)
  }
}
onMounted(calculate)
watch(() => props.contract, () => {
  conflict.value = true
  accepted.value = false
  reviewed.value = false
  void calculate()
  void nextTick(() => warning.value?.focus())
})
watch(mode, () => { accepted.value = false })
const invalid = computed(() => props.blocked || unavailable.value || (conflict.value && !reviewed.value)
  || (props.panel === 'authorize' && ((mode.value !== 'draft' && !totals.value?.complete) || (mode.value === 'send' && (!accepted.value || !canSend.value)))))
async function save() {
  if (props.busy || invalid.value) return
  if (props.panel === 'update') return props.submit({ action: 'update', ...recurringTerm(fields.value) })
  if (props.panel === 'extra') return props.submit({ action: 'extra', extra: { description: extra.description, amount: toApiAmount(extra.amount) } })
  return props.submit({ action: 'authorize', mode: mode.value, ...(mode.value === 'send' ? { email: props.contract.recipient } : {}) })
}
</script>

<template>
  <form v-submit="save" class="flex flex-col gap-4 bg-base-200 rounded-box p-4 text-sm" :class="panel !== 'authorize' && '@container'" @keydown.esc.stop.prevent="close">
    <h3 ref="title" tabindex="-1" class="font-bold scroll-mt-20">{{ contract.canExtend ? t('recurringInvoices.extend') : t(`recurringInvoices.action.${panel}`) }}</h3>
    <div v-if="conflict" ref="warning" tabindex="-1" role="alert" class="flex flex-col gap-2 rounded-field bg-[var(--tone-sand)] p-3 scroll-mt-20">
      <strong>{{ t('recurringInvoices.editConflict') }}</strong>
      <p v-if="unavailable">{{ t('recurringInvoices.unavailable') }}</p>
      <template v-else>
        <p>{{ t('recurringInvoices.current') }} · {{ money(contract.amount, contract.currency) }} · {{ contract.count ? t('recurringInvoices.periods', { n: contract.count }, contract.count) : contract.endOn ? t('recurringInvoices.untilDate', { date: day(contract.endOn) }) : t('recurringInvoices.until.open') }} · {{ t(`recurringInvoices.mode.${contract.mode}`) }}</p>
        <p class="[overflow-wrap:anywhere]">{{ t('accounting.document.tax') }} · {{ taxLabel }}</p>
        <p v-if="contract.extra" class="[overflow-wrap:anywhere]">{{ t('recurringInvoices.extra', { date: day(contract.nextOn) }) }} · {{ contract.extra.description }} · {{ money(contract.extra.amount, contract.currency) }}</p>
      </template>
    </div>
    <template v-if="panel === 'authorize'">
      <fieldset class="flex flex-col gap-1">
        <legend class="sr-only">{{ t('recurringInvoices.action.authorize') }}</legend>
        <label v-for="option in ['draft', 'issue', 'send']" :key="option" class="flex gap-3 rounded-field border p-2" :class="mode === option ? 'bg-base-100 border-(--edge)' : 'border-transparent'">
          <input v-model="mode" class="radio radio-sm shrink-0" name="automation" type="radio" :value="option" :disabled="(option === 'issue' && !canIssue) || (option === 'send' && !canSend)">
          <span>
            <span class="font-semibold block">{{ t(`recurringInvoices.mode.${option}`) }}</span>
            <span class="text-meta muted block">{{ t(`recurringInvoices.modeHelp.${option}`) }}</span>
          </span>
        </label>
      </fieldset>
      <p v-if="!canIssue" class="text-sm">{{ t('recurringInvoices.noTax') }}</p>
      <p v-else-if="!canSend" class="text-sm">{{ t(contract.recipient ? 'recurringInvoices.noEmail' : 'recurringInvoices.noRecipient') }}</p>
      <div v-if="contract.upcoming.length" class="@3xl:hidden border-t border-(--line) pt-3">
        <h4 class="font-semibold mb-2">{{ t('recurringInvoices.mobileSchedule') }}</h4>
        <RecurringInvoiceSchedule :preview="contract" current compact />
      </div>
      <div v-if="mode !== 'draft'" class="border-t border-(--line) pt-3 flex flex-col gap-3">
        <p class="break-words">{{ t('recurringInvoices.authority', { client: contract.clientName, amount: money(contract.amount, contract.currency), date: day(contract.nextOn) }) }}</p>
        <LoadError v-if="problem" compact :text="problem" @retry="calculate" />
        <dl v-else-if="totals" class="flex flex-col gap-1">
          <div class="flex flex-wrap gap-x-2 justify-between">
            <dt class="muted">{{ t('recurringInvoices.amount') }}</dt>
            <dd class="num">{{ money(contract.upcoming[0]?.amount, contract.currency) }}</dd>
          </div>
          <div v-if="contract.extra" class="flex flex-wrap gap-x-2 justify-between">
            <dt class="muted">{{ t('recurringInvoices.extraAmountLabel') }}</dt>
            <dd class="num">{{ money(contract.extra.amount, contract.currency) }}</dd>
          </div>
          <div v-for="(tax, i) in totals.taxGroups" :key="i" class="flex flex-wrap gap-x-2 justify-between">
            <dt class="muted break-words">{{ tax.name }} {{ tax.percent !== null ? formatPercent(tax.percent, locale) : '' }}</dt>
            <dd class="num">{{ money(tax.tax, contract.currency) }}</dd>
          </div>
          <div class="flex flex-wrap gap-x-2 justify-between font-semibold">
            <dt>{{ t('recurringInvoices.nextTotal') }}</dt>
            <dd class="num">{{ money(totals.total, contract.currency) }}</dd>
          </div>
        </dl>
        <p v-else role="status">{{ t('accounting.document.calculating') }}</p>
        <p v-if="totals?.complete && contract.nextOn" role="status" class="rounded-field p-2.5 text-sm font-semibold"
          :class="contract.nextReview || contract.status === 'paused' ? 'bg-[var(--tone-sand)]' : 'bg-[var(--tone-sage)]'">
          {{ t(`recurringInvoices.afterApproval.${contract.status === 'paused' ? 'paused' : contract.nextReview ?? mode}`, { date: day(contract.nextOn) }) }}
        </p>
        <label v-if="mode === 'send' && canSend" class="flex gap-3 items-start cursor-pointer">
          <input v-model="accepted" type="checkbox" required class="checkbox checkbox-sm shrink-0">
          <span class="min-w-0">{{ t('recurringInvoices.consent') }} <strong class="[overflow-wrap:anywhere]">{{ contract.recipient }}</strong></span>
        </label>
        <p v-if="!contract.nextReview" class="text-meta muted">{{ t('recurringInvoices.manualExceptions') }}</p>
      </div>
      <p v-else class="text-meta muted">{{ t('recurringInvoices.withdraw') }}</p>
    </template>
    <template v-else-if="panel === 'update'">
      <RecurringInvoiceTerms v-model="fields" :entity-id="contract.legalEntityId" :currency="contract.currency" :start-on="contract.startOn" editing />
      <p>{{ t(contract.canExtend ? 'recurringInvoices.extendHelp' : 'recurringInvoices.updateHelp') }}</p>
    </template>
    <template v-else>
      <div class="grid gap-3 @md:grid-cols-[minmax(0,1fr)_10rem]">
        <label class="form-control min-w-0">
          <span class="label">{{ t('recurringInvoices.extraConcept') }}</span>
          <input v-model="extra.description" required maxlength="500" class="input input-sm w-full">
        </label>
        <label class="form-control min-w-0">
          <span class="label">{{ t('recurringInvoices.extraAmount') }} · {{ contract.currency }}</span>
          <input v-model="extra.amount" required :pattern="AMOUNT_PATTERN" maxlength="15" inputmode="decimal" class="input input-sm w-full num">
        </label>
      </div>
      <p>{{ t('recurringInvoices.extraHelp', { date: day(contract.nextOn) }) }}</p>
    </template>
    <label v-if="conflict && !unavailable" class="flex gap-3 items-start cursor-pointer">
      <input v-model="reviewed" type="checkbox" required class="checkbox checkbox-sm shrink-0">
      <span>{{ t('recurringInvoices.reviewed') }}</span>
    </label>
    <div class="flex flex-wrap gap-2">
      <button class="btn btn-primary btn-sm" :disabled="busy || invalid">{{ panel === 'authorize' ? t(`recurringInvoices.authorize.${mode}`) : t('common.save') }}</button>
      <button type="button" class="btn btn-sm btn-ghost" :disabled="busy" @click="close">{{ t('common.cancel') }}</button>
    </div>
  </form>
</template>

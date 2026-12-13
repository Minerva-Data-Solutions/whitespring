<script setup lang="ts">
import { recurringFields, recurringTerm, type RecurringEntity, type RecurringPreview } from '~/utils/recurring-invoices'

const props = defineProps<{ clientId: string, client: { id: string, name: string } | null, entityId: string, entities: RecurringEntity[] }>()
const emit = defineEmits<{ cancel: [], created: [id: string] }>()
const { t, locale } = useI18n()
const message = useErrorMessage()
const toasts = useToasts()
const tz = useTz()
const form = ref<HTMLFormElement>()
const clientId = ref(props.clientId)
const legalEntityId = ref(props.entities.find(e => e.id === props.entityId)?.id ?? (props.entities.length === 1 ? props.entities[0]!.id : ''))
const entity = computed(() => props.entities.find(e => e.id === legalEntityId.value))
const fields = ref(recurringFields())
const contract = reactive({
  description: '', startOn: todayInTz(tz.value), unit: 'month', every: 1, alignment: 'anniversary', timing: 'advance',
})
const invalidEvery = computed(() => !Number.isInteger(contract.every) || contract.every < 1 || contract.every > 24)
const invalidStart = computed(() => !contract.startOn || contract.startOn < '1900-01-01' || contract.startOn > '2200-12-31')
const invalidField = () => form.value?.querySelector<HTMLElement>(':invalid, [aria-invalid="true"]')
watch(legalEntityId, () => { fields.value.tax = undefined })
watch(() => contract.unit, unit => { if (unit === 'week') contract.alignment = 'anniversary' })
const body = computed(() => ({ clientId: clientId.value, legalEntityId: legalEntityId.value, ...contract, ...recurringTerm(fields.value) }))
const preview = ref<RecurringPreview>()
const problem = ref('')
const pending = ref(false)
const busy = ref(false)
const discard = useDiscard()
const snapshot = () => JSON.stringify([clientId.value, legalEntityId.value, contract, fields.value])
const initial = snapshot()
const saved = ref(false)
useUnsavedForm(() => !saved.value && snapshot() !== initial)
async function cancel() {
  if (!busy.value && await discard(snapshot() !== initial)) emit('cancel')
}
const attempt = ref(0)
let key = ''
onMounted(() => form.value?.querySelector<HTMLInputElement>(clientId.value ? '[name="description"]' : '[role="combobox"]')?.focus())

// Discard late previews. Only a response for exactly these fields unlocks saving. A retry of the same
// submission reuses its idempotency key, including when the network lost the first response.
watch([body, attempt], ([input], _, onCleanup) => {
  preview.value = undefined
  problem.value = ''
  pending.value = false
  key = newKey()
  if (!input.clientId || !input.legalEntityId || !input.description.trim() || !input.amount || !input.startOn) return
  pending.value = true
  const abort = new AbortController()
  const timer = setTimeout(async () => {
    try {
      if (invalidField()) return
      const data = await $fetch<RecurringPreview>('/api/v1/recurring-invoices/preview' as string, { method: 'POST', body: input, signal: abort.signal })
      if (!abort.signal.aborted) preview.value = data
    }
    catch (e) {
      if (abort.signal.aborted) return
      console.error('[RecurringInvoiceCreate] preview', errorCode(e))
      problem.value = message(e)
    }
    finally { if (!abort.signal.aborted) pending.value = false }
  }, 280)
  onCleanup(() => { clearTimeout(timer); abort.abort() })
}, { flush: 'post' })

async function save() {
  if (!preview.value || busy.value) return
  busy.value = true
  try {
    const r = await $fetch<{ id: string }>('/api/v1/recurring-invoices' as string, { method: 'POST', body: body.value, headers: { 'Idempotency-Key': key } })
    saved.value = true
    emit('created', r.id)
  }
  catch (e) {
    console.error('[RecurringInvoiceCreate] save', errorCode(e))
    toasts.error(e)
    busy.value = false
  }
}
</script>

<template>
  <form v-submit="save" ref="form" class="grid items-start gap-5 @3xl:grid-cols-[minmax(0,1.45fr)_minmax(19rem,1fr)]" @keydown.esc.stop.prevent="cancel">
    <div class="@container min-w-0 flex flex-col gap-4">
      <div class="grid gap-3 @md:grid-cols-2">
        <SearchPicker v-model="clientId" source="clients" required :label="t('common.client')" :current="client" field-class="min-w-0 w-full" />
        <label class="form-control min-w-0"><span class="label">{{ t('accounting.entity') }}</span>
          <select v-model="legalEntityId" class="select select-sm w-full" required>
            <option value="" disabled>{{ t('accounting.invoices.pickEntity') }}</option>
            <option v-for="e in entities" :key="e.id" :value="e.id">{{ e.name }}</option>
          </select>
        </label>
        <label class="form-control min-w-0 col-span-full"><span class="label">{{ t('recurringInvoices.description') }}</span>
          <input v-model="contract.description" name="description" required maxlength="500" class="input input-sm w-full" :placeholder="t('recurringInvoices.example')">
        </label>
      </div>
      <div class="grid gap-3 @md:grid-cols-2 border-t border-(--line) pt-4">
        <label class="form-control min-w-0"><span class="label">{{ t('recurringInvoices.start') }}</span>
          <input v-model="contract.startOn" type="date" required min="1900-01-01" max="2200-12-31" class="input input-sm w-full min-w-0" :aria-invalid="invalidStart" :aria-describedby="invalidStart ? 'start-error' : undefined">
          <span v-if="invalidStart" id="start-error" class="text-meta text-error">{{ t('recurringInvoices.invalidStart') }}</span>
          <time v-else :datetime="contract.startOn" class="text-meta muted mt-1">{{ formatDayRange(contract.startOn, contract.startOn, locale) }}</time>
        </label>
        <div class="form-control min-w-0">
          <label for="recurring-every" class="label">{{ t('recurringInvoices.every') }}</label>
          <div class="flex gap-2">
            <input id="recurring-every" v-model.number="contract.every" class="input input-sm w-18 num" type="number" min="1" max="24" required :aria-invalid="invalidEvery" :aria-describedby="invalidEvery ? 'every-error' : undefined">
            <select v-model="contract.unit" class="select select-sm min-w-0 flex-1" :aria-label="t('recurringInvoices.unit')">
              <option v-for="unit in ['week', 'month']" :key="unit" :value="unit">{{ t(`recurringInvoices.units.${unit}`, contract.every || 1) }}</option>
            </select>
          </div>
          <span v-if="invalidEvery" id="every-error" class="text-meta text-error">{{ t('recurringInvoices.invalidEvery') }}</span>
        </div>
        <label v-if="contract.unit === 'month'" class="form-control min-w-0"><span class="label">{{ t('recurringInvoices.alignment') }}</span>
          <select v-model="contract.alignment" class="select select-sm w-full">
            <option v-for="k in ['anniversary', 'calendar']" :key="k" :value="k">{{ t(`recurringInvoices.align.${k}`) }}</option>
          </select>
        </label>
        <label class="form-control min-w-0" :class="contract.unit === 'week' && 'col-span-full'"><span class="label">{{ t('recurringInvoices.timing') }}</span>
          <select v-model="contract.timing" class="select select-sm w-full">
            <option v-for="k in ['advance', 'arrears']" :key="k" :value="k">{{ t(`recurringInvoices.time.${k}`) }}</option>
          </select>
        </label>
      </div>
      <RecurringInvoiceTerms v-model="fields" class="pt-4 border-t border-(--line)" :entity-id="legalEntityId" :currency="entity?.currency ?? ''" :start-on="contract.startOn" />
    </div>
    <div class="flex flex-col gap-4 rounded-box bg-base-200 p-4">
      <div>
        <h3 class="font-bold flex items-center gap-2"><AppIcon name="week" :size="17" />{{ t('recurringInvoices.upcoming') }}</h3>
        <p class="text-meta muted mt-1">{{ t('recurringInvoices.scheduleHelp') }}</p>
      </div>
      <div aria-live="polite" :aria-busy="pending">
        <RecurringInvoiceSchedule v-if="preview" :preview="preview" />
        <LoadError v-else-if="problem" compact :text="problem" @retry="attempt++" />
        <p v-else class="text-sm muted">{{ pending ? t('accounting.document.calculating') : t('recurringInvoices.ready') }}</p>
      </div>
      <p class="text-sm border-t border-(--line) pt-3">{{ t('recurringInvoices.draftHelp') }}</p>
      <div class="flex flex-wrap gap-2">
        <button v-if="!preview && !pending && !problem" type="button" class="btn btn-sm" @click="invalidField()?.focus()">{{ t('recurringInvoices.checkFields') }}</button>
        <button class="btn btn-primary btn-sm" :disabled="busy || !preview">{{ t('recurringInvoices.create') }}</button>
        <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="cancel">{{ t('common.cancel') }}</button>
      </div>
    </div>
  </form>
</template>

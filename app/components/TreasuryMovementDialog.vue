<script setup lang="ts">
// «Transferència» and «Ajust» of a treasury account (accounting-treasury OR-3). A transfer goes from this account to
// another active account of the same company in the same currency (the server checks it again: 400 invalid_account);
// an adjustment is an entry or an exit with a concept (a bank fee, a contribution, a correction): the sign comes from
// «Sentit», never typed. The day is today by default, never in the future. Both only record what happened.
import { bankOption } from '~/utils/documents'
import { AMOUNT_PATTERN, toApiAmount } from '~/utils/format'

interface Account { id: string, legalEntityId: string, name: string, currency: string }
interface Target { id: string, name: string, iban: string | null, currency: string, active: boolean }
const props = defineProps<{ account: Account }>()
const emit = defineEmits<{ saved: [] }>()

const { t } = useI18n()
const toasts = useToasts()
const message = useErrorMessage()
const tz = useTz()

const dialog = ref<HTMLDialogElement>()
const form = reactive({ open: false, kind: 'transfer' as 'transfer' | 'adjustment', toAccountId: '', direction: 'out' as 'in' | 'out', movedOn: '', amount: '', concept: '', busy: false })
const error = ref('')
const targets = ref<Target[]>([])
const targetsState = ref<'loading' | 'ready' | 'error'>('loading')
let returnTo: HTMLElement | null = null

defineExpose({ open })
async function open(kind: 'transfer' | 'adjustment', from?: HTMLElement) {
  returnTo = from ?? null
  error.value = ''
  Object.assign(form, { open: true, kind, toAccountId: '', direction: 'out', movedOn: todayInTz(tz.value), amount: '', concept: '', busy: false })
  void nextTick(() => dialog.value?.showModal())
  if (kind === 'transfer') await loadTargets()
}
async function loadTargets() {
  targetsState.value = 'loading'
  try {
    const all = await $fetch<Target[]>(`/api/v1/legal-entities/${props.account.legalEntityId}/bank-accounts` as string, { query: { active: 'true' } })
    targets.value = all.filter(a => a.id !== props.account.id && a.currency === props.account.currency)
    form.toAccountId = targets.value[0]?.id ?? ''
    targetsState.value = 'ready'
  }
  catch { targetsState.value = 'error' }
}
function closed() {
  form.open = false
  returnTo?.focus()
}

async function save() {
  if (form.busy) return
  form.busy = true
  error.value = ''
  try {
    const amount = toApiAmount(form.amount)
    const body = form.kind === 'transfer'
      ? { kind: 'transfer', accountId: props.account.id, toAccountId: form.toAccountId, movedOn: form.movedOn || undefined, amount, concept: form.concept.trim() || null }
      : { kind: 'adjustment', accountId: props.account.id, movedOn: form.movedOn || undefined, amount: form.direction === 'out' ? `-${amount}` : amount, concept: form.concept.trim() }
    await $fetch<unknown>(`/api/v1/legal-entities/${props.account.legalEntityId}/treasury-movements` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body })
    dialog.value?.close()
    toasts.success(t('accounting.account.dialog.saved'))
    emit('saved')
  }
  catch (e) { error.value = message(e) }
  finally { form.busy = false }
}
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="modal" aria-labelledby="treasury-move-title" @close="closed">
      <form v-if="form.open" class="modal-box max-w-md flex flex-col gap-4" v-submit="save">
        <div>
          <h2 id="treasury-move-title" class="section-title">{{ t(form.kind === 'transfer' ? 'accounting.account.dialog.transferTitle' : 'accounting.account.dialog.adjustmentTitle', { name: account.name }) }}</h2>
          <p class="text-meta muted mt-1">{{ t('accounting.account.dialog.transferHelp') }}</p>
        </div>
        <div v-if="form.kind === 'transfer'" class="flex flex-col gap-1.5">
          <label class="form-control"><span class="label">{{ t('accounting.account.dialog.toAccount') }}</span>
            <select v-model="form.toAccountId" required class="select select-sm w-full" :aria-busy="targetsState === 'loading' || undefined" :disabled="targetsState !== 'ready' || !targets.length">
              <option v-if="targetsState === 'loading'" value="">{{ t('app.loading') }}</option>
              <option v-for="a in targets" :key="a.id" :value="a.id">{{ bankOption(a) }}</option>
            </select>
          </label>
          <p v-if="targetsState === 'ready' && !targets.length" class="text-sm" role="status">{{ t('accounting.account.dialog.noTargets', { currency: account.currency }) }}</p>
          <LoadError v-if="targetsState === 'error'" compact :text="t('accounting.account.dialog.targetsFailed')" @retry="loadTargets" />
        </div>
        <fieldset v-else class="flex flex-col gap-1.5">
          <legend class="label mb-1">{{ t('accounting.account.dialog.direction') }}</legend>
          <label class="flex items-center gap-2 text-sm"><input v-model="form.direction" type="radio" value="out" class="radio radio-sm">{{ t('accounting.account.dialog.directionOut') }}</label>
          <label class="flex items-center gap-2 text-sm"><input v-model="form.direction" type="radio" value="in" class="radio radio-sm">{{ t('accounting.account.dialog.directionIn') }}</label>
        </fieldset>
        <div class="grid grid-cols-2 gap-3">
          <label class="form-control"><span class="label">{{ t('accounting.account.dialog.movedOn') }}</span>
            <input v-model="form.movedOn" type="date" required :max="todayInTz(tz)" class="input input-sm w-full">
          </label>
          <label class="form-control"><span class="label">{{ t('accounting.account.dialog.amount', { currency: account.currency }) }}</span>
            <input v-model="form.amount" required inputmode="decimal" :pattern="AMOUNT_PATTERN" class="input input-sm w-full num">
          </label>
        </div>
        <label class="form-control"><span class="label">{{ t('accounting.account.dialog.concept') }} <span v-if="form.kind === 'transfer'" class="font-normal muted">({{ t('common.optional') }})</span></span>
          <input v-model="form.concept" :required="form.kind === 'adjustment'" maxlength="200" class="input input-sm w-full" :aria-describedby="form.kind === 'adjustment' ? 'treasury-move-concept-help' : undefined">
        </label>
        <p v-if="form.kind === 'adjustment'" id="treasury-move-concept-help" class="text-meta muted -mt-2">{{ t('accounting.account.dialog.conceptHelp') }}</p>
        <p v-if="error" role="alert" class="text-sm text-error font-semibold">{{ error }}</p>
        <div class="modal-action mt-1">
          <button type="button" class="btn btn-sm" @click="dialog?.close()">{{ t('common.cancel') }}</button>
          <button class="btn btn-primary btn-sm" :disabled="form.busy || (form.kind === 'transfer' && !form.toAccountId)" :aria-busy="form.busy || undefined">{{ t('accounting.account.dialog.save') }}</button>
        </div>
      </form>
      <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
    </dialog>
  </Teleport>
</template>

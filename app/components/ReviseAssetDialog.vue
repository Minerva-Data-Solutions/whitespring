<script setup lang="ts">
// «Revisa la vida útil» (accounting-assets OR-5): from a month on, a new total life (counted from the start of use) and/or
// residual value, with a reason. What was depreciated before that month stays. The month starts at the earliest one the
// server accepts (after the start or opening month, the last revision and the company's closed period) or this month;
// the life and residual start at the ones in force and only what changed is sent. The server checks everything and
// answers the asset with its new schedule (and a `life_out_of_range` warning, which the page shows).
import { fiscalClosed, firstRevisionMonth, type Asset, type AssetSaved } from '~/utils/assets'

const props = defineProps<{ asset: Asset }>()
const emit = defineEmits<{ saved: [asset: AssetSaved] }>()

const { t, locale } = useI18n()
const { money } = useFormat()
const message = useErrorMessage()
const tz = useTz()

const dialog = ref<HTMLDialogElement>()
const form = reactive({ open: false, effectiveMonth: '', lifeMonths: '', residualValue: '', reason: '', busy: false })
const error = ref('')
const minMonth = computed(() => firstRevisionMonth(props.asset))

defineExpose({ open })
function open() {
  const a = props.asset
  const thisMonth = todayInTz(tz.value).slice(0, 7)
  error.value = ''
  Object.assign(form, { open: true, effectiveMonth: thisMonth > minMonth.value ? thisMonth : minMonth.value, lifeMonths: String(a.currentLifeMonths), residualValue: a.currentResidualValue, reason: '', busy: false })
  void nextTick(() => dialog.value?.showModal())
}

async function save() {
  const a = props.asset
  const life = Number(form.lifeMonths)
  const residual = toApiAmount(form.residualValue) || '0'
  const body: Record<string, unknown> = { effectiveMonth: form.effectiveMonth, reason: form.reason.trim(), version: a.version }
  if (life !== a.currentLifeMonths) body.lifeMonths = life
  if (Number(residual) !== Number(a.currentResidualValue)) body.residualValue = residual
  if (body.lifeMonths === undefined && body.residualValue === undefined) {
    error.value = t('accounting.assets.revise.nothing')
    return
  }
  form.busy = true
  error.value = ''
  try {
    const saved = await $fetch<AssetSaved>(`/api/v1/assets/${a.id}/revisions` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body })
    dialog.value?.close()
    emit('saved', saved)
  }
  catch (e) { error.value = message(e) }
  finally { form.busy = false }
}
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="modal" aria-labelledby="revise-asset-title" @close="form.open = false">
      <form v-if="form.open" class="modal-box max-w-md flex flex-col gap-4" v-submit="save">
        <div>
          <h2 id="revise-asset-title" class="section-title">{{ t('accounting.assets.revise.title') }}</h2>
          <p class="text-sm muted mt-1">{{ t(fiscalClosed(asset) ? 'accounting.assets.revise.helpClosed' : 'accounting.assets.revise.help') }}</p>
        </div>
        <label class="form-control"><span class="label">{{ t('accounting.assets.revise.month') }}</span>
          <input v-model="form.effectiveMonth" type="month" required :min="minMonth" pattern="\d{4}-\d{2}" placeholder="AAAA-MM" class="input input-sm w-full" aria-describedby="revise-month-help">
          <span id="revise-month-help" class="text-meta muted">{{ t('accounting.assets.revise.monthHelp', { month: formatMonth(minMonth, locale) }) }}</span>
        </label>
        <div class="grid grid-cols-2 gap-3 items-start">
          <label class="form-control"><span class="label">{{ t('accounting.assets.revise.life') }}</span>
            <input v-model="form.lifeMonths" required inputmode="numeric" pattern="\d{1,4}" maxlength="4" class="input input-sm w-full num" aria-describedby="revise-life-help">
            <span id="revise-life-help" class="text-meta muted">{{ t('accounting.assets.revise.lifeHelp', { months: asset.currentLifeMonths }) }}</span>
          </label>
          <label class="form-control"><span class="label">{{ t('accounting.assets.revise.residual', { currency: asset.currency }) }}</span>
            <input v-model="form.residualValue" inputmode="decimal" :pattern="AMOUNT_PATTERN" placeholder="0" class="input input-sm w-full num" aria-describedby="revise-residual-help">
            <span id="revise-residual-help" class="text-meta muted">{{ t('accounting.assets.revise.residualHelp', { amount: money(asset.currentResidualValue, asset.currency) }) }}</span>
          </label>
        </div>
        <label class="form-control"><span class="label">{{ t('accounting.assets.revise.reason') }}</span>
          <textarea v-model="form.reason" required maxlength="500" rows="2" class="textarea textarea-sm w-full" :placeholder="t('accounting.assets.revise.reasonPlaceholder')" />
        </label>
        <p v-if="error" role="alert" class="text-sm text-error font-semibold">{{ error }}</p>
        <div class="modal-action mt-1">
          <button type="button" class="btn btn-sm" @click="dialog?.close()">{{ t('common.cancel') }}</button>
          <button class="btn btn-primary btn-sm" :disabled="form.busy" :aria-busy="form.busy || undefined">{{ t('accounting.assets.revise.submit') }}</button>
        </div>
      </form>
      <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
    </dialog>
  </Teleport>
</template>

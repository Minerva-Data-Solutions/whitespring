<script setup lang="ts">
// «Revisa la vida útil» (accounting-assets OR-5): from a month on, a new total life (counted from the start of use) and/or
// residual value, with a reason. What was depreciated before that month stays. The month starts at the earliest one the
// server accepts (after the start or opening month, the last revision and the company's closed period) or this month;
// the life and residual start at the ones in force and only what changed is sent. The server checks everything and
// answers the asset with its new schedule (and a `life_out_of_range` warning, which the page shows). Before that, while
// the person types, the same POST with `preview: true` (debounced, no reason needed; an older answer is dropped) says
// what the revision would change: the quota of that month and the last month, now and after, and a life out of range.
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

/** What changes (only those fields are sent), or null when nothing does. */
function changes() {
  const a = props.asset
  const life = Number(form.lifeMonths)
  const residual = toApiAmount(form.residualValue) || '0'
  const body: Record<string, unknown> = { effectiveMonth: form.effectiveMonth, version: a.version }
  if (life !== a.currentLifeMonths) body.lifeMonths = life
  if (Number(residual) !== Number(a.currentResidualValue)) body.residualValue = residual
  return body.lifeMonths === undefined && body.residualValue === undefined ? null : body
}

// ---- what it would change (POST …/revisions with `preview`; writes nothing)
const preview = shallowRef<AssetSaved | null>(null)
const previewState = ref<'idle' | 'pending' | 'invalid' | 'error'>('invalid')
const previewError = ref('')
let previewTimer: ReturnType<typeof setTimeout> | undefined
let previewSeq = 0
function askPreview() {
  clearTimeout(previewTimer)
  const seq = ++previewSeq
  const life = Number(form.lifeMonths)
  const body = form.open && /^\d{4}-\d{2}$/.test(form.effectiveMonth) && form.effectiveMonth >= minMonth.value && /^\d{1,4}$/.test(form.lifeMonths) && life >= 1 && life <= 1200
    && (!form.residualValue.trim() || AMOUNT_RE.test(form.residualValue.trim())) ? changes() : null
  if (!body) {
    preview.value = null
    previewState.value = 'invalid'
    return
  }
  previewState.value = 'pending'
  previewTimer = setTimeout(async () => {
    try {
      const r = await $fetch<AssetSaved>(`/api/v1/assets/${props.asset.id}/revisions` as string, { method: 'POST', body: { ...body, preview: true } })
      if (seq !== previewSeq) return
      preview.value = r
      previewState.value = 'idle'
    }
    catch (e) {
      if (seq !== previewSeq) return
      preview.value = null
      previewError.value = message(e)
      previewState.value = 'error'
    }
  }, 250)
}
watch(() => [form.open, form.effectiveMonth, form.lifeMonths, form.residualValue], askPreview)
onBeforeUnmount(() => clearTimeout(previewTimer))
const quotaIn = (a: Asset, month: string) => a.schedule.find(r => r.month === month)?.quota ?? '0.00'
const monthText = (m: string | null) => (m ? formatMonth(m, locale.value) : '—')
const warning = computed(() => {
  const w = preview.value?.warnings[0]
  if (!w) return ''
  if (w.minYears != null && w.maxYears != null) return t('accounting.assets.rangeWarning', { min: w.minYears, max: w.maxYears })
  return w.minYears != null ? t('accounting.assets.rangeWarningMin', { min: w.minYears }) : t('accounting.assets.rangeWarningMax', { max: w.maxYears })
})

async function save() {
  const a = props.asset
  const changed = changes()
  const body = changed && { ...changed, reason: form.reason.trim() }
  if (!body) {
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
        <section class="rounded-box border-[1.5px] border-base-content p-3 flex flex-col gap-1.5" aria-labelledby="revise-preview-title">
          <div class="flex flex-wrap items-baseline justify-between gap-x-3">
            <h3 id="revise-preview-title" class="text-sm font-semibold">{{ t('accounting.assets.revise.previewTitle') }}</h3>
            <p class="text-meta" :class="previewState === 'error' ? 'text-error font-semibold' : 'muted'" role="status" aria-live="polite">
              <template v-if="previewState === 'pending'">{{ t('accounting.document.calculating') }}</template>
              <template v-else-if="previewState === 'invalid'">{{ t('accounting.assets.revise.previewPending') }}</template>
              <template v-else-if="previewState === 'error'">{{ previewError }}</template>
            </p>
          </div>
          <dl v-if="preview" class="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 text-sm" :aria-busy="previewState === 'pending' || undefined">
            <dt>{{ t('accounting.assets.revise.quotaFrom', { month: monthText(form.effectiveMonth) }) }}</dt>
            <dd class="num text-right"><span class="font-semibold">{{ money(quotaIn(preview, form.effectiveMonth), asset.currency) }}</span> <span class="block text-meta muted">{{ t('accounting.assets.revise.now', { value: money(quotaIn(asset, form.effectiveMonth), asset.currency) }) }}</span></dd>
            <dt>{{ t('accounting.assets.endMonth') }}</dt>
            <dd class="text-right"><span class="font-semibold">{{ monthText(preview.endMonth) }}</span> <span class="block text-meta muted">{{ t('accounting.assets.revise.now', { value: monthText(asset.endMonth) }) }}</span></dd>
          </dl>
          <p v-if="warning" class="text-sm flex gap-1.5"><AppIcon name="warn" :size="16" class="shrink-0 mt-0.5" /><span>{{ warning }}</span></p>
        </section>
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

<script setup lang="ts">
// An asset (accounting-assets OR-3): its inventory number and name on top with its status (as text), today's values
// (accumulated, net book value, this month's quota, the person who has it) and where it comes from (the expense, whose
// receipts are there), then AssetForm with its schedule. «Desa» sends only what changed with the version it was read at;
// `409 stale` (someone saved it meanwhile) reloads it, keeps the edits and says so: «Desa» then applies only them.
// «Arxiva» (an asset entered by mistake) asks for a reason; an archived asset is read only until «Restaura». A disposed
// one keeps its fiscal fields read only. Only with the accounting flag.
// OR-5: «Revisa la vida útil» (ReviseAssetDialog) and «Dona de baixa» (DisposeAssetDialog); the revisions are listed
// under the schedule, and a disposal has its own card (day, kind, proceeds, invoice, net book value and the result as
// a gain or a loss in words) with «Desfés la baixa». OR-6: with the company's period closed, a note says what still
// changes for the asset in its state (none for a disposed or archived one it does not lock: the disposal card says
// when the disposal cannot be undone); when depreciation starts in it the fiscal fields are read only and archiving, restoring or undoing a
// disposal dated in it are not offered (the server refuses them anyway).
// OR-7: «Fitxers» (ReceiptList with `assetId`: the warranty, a photo of the serial number; upload, download and
// withdraw with a confirmation), read only when archived; the purchase receipts are linked on the expense.
import { fiscalClosed, type Asset, type AssetSaved } from '~/utils/assets'

const { t, locale } = useI18n()
const route = useRoute()
const me = useMe()
const toasts = useToasts()
const message = useErrorMessage()
const { day, when, money } = useFormat()
const { confirm } = useConfirm()
if (!me.value?.canManageAccounting) throw createError({ statusCode: 404, statusMessage: 'not_found' })
const id = computed(() => String(route.params.id))
const { data: asset, error, refresh } = await useFetch<Asset>(() => `/api/v1/assets/${id.value}` as string)
const title = computed(() => (asset.value ? `${asset.value.inventoryNumber} · ${asset.value.name}` : t('accounting.assets.title')))
useHead({ title: () => title.value })

const dirty = ref(false)
const saving = ref(false)
const saveError = shallowRef<{ code: string, message: string } | null>(null)
const notice = ref('')
const outOfRange = ref(false)
useLeaveGuard(() => dirty.value)

async function save(body: Record<string, unknown>) {
  const a = asset.value
  if (!a) return false
  saving.value = true
  saveError.value = null
  notice.value = ''
  try {
    const saved = await $fetch<AssetSaved>(`/api/v1/assets/${a.id}` as string, { method: 'PATCH', body: { ...body, version: a.version } })
    outOfRange.value = saved.warnings.length > 0
    asset.value = saved
    toasts.success(t('common.saved'))
    return true
  }
  catch (err) {
    const code = errorCode(err)
    if (code === 'stale') {
      try {
        asset.value = await $fetch<Asset>(`/api/v1/assets/${a.id}` as string)
        notice.value = t('accounting.assets.staleReloaded')
      }
      catch (again) { saveError.value = { code: errorCode(again), message: message(again) } }
    }
    else saveError.value = { code, message: message(err) }
    return false
  }
  finally { saving.value = false }
}

// ---- archive (with a reason) and restore
const dialog = ref<HTMLDialogElement>()
const archive = reactive({ open: false, reason: '', busy: false })
/** «Arxiva» or «Restaura» (one at a time): the focus comes back to it when the dialog closes or the state changes. */
const headerAction = ref<HTMLButtonElement>()
const focusAction = () => void nextTick(() => headerAction.value?.focus())
function openArchive() {
  Object.assign(archive, { open: true, reason: '', busy: false })
  void nextTick(() => dialog.value?.showModal())
}
async function doArchive() {
  const a = asset.value
  if (!a || archive.busy) return
  archive.busy = true
  try {
    asset.value = await $fetch<Asset>(`/api/v1/assets/${a.id}/archive` as string, { method: 'POST', body: { version: a.version, reason: archive.reason.trim() } })
    dialog.value?.close()
    toasts.success(t('accounting.assets.archived'))
  }
  catch (err) { toasts.error(err) }
  finally { archive.busy = false }
}
async function restore() {
  const a = asset.value
  if (!a) return
  try {
    asset.value = await $fetch<Asset>(`/api/v1/assets/${a.id}/restore` as string, { method: 'POST', body: { version: a.version } })
    toasts.success(t('accounting.assets.restored'))
    focusAction()
  }
  catch (err) { toasts.error(err) }
}
const m = (v: string | null) => (v == null ? t('accounting.assets.unknownValue') : money(v, asset.value!.currency))

// ---- revisions and disposal (OR-5), the closed period (OR-6)
const reviseDialog = ref<{ open: () => void }>()
const disposeDialog = ref<{ open: () => void }>()
/** «Dona de baixa»: the focus comes back to it once a disposal is undone. */
const disposeAction = ref<HTMLButtonElement>()
const closedFiscal = computed(() => !!asset.value && fiscalClosed(asset.value))
const undoClosed = computed(() => !!asset.value?.disposal && !!asset.value.periodClosedUntil && asset.value.disposal.disposedOn <= asset.value.periodClosedUntil)
/** What the closed period means for this asset in its state; none when it changes nothing still offered. */
const periodNote = computed(() => {
  const a = asset.value
  if (!a?.periodClosedUntil) return ''
  if (a.archivedAt) return closedFiscal.value ? 'accounting.assets.periodClosedArchived' : ''
  if (a.disposal) return closedFiscal.value ? 'accounting.assets.periodClosedDisposed' : ''
  return closedFiscal.value ? 'accounting.assets.periodClosedFiscal' : 'accounting.assets.periodClosed'
})
const fiscalLockedText = computed(() => (asset.value?.disposal ? t('accounting.assets.fiscalLocked') : closedFiscal.value ? t('accounting.assets.fiscalClosed', { date: day(asset.value!.periodClosedUntil!) }) : ''))
function revised(saved: AssetSaved) {
  asset.value = saved
  outOfRange.value = saved.warnings.length > 0
  toasts.success(t('accounting.assets.revise.saved'))
}
function disposed(saved: Asset) {
  asset.value = saved
  toasts.success(t('accounting.assets.dispose.saved'))
  void nextTick(() => document.getElementById('h-asset-disposal')?.focus())
}
async function undispose() {
  const a = asset.value
  if (!a || !await confirm({ title: t('accounting.assets.dispose.undoTitle'), text: t('accounting.assets.dispose.undoText'), confirmLabel: t('accounting.assets.dispose.undo'), danger: true })) return
  try {
    asset.value = await $fetch<Asset>(`/api/v1/assets/${a.id}/disposal` as string, { method: 'DELETE', query: { version: a.version } })
    toasts.success(t('accounting.assets.dispose.undone'))
    void nextTick(() => disposeAction.value?.focus())
  }
  catch (err) { toasts.error(err) }
}
/** «Benefici de 37,50 €», «Pèrdua de 599,19 €» or «Sense resultat»: in words, not only by colour. */
function resultText(r: string | null) {
  if (r == null) return t('accounting.assets.unknownValue')
  if (Number(r) === 0) return t('accounting.assets.disposal.even')
  return t(r.startsWith('-') ? 'accounting.assets.disposal.loss' : 'accounting.assets.disposal.gain', { amount: m(r.replace(/^-/, '')) })
}
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageError v-if="error" :error="error" :back="{ to: '/accounting/expenses?tab=assets', label: t('accounting.assets.backList') }" @retry="refresh()" />
    <template v-else-if="asset">
      <PageHeader stack :title="title" :back="{ to: '/accounting/expenses?tab=assets', label: t('accounting.assets.backList') }">
        <span class="flex flex-wrap items-center gap-2">
          <span>{{ asset.legalEntity.name }} · {{ asset.category.name }}</span>
          <AssetStatusBadge :status="asset.status" />
        </span>
        <template #actions>
          <template v-if="asset.archivedAt">
            <button v-if="!closedFiscal" ref="headerAction" type="button" class="btn btn-sm" @click="restore">{{ t('accounting.assets.restore') }}</button>
          </template>
          <template v-else>
            <template v-if="!asset.disposal">
              <button type="button" class="btn btn-sm" @click="reviseDialog?.open()">{{ t('accounting.assets.revise.action') }}</button>
              <button ref="disposeAction" type="button" class="btn btn-sm" @click="disposeDialog?.open()">{{ t('accounting.assets.dispose.action') }}</button>
            </template>
            <button v-if="!closedFiscal" ref="headerAction" type="button" class="btn btn-sm" @click="openArchive">{{ t('accounting.assets.archive') }}</button>
          </template>
        </template>
      </PageHeader>

      <div v-if="asset.archivedAt" role="status" class="alert">
        <AppIcon name="lock" :size="18" />
        <span>{{ t('accounting.assets.archivedHelp', { when: when(asset.archivedAt), reason: asset.archiveReason ?? '' }) }}</span>
      </div>
      <div v-if="periodNote" role="status" class="alert">
        <AppIcon name="lock" :size="18" />
        <span>{{ t(periodNote, { date: day(asset.periodClosedUntil!) }) }}</span>
      </div>
      <div v-if="notice" role="status" class="alert alert-warning">
        <AppIcon name="warn" :size="18" />
        <span>{{ notice }}</span>
      </div>
      <div v-if="outOfRange" role="status" class="alert alert-warning">
        <AppIcon name="warn" :size="18" />
        <span>{{ t('accounting.assets.savedOutOfRange') }}</span>
      </div>

      <section class="card bg-base-100" aria-labelledby="h-asset-today">
        <div class="card-body gap-3">
          <div>
            <h2 id="h-asset-today" class="section-title">{{ t('accounting.assets.today') }}</h2>
            <p class="text-meta muted mt-1">{{ t(asset.disposal ? 'accounting.assets.todayHelpDisposed' : 'accounting.assets.todayHelp') }}</p>
          </div>
          <dl class="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2 text-sm">
            <div><dt class="text-meta muted">{{ t('accounting.assets.cost') }}</dt><dd class="num">{{ m(asset.cost) }}</dd></div>
            <div><dt class="text-meta muted">{{ t('accounting.assets.accumulated') }}</dt><dd class="num">{{ m(asset.accumulated) }}</dd></div>
            <div><dt class="text-meta muted">{{ t('accounting.assets.netBookValue') }}</dt><dd class="num font-semibold">{{ m(asset.netBookValue) }}</dd></div>
            <div><dt class="text-meta muted">{{ t('accounting.assets.thisMonth') }}</dt><dd class="num">{{ m(asset.currentMonthDepreciation) }}</dd></div>
          </dl>
          <ul class="text-sm flex flex-col gap-1">
            <li>{{ asset.assignedUser ? t('accounting.assets.hasIt', { name: asset.assignedUser.name }) : t('accounting.assets.nobodyHasIt') }}<template v-if="asset.location"> · {{ asset.location }}</template></li>
            <li>{{ t('accounting.assets.lifeLine', { months: asset.currentLifeMonths, from: day(asset.inServiceOn), end: asset.endMonth ? formatMonth(asset.endMonth, locale) : '—' }) }}</li>
            <li v-if="asset.opening">{{ t('accounting.assets.openingLine', { amount: m(asset.opening.accumulated), date: day(asset.opening.asOf) }) }}</li>
            <li v-if="asset.expense">
              {{ t('accounting.assets.fromExpense') }}
              <NuxtLink :to="`/accounting/expenses/${asset.expense.id}`" class="link">{{ [asset.expense.registerNumber, asset.expense.supplierName, day(asset.expense.issueDate)].filter(Boolean).join(' · ') }}</NuxtLink>
              · <NuxtLink :to="`/accounting/expenses/${asset.expense.id}#h-expense-receipts`" class="link">{{ t('accounting.assets.files.receiptsLink') }}</NuxtLink>
            </li>
            <li v-if="asset.investmentGood">{{ asset.regularizationUntil ? t('accounting.assets.investmentUntil', { date: day(asset.regularizationUntil) }) : t('accounting.assets.investmentGood') }}</li>
          </ul>
        </div>
      </section>

      <section v-if="asset.disposal" class="card bg-base-100" aria-labelledby="h-asset-disposal">
        <div class="card-body gap-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 id="h-asset-disposal" class="section-title" tabindex="-1">{{ t('accounting.assets.disposal.title') }}</h2>
            <button v-if="!asset.archivedAt && !undoClosed" type="button" class="btn btn-sm" @click="undispose">{{ t('accounting.assets.dispose.undo') }}</button>
          </div>
          <p class="text-sm">{{ t('accounting.assets.disposal.line', { kind: t(`accounting.assets.dispose.kinds.${asset.disposal.kind}`), date: day(asset.disposal.disposedOn) }) }}</p>
          <dl class="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2 text-sm">
            <div><dt class="text-meta muted">{{ t('accounting.assets.disposal.proceeds') }}</dt><dd class="num">{{ asset.disposal.proceeds ? m(asset.disposal.proceeds) : t('accounting.assets.disposal.noProceeds') }}</dd></div>
            <div><dt class="text-meta muted">{{ t('accounting.assets.disposal.netBookValue') }}</dt><dd class="num">{{ m(asset.disposal.netBookValue) }}</dd></div>
            <div><dt class="text-meta muted">{{ t('accounting.assets.disposal.result') }}</dt><dd class="num font-semibold">{{ resultText(asset.disposal.result) }}</dd></div>
            <div v-if="asset.disposal.invoice">
              <dt class="text-meta muted">{{ t('accounting.assets.disposal.invoice') }}</dt>
              <dd><NuxtLink :to="`/accounting/invoices/${asset.disposal.invoice.id}`" class="link">{{ asset.disposal.invoice.number ?? t('accounting.assets.disposal.invoice') }}</NuxtLink></dd>
            </div>
          </dl>
          <p v-if="asset.disposal.notes" class="text-sm whitespace-pre-line">{{ asset.disposal.notes }}</p>
          <p v-if="undoClosed && !asset.archivedAt" class="text-meta muted">{{ t('accounting.assets.disposal.undoClosed') }}</p>
        </div>
      </section>

      <AssetForm
        :key="asset.id" :asset="asset" :saving="saving" :save-error="saveError" :on-save="save"
        :readonly="!!asset.archivedAt" :fiscal-locked="fiscalLockedText" @dirty="dirty = $event"
      />

      <section v-if="asset.revisions.length" class="card bg-base-100" aria-labelledby="h-asset-revisions">
        <div class="card-body gap-3">
          <h2 id="h-asset-revisions" class="section-title">{{ t('accounting.assets.revisions.title') }}</h2>
          <ol class="flex flex-col gap-2 text-sm">
            <li v-for="r in asset.revisions" :key="r.id" class="flex flex-col">
              <span class="font-semibold">{{ t('accounting.assets.revisions.line', { month: formatMonth(r.effectiveMonth.slice(0, 7), locale), months: r.lifeMonths, residual: m(r.residualValue) }) }}</span>
              <span class="text-meta muted">{{ t('accounting.assets.revisions.reason', { reason: r.reason, when: when(r.createdAt) }) }}</span>
            </li>
          </ol>
        </div>
      </section>

      <ReceiptList :asset-id="asset.id" :readonly="!!asset.archivedAt" />

      <ReviseAssetDialog ref="reviseDialog" :asset="asset" @saved="revised" />
      <DisposeAssetDialog ref="disposeDialog" :asset="asset" @saved="disposed" />

      <Teleport to="body">
        <dialog ref="dialog" class="modal" aria-labelledby="asset-archive-title" @close="archive.open = false; focusAction()">
          <form v-if="archive.open" class="modal-box flex flex-col gap-4" v-submit="doArchive">
            <div>
              <h2 id="asset-archive-title" class="section-title">{{ t('accounting.assets.archiveTitle') }}</h2>
              <p class="text-sm muted mt-1">{{ t('accounting.assets.archiveText') }}</p>
            </div>
            <label class="form-control"><span class="label">{{ t('accounting.assets.archiveReason') }}</span>
              <textarea v-model="archive.reason" required maxlength="500" rows="2" class="textarea textarea-sm w-full" />
            </label>
            <div class="modal-action mt-0">
              <button type="button" class="btn btn-sm" @click="dialog?.close()">{{ t('common.cancel') }}</button>
              <button class="btn btn-sm btn-error" :aria-busy="archive.busy || undefined">{{ t('accounting.assets.archive') }}</button>
            </div>
          </form>
        </dialog>
      </Teleport>
    </template>
  </div>
</template>

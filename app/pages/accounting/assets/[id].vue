<script setup lang="ts">
// An asset (accounting-assets OR-3): its inventory number and name on top with its status (as text), today's values
// (accumulated, net book value, this month's quota, the person who has it) and where it comes from (the expense, whose
// receipts are there), then AssetForm with its schedule. «Desa» sends only what changed with the version it was read at;
// `409 stale` (someone saved it meanwhile) reloads it, keeps the edits and says so: «Desa» then applies only them.
// «Arxiva» (an asset entered by mistake) asks for a reason; an archived asset is read only until «Restaura». A disposed
// one keeps its fiscal fields read only. Only with the accounting flag.
import type { Asset, AssetSaved } from '~/utils/assets'

const { t, locale } = useI18n()
const route = useRoute()
const me = useMe()
const toasts = useToasts()
const message = useErrorMessage()
const { day, when, money } = useFormat()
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
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageError v-if="error" :error="error" :back="{ to: '/accounting?tab=assets', label: t('accounting.assets.backList') }" @retry="refresh()" />
    <template v-else-if="asset">
      <PageHeader stack :title="title" :back="{ to: '/accounting?tab=assets', label: t('accounting.assets.backList') }">
        <span class="flex flex-wrap items-center gap-2">
          <span>{{ asset.legalEntity.name }} · {{ asset.category.name }}</span>
          <AssetStatusBadge :status="asset.status" />
        </span>
        <template #actions>
          <button v-if="asset.archivedAt" ref="headerAction" type="button" class="btn btn-sm" @click="restore">{{ t('accounting.assets.restore') }}</button>
          <button v-else ref="headerAction" type="button" class="btn btn-sm" @click="openArchive">{{ t('accounting.assets.archive') }}</button>
        </template>
      </PageHeader>

      <div v-if="asset.archivedAt" role="status" class="alert">
        <AppIcon name="lock" :size="18" />
        <span>{{ t('accounting.assets.archivedHelp', { when: when(asset.archivedAt), reason: asset.archiveReason ?? '' }) }}</span>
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
          <h2 id="h-asset-today" class="section-title">{{ t('accounting.assets.today') }}</h2>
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
            </li>
            <li v-if="asset.investmentGood">{{ asset.regularizationUntil ? t('accounting.assets.investmentUntil', { date: day(asset.regularizationUntil) }) : t('accounting.assets.investmentGood') }}</li>
          </ul>
        </div>
      </section>

      <AssetForm
        :key="asset.id" :asset="asset" :saving="saving" :save-error="saveError" :on-save="save"
        :readonly="!!asset.archivedAt" :fiscal-locked="!!asset.disposal" @dirty="dirty = $event"
      />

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

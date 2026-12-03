<script setup lang="ts">
// An expense (accounting-expenses OR-2): its register number, supplier and state on top, then the same form as a new
// one, with the server's totals. «Desa» sends the edits with the version they were read at; `409 stale` (someone saved
// it meanwhile) reads the current version and the form asks only about what both changed. «Arxiva» asks for a reason
// (it leaves the lists and totals, never deleted, and keeps its number); an archived expense is read only until
// «Restaura». A possible duplicate is said with a link to the other expense. «Pagament» (OR-3) shows the derived state
// as text, the due date and how it was paid; «Marca com a pagada» opens PayExpenseDialog and «Desfés el pagament» asks
// first. Paying changes the version but keeps the form's unsaved edits. «Justificants» (OR-4, ReceiptList) sits after
// the payment: receipts need no version, so adding or withdrawing one leaves the form alone. The project it is charged to
// (OR-5) is named under the title (text only: the accountant may not see the project). An expense «per confirmar» (OR-6,
// made by a recurring expense) says so on top, and the form's main button is «Confirma»: it sends the form (changed or
// not) to POST /expenses/{id}/confirm, which records it with its register number. Only with the accounting flag.
// Dated in its company's closed period (OR-7, `periodClosedUntil`), a notice says so: the form keeps the fiscal fields
// read only (payment, receipts, description, due date and notes still change), «Arxiva»/«Restaura» are not offered for a
// recorded one, and one still to confirm can only be archived (confirming it would be refused).
// Registered by an agent (OR-9, `needsReview`), a notice asks a person to check it against the receipt, with «Marca com a
// revisada» (POST /expenses/{id}/review, people only); like paying, it changes the version and keeps the form's edits,
// and the focus goes to «revisada el …» in the header.
// Recorded from «Nova despesa» with a receipt that could not be uploaded (OR-10): an alert above «Justificants» says so,
// with the reason, until a receipt is added.
// «Actius» (accounting-assets OR-4): the assets made from it, with links, how much of its cost they take and, while the
// server would accept it (recorded, active, complete, without a project, something left), «Converteix en actiu»
// (ConvertToAssetsDialog). When the server suggests it (`assetSuggested`), a notice says it may be an investment. Without
// assets and when it cannot be converted, the section is not shown. Converting does not change its version.
import { fromCents, toCents } from '#shared/utils/money'
import type { Expense, ExpenseSaved } from '~/utils/expenses'

const { t } = useI18n()
const route = useRoute()
const me = useMe()
const toasts = useToasts()
const message = useErrorMessage()
const { confirm } = useConfirm()
const { day, when, money } = useFormat()
if (!me.value?.canManageAccounting) throw createError({ statusCode: 404, statusMessage: 'not_found' })
const id = computed(() => String(route.params.id))
/** A recorded expense in a closed period cannot be archived or restored (OR-7); one still to confirm can. */
const ledgerClosed = computed(() => !!expense.value?.periodClosedUntil && expense.value.status === 'recorded')
const { data: expense, error, refresh } = await useFetch<Expense>(() => `/api/v1/expenses/${id.value}` as string)
const receiptFailedState = useState<{ expenseId: string, message: string } | null>('expense-receipt-failed', () => null)
const receiptFailed = ref(receiptFailedState.value?.expenseId === id.value ? receiptFailedState.value.message : '')
receiptFailedState.value = null
const title = computed(() => {
  const e = expense.value
  if (!e) return t('accounting.expenses.title')
  return [e.registerNumber, e.supplier?.name ?? e.description ?? e.category.name].filter(Boolean).join(' · ')
})
useHead({ title: () => title.value })

const dirty = ref(false)
const saving = ref(false)
const saveError = shallowRef<{ code: string, message: string, data?: { position?: number, month?: string }, current?: Expense } | null>(null)
const duplicates = ref<string[]>([])
useLeaveGuard(() => dirty.value)

async function save(body: Record<string, unknown>) {
  const e = expense.value
  if (!e) return
  saving.value = true
  saveError.value = null
  try {
    const confirming = e.status === 'to_confirm'
    const saved = confirming
      ? await $fetch<ExpenseSaved>(`/api/v1/expenses/${e.id}/confirm` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { ...body, version: e.version } })
      : await $fetch<ExpenseSaved>(`/api/v1/expenses/${e.id}` as string, { method: 'PATCH', body: { ...body, version: e.version } })
    duplicates.value = saved.warnings.map(w => w.expenseId)
    expense.value = saved
    toasts.success(confirming ? t('accounting.expenses.confirmed', { number: saved.registerNumber ?? '' }) : t('common.saved'))
  }
  catch (err) {
    const code = errorCode(err)
    if (code === 'stale') {
      try {
        const current = await $fetch<Expense>(`/api/v1/expenses/${e.id}` as string)
        saveError.value = current.archivedAt ? { code: 'expense_archived', message: t('errors.expense_archived') } : { code, message: t('accounting.conflict.title'), current }
        if (current.archivedAt) expense.value = current
      }
      catch (again) { saveError.value = { code: errorCode(again), message: message(again) } }
    }
    else saveError.value = { code, message: message(err), data: (err as { data?: { data?: { position?: number, month?: string } } }).data?.data }
  }
  finally { saving.value = false }
}

/** «Ves a Confirma»: the form's main button, after the fields to check. */
function goConfirm() {
  const button = document.getElementById('expense-save')
  button?.scrollIntoView({ block: 'center' })
  button?.focus()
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
  const e = expense.value
  if (!e || archive.busy) return
  archive.busy = true
  try {
    expense.value = await $fetch<Expense>(`/api/v1/expenses/${e.id}/archive` as string, { method: 'POST', body: { version: e.version, reason: archive.reason.trim() } })
    dialog.value?.close()
    toasts.success(t('accounting.expenses.archived'))
  }
  catch (err) { toasts.error(err) }
  finally { archive.busy = false }
}
async function restore() {
  const e = expense.value
  if (!e) return
  try {
    expense.value = await $fetch<Expense>(`/api/v1/expenses/${e.id}/restore` as string, { method: 'POST', body: { version: e.version } })
    toasts.success(t('accounting.expenses.restored'))
    focusAction()
  }
  catch (err) { toasts.error(err) }
}

// ---- assets (accounting-assets OR-4): the focus goes back to «Converteix en actiu», or to the list once it is all assets
const convertDialog = ref<{ open: () => Promise<void> } | null>(null)
const convertAction = ref<HTMLButtonElement>()
const assetList = ref<HTMLElement>()
const convertible = computed(() => {
  const e = expense.value
  return !!e && e.status === 'recorded' && !e.archivedAt && e.cost !== null && !e.project && toCents(e.cost) > toCents(e.capitalizedCost)
})
/** What is left to convert (shown with the assets it already has; the server checks it again). */
const availableAmount = computed(() => (expense.value?.cost == null ? '0.00' : fromCents(toCents(expense.value.cost) - toCents(expense.value.capitalizedCost))))
function converted(result: { expense: Expense }) {
  expense.value = { ...expense.value!, assets: result.expense.assets, capitalizedCost: result.expense.capitalizedCost, assetSuggested: result.expense.assetSuggested }
  void nextTick(() => (convertible.value ? convertAction.value : assetList.value)?.focus())
}

// ---- review (OR-9): the notice leaves; the focus goes to the «revisada el …» line that takes its place
const reviewing = ref(false)
const reviewedNote = ref<HTMLElement>()
async function review() {
  const e = expense.value
  if (!e || reviewing.value) return
  reviewing.value = true
  try {
    expense.value = await $fetch<Expense>(`/api/v1/expenses/${e.id}/review` as string, { method: 'POST', body: { version: e.version } })
    toasts.success(t('accounting.expenses.reviewedToast'))
    void nextTick(() => reviewedNote.value?.focus())
  }
  catch (err) { toasts.error(err) }
  finally { reviewing.value = false }
}

// ---- payment (OR-3): the focus goes back to the payment button once the state changes
const payDialog = ref<{ open: () => Promise<void> } | null>(null)
const payAction = ref<HTMLButtonElement>()
const focusPay = () => void nextTick(() => payAction.value?.focus())
function paid(saved: Expense) {
  expense.value = saved
  focusPay()
}
async function unpay() {
  const e = expense.value
  if (!e || !await confirm({ title: t('accounting.expenses.payment.undoTitle'), text: t('accounting.expenses.payment.undoText'), confirmLabel: t('accounting.expenses.payment.undo'), danger: true })) return
  try {
    expense.value = await $fetch<Expense>(`/api/v1/expenses/${e.id}/pay` as string, { method: 'DELETE', query: { version: e.version } })
    toasts.success(t('accounting.expenses.payment.undone'))
    focusPay()
  }
  catch (err) { toasts.error(err) }
}
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageError v-if="error" :error="error" :back="{ to: '/accounting/expenses?tab=expenses', label: t('accounting.expenses.backList') }" @retry="refresh()" />
    <template v-else-if="expense">
      <PageHeader stack :title="title" :back="{ to: '/accounting/expenses?tab=expenses', label: t('accounting.expenses.backList') }">
        <span class="flex flex-wrap items-center gap-2">
          <span>{{ expense.legalEntity.name }} · {{ day(expense.issueDate) }}</span>
          <span v-if="expense.project">· {{ t('accounting.expenses.projectLine', { name: expense.project.name ?? t('accounting.expenses.projectHidden') }) }}<template v-if="expense.rebillable">, {{ t('accounting.expenses.projectRebillable') }}</template></span>
          <span v-if="expense.archivedAt" class="badge badge-sm status-pill pstatus-archived">{{ t('accounting.expenses.archivedBadge') }}</span>
          <span v-if="expense.status === 'to_confirm'" class="badge badge-sm status-pill pstatus-draft">{{ t('accounting.expenses.toConfirm') }}</span>
          <span v-if="expense.needsReview" class="badge badge-sm badge-outline">{{ t('accounting.expenses.needsReview') }}</span>
          <span v-else-if="expense.reviewedAt" ref="reviewedNote" tabindex="-1">· {{ t('accounting.expenses.reviewedOn', { when: when(expense.reviewedAt) }) }}</span>
          <span v-if="!expense.complete" class="badge badge-sm badge-warning">{{ t('accounting.expenses.incomplete') }}</span>
        </span>
        <template #actions>
          <template v-if="!ledgerClosed">
            <button v-if="expense.archivedAt" ref="headerAction" type="button" class="btn btn-sm" @click="restore">{{ t('accounting.expenses.restore') }}</button>
            <button v-else ref="headerAction" type="button" class="btn btn-sm" @click="openArchive">{{ t('accounting.expenses.archive') }}</button>
          </template>
        </template>
      </PageHeader>

      <div v-if="expense.archivedAt" role="status" class="alert">
        <AppIcon name="lock" :size="18" />
        <span>{{ t('accounting.expenses.archivedHelp', { when: when(expense.archivedAt), reason: expense.archiveReason ?? '' }) }}</span>
      </div>
      <div v-if="expense.periodClosedUntil" role="status" class="alert">
        <AppIcon name="lock" :size="18" />
        <span>{{ t(expense.status === 'to_confirm' ? 'accounting.expenses.periodClosedToConfirm' : 'accounting.expenses.periodClosed', { date: day(expense.periodClosedUntil) }) }}</span>
      </div>
      <div v-if="expense.status === 'to_confirm' && !expense.archivedAt && !expense.periodClosedUntil" role="status" class="alert">
        <AppIcon name="help" :size="18" />
        <span>{{ t('accounting.expenses.toConfirmHelp') }} <button type="button" class="link" @click="goConfirm">{{ t('accounting.expenses.goConfirm') }}</button></span>
      </div>
      <div v-if="expense.needsReview && !expense.archivedAt" role="status" class="alert">
        <AppIcon name="help" :size="18" />
        <span>{{ t('accounting.expenses.reviewHelp') }}</span>
        <button type="button" class="btn btn-sm btn-primary" :aria-busy="reviewing || undefined" @click="review">{{ t('accounting.expenses.markReviewed') }}</button>
      </div>
      <div v-if="duplicates.length" role="status" class="alert alert-warning">
        <AppIcon name="warn" :size="18" />
        <span>{{ t('accounting.expenses.possibleDuplicate') }}
          <NuxtLink v-for="d in duplicates" :key="d" :to="`/accounting/expenses/${d}`" class="link ml-1">{{ t('accounting.expenses.openOther') }}</NuxtLink>
        </span>
      </div>

      <section class="card bg-base-100" aria-labelledby="h-expense-payment">
        <div class="card-body gap-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 id="h-expense-payment" class="section-title flex flex-wrap items-center gap-2">{{ t('accounting.expenses.payment.title') }} <ExpensePaymentBadge :status="expense.paymentStatus" small /></h2>
            <template v-if="!expense.archivedAt">
              <button v-if="expense.paidOn" ref="payAction" type="button" class="btn btn-sm" @click="unpay">{{ t('accounting.expenses.payment.undo') }}</button>
              <button v-else ref="payAction" type="button" class="btn btn-sm btn-primary" @click="payDialog?.open()">{{ t('accounting.expenses.payment.pay') }}</button>
            </template>
          </div>
          <div class="text-sm flex flex-col gap-1">
            <p>{{ expense.dueDate ? t('accounting.expenses.payment.dueOn', { date: day(expense.dueDate) }) : t('accounting.expenses.payment.noDue') }}</p>
            <template v-if="expense.paidOn">
              <p>{{ t('accounting.expenses.payment.paidLine', { date: day(expense.paidOn), method: t(`accounting.payments.methods.${expense.paymentMethod}`) }) }}
                <span v-if="expense.bankAccount">{{ t('accounting.expenses.payment.fromAccount', { account: expense.bankAccount.name }) }}</span></p>
              <p v-if="expense.chargedAmount" class="num">{{ t('accounting.expenses.payment.charged', { amount: money(expense.chargedAmount, expense.companyCurrency) }) }}</p>
            </template>
            <p v-else class="muted">{{ t('accounting.expenses.payment.notPaid') }}</p>
            <p v-if="expense.archivedAt" class="muted">{{ t('accounting.expenses.payment.archivedHelp') }}</p>
          </div>
        </div>
      </section>
      <PayExpenseDialog ref="payDialog" :expense="expense" @saved="paid" />

      <section v-if="expense.assets.length || convertible" class="card bg-base-100" aria-labelledby="h-expense-assets">
        <div class="card-body gap-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 id="h-expense-assets" class="section-title">{{ t('accounting.assets.convert.title') }}</h2>
            <button v-if="convertible" ref="convertAction" type="button" class="btn btn-sm" :class="{ 'btn-primary': expense.assetSuggested }" @click="convertDialog?.open()">{{ t('accounting.assets.convert.action') }}</button>
          </div>
          <div v-if="expense.assetSuggested" role="status" class="alert">
            <AppIcon name="help" :size="18" />
            <span>{{ t('accounting.assets.convert.suggested') }}</span>
          </div>
          <template v-if="expense.assets.length">
            <p class="text-sm num">{{ convertible ? t('accounting.assets.convert.capitalized', { capitalized: money(expense.capitalizedCost, expense.companyCurrency), available: money(availableAmount, expense.companyCurrency) }) : t('accounting.assets.convert.full') }}</p>
            <ul ref="assetList" tabindex="-1" class="flex flex-col gap-1 text-sm" :aria-label="t('accounting.assets.convert.linked')">
              <li v-for="a in expense.assets" :key="a.id">
                <NuxtLink :to="`/accounting/assets/${a.id}`" class="link"><span class="font-mono">{{ a.inventoryNumber }}</span> · {{ a.name }}</NuxtLink>
              </li>
            </ul>
          </template>
        </div>
      </section>
      <ConvertToAssetsDialog v-if="convertible" ref="convertDialog" :expense="expense" @saved="converted" />

      <div v-if="receiptFailed" role="alert" class="alert alert-warning">
        <AppIcon name="warn" :size="18" />
        <span>{{ t('accounting.expenses.receipts.uploadFailedAfter', { message: receiptFailed }) }}</span>
      </div>
      <ReceiptList :expense-id="expense.id" :readonly="!!expense.archivedAt" @added="receiptFailed = ''" />

      <ExpenseForm
        :key="expense.id" :expense="expense" :saving="saving" :save-error="saveError" :on-save="save"
        :readonly="!!expense.archivedAt || (expense.status === 'to_confirm' && !!expense.periodClosedUntil)" :fiscal-locked="!!expense.periodClosedUntil"
        :submit-label="expense.status === 'to_confirm' ? t('accounting.expenses.confirm') : undefined"
        @dirty="dirty = $event" @rebase="expense = $event"
      />

      <Teleport to="body">
        <dialog ref="dialog" class="modal" aria-labelledby="archive-title" @close="archive.open = false; focusAction()">
          <form v-if="archive.open" class="modal-box flex flex-col gap-4" v-submit="doArchive">
            <div>
              <h2 id="archive-title" class="section-title">{{ t('accounting.expenses.archiveTitle') }}</h2>
              <p class="text-sm muted mt-1">{{ t('accounting.expenses.archiveText') }}</p>
            </div>
            <label class="form-control"><span class="label">{{ t('accounting.expenses.archiveReason') }}</span>
              <textarea v-model="archive.reason" required maxlength="500" rows="2" class="textarea textarea-sm w-full" />
            </label>
            <div class="modal-action mt-0">
              <button type="button" class="btn btn-sm" @click="dialog?.close()">{{ t('common.cancel') }}</button>
              <button class="btn btn-sm btn-error" :aria-busy="archive.busy || undefined">{{ t('accounting.expenses.archive') }}</button>
            </div>
          </form>
        </dialog>
      </Teleport>
    </template>
  </div>
</template>

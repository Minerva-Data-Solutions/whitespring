<script setup lang="ts">
// An expense (accounting-expenses OR-2): its register number, supplier and state on top, then the same form as a new
// one, with the server's totals. «Desa» sends the edits with the version they were read at; `409 stale` (someone saved
// it meanwhile) reads the current version and the form asks only about what both changed. «Arxiva» asks for a reason
// (it leaves the lists and totals, never deleted, and keeps its number); an archived expense is read only until
// «Restaura». A possible duplicate is said with a link to the other expense. Only with the accounting flag.
import type { Expense, ExpenseSaved } from '~/utils/expenses'

const { t } = useI18n()
const route = useRoute()
const me = useMe()
const toasts = useToasts()
const message = useErrorMessage()
const { day, when } = useFormat()
if (!me.value?.canManageAccounting) throw createError({ statusCode: 404, statusMessage: 'not_found' })
const id = computed(() => String(route.params.id))
const { data: expense, error, refresh } = await useFetch<Expense>(() => `/api/v1/expenses/${id.value}` as string)
const title = computed(() => {
  const e = expense.value
  if (!e) return t('accounting.expenses.title')
  return [e.registerNumber, e.supplier?.name ?? e.description ?? e.category.name].filter(Boolean).join(' · ')
})
useHead({ title: () => title.value })

const dirty = ref(false)
const saving = ref(false)
const saveError = shallowRef<{ code: string, message: string, data?: { position?: number }, current?: Expense } | null>(null)
const duplicates = ref<string[]>([])
useLeaveGuard(() => dirty.value)

async function save(body: Record<string, unknown>) {
  const e = expense.value
  if (!e) return
  saving.value = true
  saveError.value = null
  try {
    const saved = await $fetch<ExpenseSaved>(`/api/v1/expenses/${e.id}` as string, { method: 'PATCH', body: { ...body, version: e.version } })
    duplicates.value = saved.warnings.map(w => w.expenseId)
    expense.value = saved
    toasts.success(t('common.saved'))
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
    else saveError.value = { code, message: message(err), data: (err as { data?: { data?: { position?: number } } }).data?.data }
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
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageError v-if="error" :error="error" :back="{ to: '/accounting?tab=expenses', label: t('accounting.expenses.backList') }" @retry="refresh()" />
    <template v-else-if="expense">
      <PageHeader stack :title="title" :back="{ to: '/accounting?tab=expenses', label: t('accounting.expenses.backList') }">
        <span class="flex flex-wrap items-center gap-2">
          <span>{{ expense.legalEntity.name }} · {{ day(expense.issueDate) }}</span>
          <span v-if="expense.archivedAt" class="badge badge-sm status-pill pstatus-archived">{{ t('accounting.expenses.archivedBadge') }}</span>
          <span v-if="expense.needsReview" class="badge badge-sm badge-outline">{{ t('accounting.expenses.needsReview') }}</span>
          <span v-if="!expense.complete" class="badge badge-sm badge-warning">{{ t('accounting.expenses.incomplete') }}</span>
        </span>
        <template #actions>
          <button v-if="expense.archivedAt" ref="headerAction" type="button" class="btn btn-sm" @click="restore">{{ t('accounting.expenses.restore') }}</button>
          <button v-else ref="headerAction" type="button" class="btn btn-sm" @click="openArchive">{{ t('accounting.expenses.archive') }}</button>
        </template>
      </PageHeader>

      <div v-if="expense.archivedAt" role="status" class="alert">
        <AppIcon name="lock" :size="18" />
        <span>{{ t('accounting.expenses.archivedHelp', { when: when(expense.archivedAt), reason: expense.archiveReason ?? '' }) }}</span>
      </div>
      <div v-if="duplicates.length" role="status" class="alert alert-warning">
        <AppIcon name="warn" :size="18" />
        <span>{{ t('accounting.expenses.possibleDuplicate') }}
          <NuxtLink v-for="d in duplicates" :key="d" :to="`/accounting/expenses/${d}`" class="link ml-1">{{ t('accounting.expenses.openOther') }}</NuxtLink>
        </span>
      </div>

      <ExpenseForm
        :key="expense.id" :expense="expense" :saving="saving" :save-error="saveError" :readonly="!!expense.archivedAt" :on-save="save"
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

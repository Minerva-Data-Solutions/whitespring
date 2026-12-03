<script setup lang="ts">
// «Converteix en actiu» (accounting-assets OR-4): one row per asset (name, asset category, cost, start of use, the person
// who has it), at least one and at most 20. What is left of the expense's cost (its cost minus what is already assets,
// both from the server) is split evenly by default, the leftover cents on the first row, again whenever a row is added or
// removed until the person types a cost; «Reparteix a parts iguals» does it on demand. In a footer that stays at the
// bottom while the rows scroll (with the buttons), what is left or over is said as text (the server checks it again: 409 asset_cost_exceeds_expense). The server answers the assets made
// and the expense as it now is; the dialog only shows what it says.
import { fromCents, toCents } from '#shared/utils/money'
import type { Expense } from '~/utils/expenses'

interface Category { id: string, name: string, active: boolean }
interface Row { key: string, name: string, categoryId: string, cost: string, inServiceOn: string, assignedUserId: string }
const MAX_ROWS = 20

const props = defineProps<{ expense: Expense }>()
const emit = defineEmits<{ saved: [result: { expense: Expense, assets: { id: string, inventoryNumber: string }[] }] }>()

const { t } = useI18n()
const { money, day } = useFormat()
const toasts = useToasts()
const message = useErrorMessage()

const dialog = ref<HTMLDialogElement>()
const form = reactive({ open: false, busy: false, costTouched: false, rows: [] as Row[] })
const error = ref('')
const categories = ref<Category[]>([])
const categoriesState = ref<'loading' | 'ready' | 'error'>('loading')

defineExpose({ open })

const cents = (v: string) => (AMOUNT_RE.test(v.trim()) ? toCents(toApiAmount(v)) : null)
/** What can still become assets: the expense's cost minus what already did (both from the server). */
const available = computed(() => (props.expense.cost === null ? 0n : toCents(props.expense.cost) - toCents(props.expense.capitalizedCost)))
const left = computed(() => available.value - form.rows.reduce((s, r) => s + (cents(r.cost) ?? 0n), 0n))
const currency = computed(() => props.expense.companyCurrency)
const show = (c: bigint) => money(fromCents(c), currency.value)

const blankRow = (): Row => ({ key: newKey(), name: '', categoryId: '', cost: '', inServiceOn: props.expense.issueDate, assignedUserId: '' })
function split() {
  const n = BigInt(form.rows.length)
  const each = available.value / n
  const rest = available.value - each * n
  form.rows.forEach((r, i) => { r.cost = fromCents(i === 0 ? each + rest : each) })
}

async function open() {
  error.value = ''
  Object.assign(form, { open: true, busy: false, costTouched: false, rows: [blankRow()] })
  split()
  void nextTick(() => dialog.value?.showModal())
  await loadCategories()
}
async function loadCategories() {
  categoriesState.value = 'loading'
  try {
    categories.value = (await $fetch<Category[]>('/api/v1/asset-categories')).filter(c => c.active)
    categoriesState.value = 'ready'
  }
  catch { categoriesState.value = 'error' }
}

function addRow() {
  if (form.rows.length >= MAX_ROWS) return
  form.rows.push(blankRow())
  if (!form.costTouched) split()
  const i = form.rows.length - 1
  void nextTick(() => document.getElementById(`convert-name-${i}`)?.focus())
}
function removeRow(i: number) {
  form.rows.splice(i, 1)
  if (!form.costTouched) split()
  // The focus goes to the row that took its place, or to the one before.
  void nextTick(() => document.getElementById(`convert-name-${Math.min(i, form.rows.length - 1)}`)?.focus())
}

async function save() {
  form.busy = true
  error.value = ''
  try {
    const result = await $fetch<{ expense: Expense, assets: { id: string, inventoryNumber: string }[] }>(`/api/v1/expenses/${props.expense.id}/assets` as string, {
      method: 'POST', headers: { 'Idempotency-Key': newKey() },
      body: {
        assets: form.rows.map(r => ({
          name: r.name.trim(), categoryId: r.categoryId, cost: toApiAmount(r.cost), inServiceOn: r.inServiceOn || undefined, assignedUserId: r.assignedUserId || undefined,
        })),
      },
    })
    dialog.value?.close()
    toasts.success(t('accounting.assets.convert.done', { n: result.assets.length }, result.assets.length))
    emit('saved', result)
  }
  catch (e) { error.value = message(e) }
  finally { form.busy = false }
}
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="modal" aria-labelledby="convert-assets-title" @close="form.open = false">
      <form v-if="form.open" class="modal-box max-w-2xl flex flex-col gap-4" v-submit="save">
        <div>
          <h2 id="convert-assets-title" class="section-title">{{ t('accounting.assets.convert.dialogTitle') }}</h2>
          <p class="text-sm muted mt-1">{{ t('accounting.assets.convert.dialogHelp', { entity: expense.legalEntity.name, date: day(expense.issueDate) }) }}</p>
          <p class="text-sm font-semibold mt-1 num">{{ t('accounting.assets.convert.available', { amount: show(available) }) }}</p>
        </div>
        <LoadError v-if="categoriesState === 'error'" compact @retry="loadCategories" />
        <fieldset v-for="(r, i) in form.rows" :key="r.key" class="border border-[var(--line)] rounded-box p-3 flex flex-col gap-3">
          <legend class="px-1 text-sm font-semibold">{{ t('accounting.assets.convert.row', { n: i + 1 }) }}</legend>
          <div class="grid sm:grid-cols-2 gap-3 items-start">
            <label class="form-control sm:col-span-2"><span class="label">{{ t('accounting.assets.name') }}</span>
              <input :id="`convert-name-${i}`" v-model="r.name" required maxlength="200" class="input input-sm w-full" :placeholder="t('accounting.assets.namePlaceholder')">
            </label>
            <label class="form-control"><span class="label">{{ t('accounting.assets.category') }}</span>
              <select v-model="r.categoryId" required class="select select-sm w-full" :aria-busy="categoriesState === 'loading' || undefined">
                <option value="" disabled>{{ categoriesState === 'loading' ? t('app.loading') : t('accounting.assets.pickCategory') }}</option>
                <option v-for="c in categories" :key="c.id" :value="c.id">{{ c.name }}</option>
              </select>
            </label>
            <label class="form-control"><span class="label">{{ t('accounting.assets.costIn', { currency }) }}</span>
              <input v-model="r.cost" required inputmode="decimal" pattern="\d{1,12}([.,]\d{1,2})?" class="input input-sm w-full num" @input="form.costTouched = true">
            </label>
            <label class="form-control"><span class="label">{{ t('accounting.assets.inServiceOn') }}</span>
              <input v-model="r.inServiceOn" type="date" class="input input-sm w-full">
            </label>
            <SearchPicker
              v-model="r.assignedUserId" source="people" :label="t('accounting.assets.person')" :none-label="t('accounting.assets.nobody')"
              :placeholder="t('accounting.personPicker.placeholder')" field-class="w-full"
            />
          </div>
          <div v-if="form.rows.length > 1" class="flex justify-end">
            <button type="button" class="btn btn-sm btn-ghost" @click="removeRow(i)">
              <AppIcon name="close" :size="16" />{{ t('accounting.assets.convert.removeRow', { n: i + 1 }) }}
            </button>
          </div>
        </fieldset>
        <div class="flex flex-wrap items-center gap-2">
          <button v-if="form.rows.length < MAX_ROWS" type="button" class="btn btn-sm" @click="addRow">
            <AppIcon name="plus" :size="16" />{{ t('accounting.assets.convert.addRow') }}
          </button>
          <button v-if="form.rows.length > 1" type="button" class="btn btn-sm btn-ghost" @click="form.costTouched = false; split()">{{ t('accounting.assets.convert.split') }}</button>
        </div>
        <!-- Stays at the bottom of the dialog while the rows scroll: what is left to convert and the buttons. -->
        <div class="sticky -bottom-6 z-10 -mx-6 -mb-6 px-6 pt-3 pb-6 bg-base-100 border-t border-[var(--line)] flex flex-col gap-2">
          <p class="text-sm num" :class="left < 0n ? 'text-error font-semibold' : 'muted'" aria-live="polite">
            <AppIcon v-if="left < 0n" name="warn" :size="16" class="inline align-text-bottom" />
            {{ left > 0n ? t('accounting.assets.convert.left', { amount: show(left) }) : left === 0n ? t('accounting.assets.convert.exact') : t('accounting.assets.convert.over', { amount: show(-left) }) }}
          </p>
          <p v-if="error" role="alert" class="text-sm text-error font-semibold">{{ error }}</p>
          <div class="modal-action mt-0">
            <button type="button" class="btn btn-sm" @click="dialog?.close()">{{ t('common.cancel') }}</button>
            <button class="btn btn-primary btn-sm" :disabled="form.busy" :aria-busy="form.busy || undefined">{{ t('accounting.assets.convert.submit', form.rows.length) }}</button>
          </div>
        </div>
      </form>
      <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
    </dialog>
  </Teleport>
</template>

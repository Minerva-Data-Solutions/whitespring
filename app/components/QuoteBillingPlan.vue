<script setup lang="ts">
// «Facturació» of a quote (OR-8): the billing plan (milestones, all in percentages or all in amounts, adding up to 100 %
// or the net) and the invoices made from the quote. The plan is edited as a list with buttons to move each milestone
// up or down (no drag and drop) and saved whole; the server checks that it adds up and says what each milestone
// invoices. Once the quote is accepted, «Factura» makes the invoice draft of a milestone (or of the whole quote, without
// a plan) and «Factura el que queda» the rest. What is invoiced and pending comes from the server (net amounts).
import { PERCENT_PATTERN, plainDecimal, type QuoteDocument } from '~/utils/documents'

// `blocked`: the draft's lines have unsaved edits. The plan is checked against the saved net, so it waits until they are
// saved (the editor keeps them either way when the plan answers with the whole quote).
const props = defineProps<{ quote: QuoteDocument, blocked?: boolean }>()
const emit = defineEmits<{ changed: [quote: QuoteDocument] }>()
const { t } = useI18n()
const { money, day } = useFormat()
const toasts = useToasts()

const q = computed(() => props.quote)
const editable = computed(() => q.value.status !== 'rejected')
const canInvoice = computed(() => q.value.status === 'accepted')
const plan = computed(() => q.value.billingPlan)
const invoiceStatusClass = { draft: 'pstatus-draft', issued: 'pstatus-active', cancelled: 'pstatus-archived' } as const

// ---- editing the plan (local rows; the server validates and answers with the quote)
interface Row { key: string, id: string | null, label: string, share: string, expectedOn: string, locked: boolean }
const editing = ref(false)
const mode = ref<'percent' | 'amount'>('percent')
const rows = ref<Row[]>([])
const saving = ref(false)
function startEdit() {
  mode.value = plan.value.kind ?? 'percent'
  rows.value = plan.value.milestones.map(m => ({
    key: m.id, id: m.id, label: m.label, share: plainDecimal(m.percent ?? m.amount ?? ''), expectedOn: m.expectedOn ?? '', locked: !!m.invoice,
  }))
  if (!rows.value.length) rows.value = [blankRow(), blankRow()]
  editing.value = true
  // The button that opened the form is gone: the focus goes to the first milestone's name.
  void nextTick(() => formEl.value?.querySelector<HTMLElement>('input:not([type=radio])')?.focus())
}
const formEl = ref<HTMLFormElement | null>(null)
const editButton = ref<HTMLButtonElement | null>(null)
/** Leaving the form (saved, removed or cancelled): the focus goes back to «Edita el pla». */
function stopEdit() {
  editing.value = false
  void nextTick(() => editButton.value?.focus())
}
const blankRow = (): Row => ({ key: newKey(), id: null, label: '', share: '', expectedOn: '', locked: false })
function move(i: number, d: -1 | 1) {
  const r = rows.value
  const j = i + d
  if (j < 0 || j >= r.length) return
  ;[r[i], r[j]] = [r[j]!, r[i]!]
  // Keep the focus on the moved milestone: the same button, or the other one at either end of the list.
  const atEnd = d < 0 ? j === 0 : j === r.length - 1
  void nextTick(() => document.getElementById(`ms-${r[j]!.key}-${(d < 0) !== atEnd ? 'up' : 'down'}`)?.focus())
}
/** A new milestone at the end, with the focus on its name. */
function addRow() {
  rows.value.push(blankRow())
  void nextTick(() => [...(formEl.value?.querySelectorAll<HTMLElement>('li input:not([type=radio])') ?? [])].at(-3)?.focus())
}
/** Removes a milestone; the focus goes to the name of the one now in its place (or the last one). */
function removeRow(i: number) {
  rows.value.splice(i, 1)
  void nextTick(() => formEl.value?.querySelectorAll<HTMLElement>('li input:not([type=radio])')[Math.min(i, rows.value.length - 1) * 3]?.focus())
}
const anyLocked = computed(() => rows.value.some(r => r.locked))
async function save() {
  if (props.blocked) return
  saving.value = true
  try {
    const milestones = rows.value.map(r => ({
      ...(r.id ? { id: r.id } : {}), label: r.label.trim(), [mode.value]: toApiAmount(r.share), expectedOn: r.expectedOn || null,
    }))
    const updated = await $fetch<QuoteDocument>(`/api/v1/quotes/${q.value.id}/billing-plan` as string, { method: 'PUT', body: { version: q.value.version, milestones } })
    stopEdit()
    toasts.success(t('common.saved'))
    emit('changed', updated)
  }
  catch (e) { toasts.error(e) }
  finally { saving.value = false }
}
async function removePlan() {
  saving.value = true
  try {
    emit('changed', await $fetch<QuoteDocument>(`/api/v1/quotes/${q.value.id}/billing-plan` as string, { method: 'PUT', body: { version: q.value.version, milestones: [] } }))
    stopEdit()
    toasts.success(t('accounting.plan.removed'))
  }
  catch (e) { toasts.error(e) }
  finally { saving.value = false }
}

// ---- invoices from the quote: the server makes the draft, the page opens it
const invoicing = ref<string | null>(null)
async function invoice(body: { milestoneId?: string, remaining?: boolean }, key: string) {
  invoicing.value = key
  try {
    const inv = await $fetch<{ id: string }>(`/api/v1/quotes/${q.value.id}/invoices` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body })
    toasts.success(t('accounting.plan.invoiceCreated'))
    await navigateTo(`/accounting/invoices/${inv.id}`)
  }
  catch (e) { toasts.error(e) }
  finally { invoicing.value = null }
}
const liveInvoices = computed(() => q.value.invoices.filter(i => i.status !== 'cancelled'))
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="h-billing">
    <div class="card-body gap-3">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="h-billing" class="section-title">{{ t('accounting.plan.title') }}</h2>
          <p class="text-sm muted mt-1">{{ t('accounting.plan.help') }}</p>
        </div>
        <button v-if="editable && !editing" ref="editButton" type="button" class="btn btn-sm" :disabled="blocked" :aria-describedby="blocked ? 'plan-blocked' : undefined" @click="startEdit">{{ plan.milestones.length ? t('accounting.plan.edit') : t('accounting.plan.create') }}</button>
      </div>

      <p v-if="blocked" id="plan-blocked" role="note" class="alert alert-info text-sm">{{ t('accounting.plan.blocked') }}</p>
      <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm max-w-sm">
        <dt>{{ t('accounting.plan.invoiced') }}</dt><dd class="num text-right">{{ money(q.invoiced, q.currency) }}</dd>
        <dt class="font-semibold">{{ t('accounting.plan.pending') }}</dt><dd class="num text-right font-semibold">{{ money(q.pending, q.currency) }}</dd>
      </dl>
      <p class="text-meta muted">{{ t('accounting.plan.netHelp') }}</p>

      <form v-if="editing" ref="formEl" class="flex flex-col gap-3 border border-[var(--line)] rounded-box p-3" v-submit="save">
        <fieldset class="flex flex-wrap gap-4" :disabled="anyLocked">
          <legend class="label">{{ t('accounting.plan.mode') }}</legend>
          <label class="flex items-center gap-2 text-sm"><input v-model="mode" type="radio" value="percent" class="radio radio-sm">{{ t('accounting.plan.modes.percent') }}</label>
          <label class="flex items-center gap-2 text-sm"><input v-model="mode" type="radio" value="amount" class="radio radio-sm">{{ t('accounting.plan.modes.amount', { currency: q.currency }) }}</label>
        </fieldset>
        <p class="text-meta muted">{{ mode === 'percent' ? t('accounting.plan.percentHelp') : t('accounting.plan.amountHelp', { net: money(q.netTotal, q.currency) }) }}</p>
        <ol class="flex flex-col gap-2">
          <li v-for="(r, i) in rows" :key="r.key" class="grid sm:grid-cols-[minmax(0,1fr)_8rem_10rem_auto] gap-2 items-end">
            <label class="form-control"><span class="label">{{ t('accounting.plan.label', { n: i + 1 }) }}</span>
              <input v-model="r.label" required maxlength="200" class="input input-sm w-full">
            </label>
            <label class="form-control"><span class="label">{{ mode === 'percent' ? t('accounting.plan.percent') : t('accounting.plan.amount') }}</span>
              <input v-model="r.share" required inputmode="decimal" :pattern="mode === 'percent' ? PERCENT_PATTERN : AMOUNT_PATTERN" :readonly="r.locked" :aria-describedby="r.locked ? `ms-${r.key}-locked` : undefined" class="input input-sm w-full num">
            </label>
            <label class="form-control"><span class="label">{{ t('accounting.plan.expectedOn') }}</span>
              <input v-model="r.expectedOn" type="date" class="input input-sm w-full">
            </label>
            <div class="flex gap-1">
              <button :id="`ms-${r.key}-up`" type="button" class="btn btn-ghost btn-sm btn-square" :disabled="i === 0" :aria-label="t('accounting.plan.moveUp', { n: i + 1 })" @click="move(i, -1)"><AppIcon name="left" :size="16" class="rotate-90" /></button>
              <button :id="`ms-${r.key}-down`" type="button" class="btn btn-ghost btn-sm btn-square" :disabled="i === rows.length - 1" :aria-label="t('accounting.plan.moveDown', { n: i + 1 })" @click="move(i, 1)"><AppIcon name="right" :size="16" class="rotate-90" /></button>
              <button type="button" class="btn btn-ghost btn-sm btn-square text-error" :disabled="r.locked" :aria-label="t('accounting.plan.remove', { n: i + 1 })" @click="removeRow(i)"><AppIcon name="trash" :size="16" /></button>
            </div>
            <p v-if="r.locked" :id="`ms-${r.key}-locked`" class="text-meta muted sm:col-span-4">{{ t('accounting.plan.locked') }}</p>
          </li>
        </ol>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="btn btn-sm" @click="addRow"><AppIcon name="plus" :size="16" />{{ t('accounting.plan.add') }}</button>
          <button class="btn btn-primary btn-sm" :disabled="saving || blocked" :aria-describedby="blocked ? 'plan-blocked' : undefined">{{ t('common.save') }}</button>
          <button v-if="plan.milestones.length && !anyLocked" type="button" class="btn btn-ghost btn-sm text-error" :disabled="saving" @click="removePlan">{{ t('accounting.plan.removePlan') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" @click="stopEdit">{{ t('common.cancel') }}</button>
        </div>
      </form>

      <template v-else-if="plan.milestones.length">
        <p v-if="!plan.matches" role="alert" class="alert alert-warning text-sm">{{ t('accounting.plan.mismatch', { net: money(q.netTotal, q.currency) }) }}</p>
        <ol class="rows">
          <li v-for="m in plan.milestones" :key="m.id" class="flex flex-wrap items-center gap-x-4 gap-y-1">
            <div class="flex-1 min-w-48 text-sm">
              <span class="font-semibold">{{ m.label }}</span>
              · <span class="num">{{ m.percent !== null ? `${plainDecimal(m.percent)} %` : money(m.amount, q.currency) }}</span>
              <template v-if="m.expectedOn"> · {{ t('accounting.plan.expectedOnDay', { date: day(m.expectedOn) }) }}</template>
            </div>
            <span class="num">{{ m.net !== null ? money(m.net, q.currency) : '—' }}</span>
            <NuxtLink v-if="m.invoice" :to="`/accounting/invoices/${m.invoice.id}`" class="link text-sm">
              {{ m.invoice.number ?? t('accounting.invoices.draftTitle') }}
              <span class="badge badge-sm status-pill ml-1" :class="invoiceStatusClass[m.invoice.status]">{{ t(`accounting.invoices.status.${m.invoice.status}`) }}</span>
            </NuxtLink>
            <button v-else-if="canInvoice" type="button" class="btn btn-sm" :disabled="!plan.matches || !!invoicing" :aria-label="t('accounting.plan.invoiceMilestone', { label: m.label })" @click="invoice({ milestoneId: m.id }, m.id)">{{ t('accounting.plan.invoice') }}</button>
          </li>
        </ol>
      </template>
      <p v-else class="text-sm muted">{{ t('accounting.plan.none') }}</p>

      <div v-if="canInvoice && !editing" class="flex flex-wrap gap-2">
        <button v-if="!plan.milestones.length && !liveInvoices.length" type="button" class="btn btn-primary btn-sm" :disabled="!!invoicing" @click="invoice({}, 'all')">{{ t('accounting.plan.invoiceAll') }}</button>
        <button v-if="liveInvoices.length" type="button" class="btn btn-sm" :disabled="!!invoicing" @click="invoice({ remaining: true }, 'rest')">{{ t('accounting.plan.invoiceRest') }}</button>
      </div>
      <p v-else-if="!editing && q.status !== 'rejected'" class="text-meta muted">{{ t('accounting.plan.acceptFirst') }}</p>

      <template v-if="q.invoices.length">
        <h3 class="font-semibold text-sm">{{ t('accounting.plan.invoices') }}</h3>
        <ul class="text-sm">
          <li v-for="i in q.invoices" :key="i.id">
            <NuxtLink :to="`/accounting/invoices/${i.id}`" class="link">{{ i.number ?? t('accounting.invoices.draftTitle') }}</NuxtLink>
            · <span class="num">{{ t('accounting.document.net') }} {{ money(i.netTotal, q.currency) }}</span>
            <span class="badge badge-sm status-pill ml-1" :class="invoiceStatusClass[i.status]">{{ t(`accounting.invoices.status.${i.status}`) }}</span>
          </li>
        </ul>
      </template>
    </div>
  </section>
</template>

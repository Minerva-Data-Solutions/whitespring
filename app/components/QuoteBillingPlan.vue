<script setup lang="ts">
// «Facturació» of a quote (OR-8): the billing plan (milestones, all in percentages or all in amounts, adding up to 100 %
// or the net) and the invoices made from the quote. The plan is edited as a list with buttons to move each milestone
// up or down (no drag and drop) and saved whole. While editing, the server checks it as it is typed (POST
// …/billing-plan/preview): «Assignat 90 % · Falta 10 %» and the net each milestone would invoice; a refused save stays
// under the list until the plan changes. «Treu el pla» asks first. Once the quote is accepted, «Factura» makes the
// invoice draft of a milestone (or of the whole quote, without a plan) and «Factura el que queda» the rest. What is invoiced and pending comes from the server (net amounts).
//
// The plan keeps its own unsaved state: «Canvis pendents» / «Desant…» in the block, and `dirty` for the page's leave
// guard. While a save is on its way nothing in the list can change (fields are held by v-submit; add, move and remove
// do nothing), so its answer never drops a later edit. The check answers only for the plan it was asked about: any
// change invalidates the answer on its way, «Recalculant…» shows until the new one is in, and a failure says so with
// «Torna-ho a provar» (never the previous summary as if it were current).
import { PERCENT_PATTERN, plainDecimal, type QuoteDocument } from '~/utils/documents'

// `blocked`: the draft's lines have unsaved edits. The plan is checked against the saved net, so it waits until they are
// saved (the editor keeps them either way when the plan answers with the whole quote).
// `backTo`: the quote's own address, so the invoices opened from here can come back to it.
const props = defineProps<{ quote: QuoteDocument, blocked?: boolean, backTo?: string }>()
const emit = defineEmits<{ changed: [quote: QuoteDocument], dirty: [dirty: boolean] }>()
const { t, locale } = useI18n()
const { money, day } = useFormat()
const toasts = useToasts()
const { confirm } = useConfirm()
const message = useErrorMessage()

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
  snapshot.value = planKey()
  editing.value = true
  // The button that opened the form is gone: the focus goes to the first milestone's name.
  void nextTick(() => formEl.value?.querySelector<HTMLElement>('input:not([type=radio])')?.focus())
}
const formEl = ref<HTMLFormElement | null>(null)
const editButton = ref<HTMLButtonElement | null>(null)
const addButton = ref<HTMLButtonElement | null>(null)
/** Leaving the form (saved, removed or cancelled): the focus goes back to «Edita el pla». */
function stopEdit() {
  editing.value = false
  planError.value = null
  void nextTick(() => editButton.value?.focus())
}
const blankRow = (): Row => ({ key: newKey(), id: null, label: '', share: '', expectedOn: '', locked: false })
/** The plan as it would be saved, to tell whether it changed since the form opened. */
const planKey = () => JSON.stringify([mode.value, rows.value.map(r => [r.id, r.label.trim(), r.share.trim(), r.expectedOn])])
const snapshot = ref('')
const dirty = computed(() => editing.value && planKey() !== snapshot.value)
watch(dirty, d => emit('dirty', d), { immediate: true })
onBeforeUnmount(() => emit('dirty', false))
function move(i: number, d: -1 | 1) {
  if (saving.value) return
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
  if (saving.value) return
  const row = blankRow()
  rows.value.push(row)
  void nextTick(() => document.getElementById(`ms-${row.key}-label`)?.focus())
}
/** Removes a milestone; the focus goes to the name of the one now in its place, or to «Afegeix una fita» when none is left. */
function removeRow(i: number) {
  if (saving.value) return
  rows.value.splice(i, 1)
  const next = rows.value[Math.min(i, rows.value.length - 1)]
  void nextTick(() => (next ? document.getElementById(`ms-${next.key}-label`) : addButton.value)?.focus())
}
const anyLocked = computed(() => rows.value.some(r => r.locked))

// ---- the server's check while editing: what is assigned and missing, and each milestone's net. Every change of the
// plan invalidates the answer on its way (`asked`), and an answer is taken only for the plan it was asked about.
interface PlanPreview { kind: 'percent' | 'amount', netTotal: string, assigned: string, remaining: string, assignedNet: string, remainingNet: string, matches: boolean, nets: (string | null)[] }
const preview = ref<PlanPreview | null>(null)
const previewState = ref<'idle' | 'pending' | 'ready' | 'error'>('idle')
/** A refused save: stays under the list (and is read with it) until the plan changes. */
const planError = ref<string | null>(null)
const SHARE = { percent: /^\d{1,3}([.,]\d{1,3})?$/, amount: /^\d{1,12}([.,]\d{1,2})?$/ }
/** A share as the API reads it, or null while it is empty or not a number yet (the format only; the server sums). */
function shareOf(r: Row) {
  const v = r.share.trim()
  if (!SHARE[mode.value].test(v) || /^0+([.,]0*)?$/.test(v)) return null
  const api = toApiAmount(v)
  return mode.value === 'percent' && Number.parseFloat(api) > 100 ? null : api
}
let timer: ReturnType<typeof setTimeout> | undefined
let asked = 0
const previewKey = () => (editing.value && !props.blocked ? `${mode.value}|${rows.value.map(r => r.share).join('|')}` : null)
watch(previewKey, (key, old) => {
  asked++
  clearTimeout(timer)
  preview.value = null
  if (key === null) { previewState.value = 'idle'; return }
  if (old !== undefined && old !== null) planError.value = null
  previewState.value = 'pending'
  timer = setTimeout(() => runPreview(key), 200)
}, { immediate: true })
async function runPreview(key: string) {
  const n = ++asked
  previewState.value = 'pending'
  try {
    const p = await $fetch<PlanPreview>(`/api/v1/quotes/${q.value.id}/billing-plan/preview` as string, { method: 'POST', body: { kind: mode.value, shares: rows.value.map(shareOf) } })
    if (n !== asked || key !== previewKey()) return
    preview.value = p
    previewState.value = 'ready'
  }
  catch {
    if (n === asked && key === previewKey()) previewState.value = 'error'
  }
}
function retryPreview() {
  const key = previewKey()
  if (key !== null) void runPreview(key)
}
onBeforeUnmount(() => clearTimeout(timer))
const pct = (v: string) => formatPercent(v.replace(/^-/, ''), locale.value)
const amt = (v: string) => money(v.replace(/^-/, ''), q.value.currency)
/** «Assignat 90 % (585,00 €) · Falta 10 % (65,00 €)»; once it adds up, «Assignat 100 % · quadra amb la base». Text only. */
const summary = computed(() => {
  const p = previewState.value === 'ready' ? preview.value : null
  if (!p) return null
  const percent = p.kind === 'percent'
  const assigned = percent ? t('accounting.plan.assignedPercent', { percent: pct(p.assigned), amount: amt(p.assignedNet) }) : t('accounting.plan.assignedAmount', { amount: amt(p.assigned) })
  if (p.matches) return { assigned, rest: t('accounting.plan.adds', { net: amt(p.netTotal) }), state: 'ok' as const }
  if (/^0\.0+$/.test(p.remaining)) return { assigned, rest: t('accounting.plan.unfilled'), state: 'short' as const }
  const over = p.remaining.startsWith('-')
  const rest = percent
    ? t(over ? 'accounting.plan.overPercent' : 'accounting.plan.missingPercent', { percent: pct(p.remaining), amount: amt(p.remainingNet) })
    : t(over ? 'accounting.plan.overAmount' : 'accounting.plan.missingAmount', { amount: amt(p.remaining) })
  return { assigned, rest, state: over ? 'over' as const : 'short' as const }
})

async function save() {
  if (props.blocked || saving.value) return
  // Saving no milestones removes the plan: the same question as «Treu el pla».
  if (!rows.value.length && plan.value.milestones.length) return removePlan()
  saving.value = true
  planError.value = null
  try {
    const milestones = rows.value.map(r => ({
      ...(r.id ? { id: r.id } : {}), label: r.label.trim(), [mode.value]: toApiAmount(r.share), expectedOn: r.expectedOn || null,
    }))
    const updated = await $fetch<QuoteDocument>(`/api/v1/quotes/${q.value.id}/billing-plan` as string, { method: 'PUT', body: { version: q.value.version, milestones } })
    stopEdit()
    toasts.success(t('common.saved'))
    emit('changed', updated)
  }
  catch (e) {
    // A plan the server refuses is about the whole list: said under it, not only in a passing toast.
    planError.value = message(e)
  }
  finally { saving.value = false }
}
/** «Cancel·la»: with changes, asks first (they are lost). */
async function cancelEdit() {
  if (dirty.value && !await confirm({ title: t('accounting.plan.discardTitle'), text: t('accounting.plan.discardText'), confirmLabel: t('accounting.plan.discard'), danger: true })) return
  stopEdit()
}
async function removePlan() {
  if (!await confirm({ title: t('accounting.plan.removeTitle'), text: t('accounting.plan.removeText', { n: plan.value.milestones.length }), confirmLabel: t('accounting.plan.removePlan'), danger: true })) return
  saving.value = true
  try {
    emit('changed', await $fetch<QuoteDocument>(`/api/v1/quotes/${q.value.id}/billing-plan` as string, { method: 'PUT', body: { version: q.value.version, milestones: [] } }))
    stopEdit()
    toasts.success(t('accounting.plan.removed'))
  }
  catch (e) { planError.value = message(e) }
  finally { saving.value = false }
}

// ---- invoices from the quote: the server makes the draft, the page opens it
const invoicing = ref<string | null>(null)
async function invoice(body: { milestoneId?: string, remaining?: boolean }, key: string) {
  invoicing.value = key
  try {
    const inv = await $fetch<{ id: string }>(`/api/v1/quotes/${q.value.id}/invoices` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body })
    toasts.success(t('accounting.plan.invoiceCreated'))
    await navigateTo(props.backTo ? docLink(`/accounting/invoices/${inv.id}`, props.backTo) : `/accounting/invoices/${inv.id}`)
  }
  catch (e) { toasts.error(e) }
  finally { invoicing.value = null }
}
const liveInvoices = computed(() => q.value.invoices.filter(i => i.status !== 'cancelled'))
const invoiceLink = (id: string) => (props.backTo ? docLink(`/accounting/invoices/${id}`, props.backTo) : `/accounting/invoices/${id}`)
/** Each milestone's net, only from a current check. */
const netOf = (i: number) => (mode.value === 'percent' && previewState.value === 'ready' ? preview.value?.nets[i] ?? null : null)
const planState = computed(() => (saving.value ? t('accounting.plan.saving') : dirty.value ? t('accounting.plan.unsaved') : t('accounting.plan.noChanges')))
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
        <fieldset class="flex flex-col gap-2" :aria-describedby="planError ? 'plan-summary plan-error' : 'plan-summary'">
          <legend class="sr-only">{{ t('accounting.plan.milestones') }}</legend>
          <ol class="flex flex-col gap-2">
            <li v-for="(r, i) in rows" :key="r.key" class="grid sm:grid-cols-[minmax(0,1fr)_8rem_10rem_auto] gap-2 items-start">
              <label class="form-control"><span class="label">{{ t('accounting.plan.label', { n: i + 1 }) }}</span>
                <input :id="`ms-${r.key}-label`" v-model="r.label" required maxlength="200" class="input input-sm w-full">
              </label>
              <div class="flex flex-col gap-1">
                <label class="form-control"><span class="label">{{ mode === 'percent' ? t('accounting.plan.percent') : t('accounting.plan.amount') }}</span>
                  <input v-model="r.share" required inputmode="decimal" :pattern="mode === 'percent' ? PERCENT_PATTERN : AMOUNT_PATTERN" :readonly="r.locked" :aria-describedby="[netOf(i) ? `ms-${r.key}-net` : '', r.locked ? `ms-${r.key}-locked` : ''].filter(Boolean).join(' ') || undefined" class="input input-sm w-full num">
                </label>
                <span v-if="netOf(i)" :id="`ms-${r.key}-net`" class="text-meta muted num">{{ t('accounting.plan.rowNet', { amount: money(netOf(i), q.currency) }) }}</span>
              </div>
              <label class="form-control"><span class="label">{{ t('accounting.plan.expectedOn') }}</span>
                <input v-model="r.expectedOn" type="date" class="input input-sm w-full">
              </label>
              <div class="flex gap-1 sm:pt-6">
                <button :id="`ms-${r.key}-up`" type="button" data-hold class="btn btn-ghost btn-sm btn-square" :aria-disabled="saving || undefined" :disabled="i === 0" :aria-label="t('accounting.plan.moveUp', { n: i + 1 })" @click="move(i, -1)"><AppIcon name="left" :size="16" class="rotate-90" /></button>
                <button :id="`ms-${r.key}-down`" type="button" data-hold class="btn btn-ghost btn-sm btn-square" :aria-disabled="saving || undefined" :disabled="i === rows.length - 1" :aria-label="t('accounting.plan.moveDown', { n: i + 1 })" @click="move(i, 1)"><AppIcon name="right" :size="16" class="rotate-90" /></button>
                <button type="button" data-hold class="btn btn-ghost btn-sm btn-square text-error" :aria-disabled="saving || undefined" :disabled="r.locked" :aria-label="t('accounting.plan.remove', { n: i + 1 })" @click="removeRow(i)"><AppIcon name="trash" :size="16" /></button>
              </div>
              <p v-if="r.locked" :id="`ms-${r.key}-locked`" class="text-meta muted sm:col-span-4">{{ t('accounting.plan.locked') }}</p>
            </li>
          </ol>
          <p v-if="!rows.length" class="text-sm muted">{{ t('accounting.plan.noMilestones') }}</p>
        </fieldset>
        <!-- The server's check of what is typed: assigned and missing, read out as it changes. -->
        <div id="plan-summary" role="status" aria-live="polite" class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm rounded-box bg-base-200 px-3 py-2 min-h-9">
          <span v-if="previewState === 'pending'" class="muted">{{ t('accounting.plan.recalculating') }}</span>
          <template v-else-if="previewState === 'error'">
            <span class="flex-1 min-w-40">{{ t('accounting.plan.previewFailed') }}</span>
            <button type="button" class="btn btn-sm" @click="retryPreview">{{ t('common.retry') }}</button>
          </template>
          <template v-else-if="summary">
            <span class="badge badge-sm status-pill" :class="summary.state === 'ok' ? 'pstatus-active' : summary.state === 'over' ? 'pstatus-on_hold' : 'pstatus-draft'">{{ t(`accounting.plan.state.${summary.state}`) }}</span>
            <span class="num">{{ summary.assigned }}</span><span aria-hidden="true" class="muted">·</span><span class="num font-semibold">{{ summary.rest }}</span>
          </template>
          <span v-else-if="blocked" class="muted">{{ t('accounting.plan.waitingLines') }}</span>
        </div>
        <p v-if="planError" id="plan-error" role="alert" class="text-sm text-error font-semibold -mt-1">{{ planError }}</p>
        <div class="flex flex-wrap items-center gap-2">
          <button ref="addButton" type="button" data-hold class="btn btn-sm" :aria-disabled="saving || undefined" @click="addRow"><AppIcon name="plus" :size="16" />{{ t('accounting.plan.add') }}</button>
          <button class="btn btn-primary btn-sm" :disabled="blocked" :aria-busy="saving || undefined" :aria-describedby="blocked ? 'plan-blocked' : 'plan-state'">{{ saving ? t('accounting.plan.saving') : t('common.save') }}</button>
          <button v-if="plan.milestones.length && !anyLocked" type="button" data-hold class="btn btn-ghost btn-sm text-error" :aria-disabled="saving || undefined" @click="saving || removePlan()">{{ t('accounting.plan.removePlan') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" @click="cancelEdit">{{ t('common.cancel') }}</button>
          <p id="plan-state" role="status" aria-live="polite" class="text-meta sm:ml-auto" :class="dirty || saving ? 'font-semibold' : 'muted'">{{ planState }}</p>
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
            <NuxtLink v-if="m.invoice" :to="invoiceLink(m.invoice.id)" class="link text-sm">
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
            <NuxtLink :to="invoiceLink(i.id)" class="link">{{ i.number ?? t('accounting.invoices.draftTitle') }}</NuxtLink>
            · <span class="num">{{ t('accounting.document.net') }} {{ money(i.netTotal, q.currency) }}</span>
            <span class="badge badge-sm status-pill ml-1" :class="invoiceStatusClass[i.status]">{{ t(`accounting.invoices.status.${i.status}`) }}</span>
          </li>
        </ul>
      </template>
    </div>
  </section>
</template>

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
// «Torna-ho a provar» (never the previous summary as if it were current). The check sends the milestone ids too, so it
// also says what saving would refuse about them (an invoiced milestone left out or changed, one no longer in the quote).
//
// Each opening of the form is a session: «Cancel·la», «Treu el pla» and opening it again do nothing while a save is on
// its way («Desant…»; `aria-disabled`, the focus stays), and an answer only closes the session it was sent from.
//
// A save refused because the quote changed meanwhile (`409 stale`, or a milestone invoiced or gone meanwhile; by a person
// or an agent) keeps the rows: the
// current quote is read (if that fails, «No s'ha pogut recuperar…» with «Torna-ho a provar»), the page shows it, and a
// panel says «El pressupost ha canviat. El teu pla es conserva.» with what changed in words (the base, the saved plan,
// milestones invoiced meanwhile — kept locked with their share — or no longer there) and «Revisa els canvis»: the plan
// when the edit started, the one saved now and the person's, side by side. «Desa el meu pla» checks it again with the
// server against the new version (amounts and invoiced milestones) and only then saves with that version; «Agafa el
// pla actual» drops the edit; «Continua editant» keeps it on the new version.
import { PERCENT_PATTERN, plainDecimal, type QuoteDocument, type QuoteMilestone } from '~/utils/documents'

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
/** The form's current opening: an answer sent from an earlier one never closes it. */
let session = 0
/** The saved quote the edit started from (or was last rebased on): a conflict's comparison starts here. */
interface Start { kind: 'percent' | 'amount' | null, milestones: QuoteMilestone[], netTotal: string, status: QuoteDocument['status'] }
let start: Start | null = null
const startOf = (d: QuoteDocument): Start => ({ kind: d.billingPlan.kind, milestones: d.billingPlan.milestones, netTotal: d.netTotal, status: d.status })
const shareText = (m: QuoteMilestone) => plainDecimal(m.percent ?? m.amount ?? '')
const rowsOf = (ms: QuoteMilestone[]): Row[] => ms.map(m => ({ key: m.id, id: m.id, label: m.label, share: shareText(m), expectedOn: m.expectedOn ?? '', locked: !!m.invoice }))
function startEdit() {
  if (saving.value) return
  session++
  mode.value = plan.value.kind ?? 'percent'
  rows.value = rowsOf(plan.value.milestones)
  if (!rows.value.length) rows.value = [blankRow(), blankRow()]
  snapshot.value = planKey()
  start = startOf(q.value)
  conflict.value = null
  unread.value = false
  editing.value = true
  // The button that opened the form is gone: the focus goes to the first milestone's name.
  void nextTick(focusFirst)
}
const formEl = ref<HTMLFormElement | null>(null)
const editButton = ref<HTMLButtonElement | null>(null)
const addButton = ref<HTMLButtonElement | null>(null)
const focusFirst = () => formEl.value?.querySelector<HTMLElement>('input:not([type=radio])')?.focus()
/** Leaving the form (saved, removed or cancelled): the focus goes back to «Edita el pla». */
function stopEdit() {
  session++
  editing.value = false
  planError.value = null
  conflict.value = null
  unread.value = false
  void nextTick(() => editButton.value?.focus())
}
const blankRow = (): Row => ({ key: newKey(), id: null, label: '', share: '', expectedOn: '', locked: false })
/** The plan as it would be saved, to tell whether it changed since the form opened. */
const keyOf = (m: string, rs: Row[]) => JSON.stringify([m, rs.map(r => [r.id, r.label.trim(), r.share.trim(), r.expectedOn])])
const planKey = () => keyOf(mode.value, rows.value)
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
interface PlanIssue { code: 'invalid_milestone' | 'milestone_invoiced', milestoneId: string, index: number | null }
interface PlanPreview { version: number, kind: 'percent' | 'amount', netTotal: string, assigned: string, remaining: string, assignedNet: string, remainingNet: string, matches: boolean, nets: (string | null)[], issues: PlanIssue[] }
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
// The quote's version is part of it: a quote changed meanwhile (its net, its invoiced milestones) is checked again.
const previewKey = () => (editing.value && !props.blocked ? `${q.value.version}|${mode.value}|${rows.value.map(r => `${r.id ?? ''}:${r.share}`).join('|')}` : null)
watch(previewKey, (key, old) => {
  asked++
  clearTimeout(timer)
  preview.value = null
  if (key === null) { previewState.value = 'idle'; return }
  if (old !== undefined && old !== null) planError.value = null
  previewState.value = 'pending'
  timer = setTimeout(() => runPreview(key), 200)
}, { immediate: true })
/** Asks the server about the plan as it is now; resolves with its answer only if it is still the plan on screen. */
async function runPreview(key: string) {
  const n = ++asked
  previewState.value = 'pending'
  try {
    const p = await $fetch<PlanPreview>(`/api/v1/quotes/${q.value.id}/billing-plan/preview` as string, { method: 'POST', body: { kind: mode.value, shares: rows.value.map(shareOf), ids: rows.value.map(r => r.id) } })
    if (n !== asked || key !== previewKey()) return null
    preview.value = p
    previewState.value = 'ready'
    return p
  }
  catch {
    if (n === asked && key === previewKey()) previewState.value = 'error'
    return null
  }
}
function retryPreview() {
  const key = previewKey()
  if (key !== null) void runPreview(key)
}
onBeforeUnmount(() => clearTimeout(timer))
/** What saving would refuse about the milestones, in words (from the current check). */
const issues = computed(() => {
  const p = previewState.value === 'ready' ? preview.value : null
  if (!p) return []
  return p.issues.map((x) => {
    const m = q.value.billingPlan.milestones.find(ms => ms.id === x.milestoneId)
    if (x.code === 'milestone_invoiced' && m) return t('accounting.plan.issue.invoiced', { label: m.label, share: shareShown(m) })
    return t('accounting.plan.issue.unknown', { n: (x.index ?? 0) + 1 })
  })
})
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
  // While a conflict is open, saving (Enter in a field) leads to it: it is settled first.
  if (conflict.value) { focusConflict(); return }
  // Saving no milestones removes the plan: the same question as «Treu el pla».
  if (!rows.value.length && plan.value.milestones.length) return removePlan()
  const s = session
  saving.value = true
  planError.value = null
  try {
    const milestones = rows.value.map(r => ({
      ...(r.id ? { id: r.id } : {}), label: r.label.trim(), [mode.value]: toApiAmount(r.share), expectedOn: r.expectedOn || null,
    }))
    const updated = await $fetch<QuoteDocument>(`/api/v1/quotes/${q.value.id}/billing-plan` as string, { method: 'PUT', body: { version: q.value.version, milestones } })
    if (s === session) {
      stopEdit()
      toasts.success(t('common.saved'))
    }
    emit('changed', updated)
  }
  catch (e) {
    if (s !== session) return
    if (CHANGED.has(errorCode(e))) void recover()
    // A plan the server refuses is about the whole list: said under it, not only in a passing toast.
    else planError.value = message(e)
  }
  finally { saving.value = false }
}
/** «Cancel·la»: with changes, asks first (they are lost). Not while a save is on its way: its answer decides. */
async function cancelEdit() {
  if (saving.value) return
  if (dirty.value && !await confirm({ title: t('accounting.plan.discardTitle'), text: t('accounting.plan.discardText'), confirmLabel: t('accounting.plan.discard'), danger: true })) return
  if (saving.value) return
  stopEdit()
}
async function removePlan() {
  if (saving.value) return
  if (!await confirm({ title: t('accounting.plan.removeTitle'), text: t('accounting.plan.removeText', { n: plan.value.milestones.length }), confirmLabel: t('accounting.plan.removePlan'), danger: true })) return
  if (saving.value) return
  const s = session
  saving.value = true
  planError.value = null
  try {
    const updated = await $fetch<QuoteDocument>(`/api/v1/quotes/${q.value.id}/billing-plan` as string, { method: 'PUT', body: { version: q.value.version, milestones: [] } })
    if (s === session) {
      stopEdit()
      toasts.success(t('accounting.plan.removed'))
    }
    emit('changed', updated)
  }
  catch (e) {
    if (s !== session) return
    if (CHANGED.has(errorCode(e))) void recover()
    else planError.value = message(e)
  }
  finally { saving.value = false }
}

// ---- a conflict (409 stale): the rows stay; the current quote is read and what changed is said
/** Refusals that mean the quote changed under the edit: the version (`stale`), or its milestones (invoiced or gone meanwhile). */
const CHANGED = new Set(['stale', 'milestone_invoiced', 'invalid_milestone'])
interface Conflict { notes: string[], start: Start, current: Start }
const conflict = shallowRef<Conflict | null>(null)
const conflictPanel = ref<{ focus: () => void } | null>(null)
const focusConflict = () => conflictPanel.value?.focus()
/** The current quote could not be read: said with «Torna-ho a provar»; the rows stay as they are. */
const unread = ref(false)
const recovering = ref(false)
const invoiceName = (i: { number: string | null }) => i.number ?? t('accounting.plan.conflict.draftInvoice')
const shareShown = (m: { percent: string | null, amount: string | null }) => (m.percent !== null ? `${plainDecimal(m.percent)} %` : money(m.amount, q.value.currency))
const msKey = (ms: QuoteMilestone[], kind: string | null) => JSON.stringify([kind, ms.map(m => [m.id, m.label, shareText(m), m.expectedOn])])
async function recover() {
  const s = session
  recovering.value = true
  planError.value = null
  try {
    const current = await $fetch<QuoteDocument>(`/api/v1/quotes/${q.value.id}` as string)
    if (s !== session) return
    unread.value = false
    // The page shows the quote as it is now; the plan keeps the rows and saves, if asked, with this version.
    emit('changed', current)
    if (current.status === 'rejected') { planError.value = t('accounting.plan.conflict.rejected'); return }
    openConflict(current)
  }
  catch (e) {
    if (s !== session) return
    if (errorCode(e) === 'not_found' || (e as { statusCode?: number })?.statusCode === 404) planError.value = t('accounting.plan.conflict.deleted')
    else unread.value = true
  }
  finally { recovering.value = false }
}
/** Compares the plan the edit started from, the one saved now and the rows; fits the rows to what cannot change. */
function openConflict(cur: QuoteDocument) {
  const was = start ?? startOf(cur)
  const now = startOf(cur)
  const notes: string[] = []
  if (was.status !== now.status) notes.push(t('accounting.plan.conflict.status', { status: t(`accounting.quotes.status.${now.status}`) }))
  if (was.netTotal !== now.netTotal) notes.push(t('accounting.plan.conflict.net', { before: money(was.netTotal, cur.currency), after: money(now.netTotal, cur.currency) }))
  if (msKey(was.milestones, was.kind) !== msKey(now.milestones, now.kind)) notes.push(t('accounting.plan.conflict.planChanged'))
  const ids = new Set(now.milestones.map(m => m.id))
  // Milestones no longer in the quote: kept, they are saved as new ones.
  for (const r of rows.value) {
    if (r.id && !ids.has(r.id)) {
      notes.push(t('accounting.plan.conflict.gone', { label: r.label.trim() || t('accounting.plan.label', { n: rows.value.indexOf(r) + 1 }) }))
      r.id = null
      r.locked = false
    }
  }
  // Milestones invoiced meanwhile keep their place and share (saving would be refused otherwise).
  const wasLocked = new Set(was.milestones.filter(m => m.invoice).map(m => m.id))
  const invoiced = now.milestones.filter(m => m.invoice)
  if (invoiced.length && now.kind && mode.value !== now.kind) {
    mode.value = now.kind
    notes.push(t('accounting.plan.conflict.mode', { mode: t(`accounting.plan.modes.${now.kind}`, { currency: cur.currency }) }))
  }
  for (const m of invoiced) {
    const number = invoiceName(m.invoice!)
    const row = rows.value.find(r => r.id === m.id)
    if (!row) {
      rows.value.splice(Math.min(m.position, rows.value.length), 0, { ...rowsOf([m])[0]! })
      notes.push(t('accounting.plan.conflict.restored', { label: m.label, invoice: number, share: shareShown(m) }))
      continue
    }
    const changed = row.share.trim() !== shareText(m)
    row.locked = true
    if (changed) row.share = shareText(m)
    if (!wasLocked.has(m.id) || changed) notes.push(t('accounting.plan.conflict.invoiced', { label: m.label, invoice: number, share: shareShown(m) }))
  }
  if (!notes.length) notes.push(t('accounting.plan.conflict.other'))
  conflict.value = { notes, start: was, current: now }
  void nextTick(focusConflict)
}
/** The conflict is settled: the current quote is the base from now on (a next conflict compares with it). */
function rebase() {
  const c = conflict.value
  if (c) {
    start = c.current
    // «Canvis pendents» is now measured against the plan saved now.
    if (c.current.kind) snapshot.value = keyOf(c.current.kind, rowsOf(c.current.milestones))
  }
  conflict.value = null
}
/** «Desa el meu pla»: checked again with the server against the current version first; saved only if it holds. */
async function saveMine() {
  if (saving.value || !conflict.value) return
  const key = previewKey()
  if (key === null) return
  clearTimeout(timer)
  const p = previewState.value === 'ready' && preview.value?.version === q.value.version ? preview.value : await runPreview(key)
  if (!p) { planError.value = t('accounting.plan.conflict.checkFailed'); return }
  if ((rows.value.length && !p.matches) || p.issues.length) {
    planError.value = t('accounting.plan.conflict.notValid')
    void nextTick(() => document.getElementById('plan-summary')?.focus())
    return
  }
  rebase()
  await save()
}
/** «Agafa el pla actual»: the edit is dropped; the plan is the saved one. */
function takeCurrent() {
  rebase()
  stopEdit()
}
/** «Continua editant»: the rows stay, on the current version. */
function keepEditing() {
  rebase()
  void nextTick(focusFirst)
}
/** One milestone as the comparison lists it. */
function msLine(m: { label: string, percent: string | null, amount: string | null, expectedOn: string | null }) {
  return [m.label.trim() || t('accounting.conflict.empty'), shareShown(m), m.expectedOn ? t('accounting.plan.expectedOnDay', { date: day(m.expectedOn) }) : ''].filter(Boolean).join(' · ')
}
/** The three plans of «Revisa els canvis», each milestone with what it is compared with the start. */
const comparison = computed(() => {
  const c = conflict.value
  if (!c) return []
  const startById = new Map(c.start.milestones.map(m => [m.id, m]))
  const tag = (id: string | null, line: string) => {
    const was = id ? startById.get(id) : undefined
    if (!was) return t('accounting.plan.conflict.tagNew')
    return msLine(was) === line ? null : t('accounting.plan.conflict.tagChanged')
  }
  const removed = (ids: (string | null)[]) => c.start.milestones.filter(m => !ids.includes(m.id)).map(m => m.label)
  const mine = rows.value.map(r => ({ id: r.id, label: r.label, percent: mode.value === 'percent' ? toApiAmount(r.share) || null : null, amount: mode.value === 'amount' ? toApiAmount(r.share) || null : null, expectedOn: r.expectedOn || null, invoice: null as QuoteMilestone['invoice'] }))
  const col = (key: 'start' | 'current' | 'mine', ms: { id: string | null, label: string, percent: string | null, amount: string | null, expectedOn: string | null, invoice: QuoteMilestone['invoice'] }[], compare: boolean) => ({
    key,
    title: t(`accounting.plan.conflict.columns.${key}`),
    items: ms.map((m, i) => {
      const line = msLine(m)
      // Invoiced is said where it is true now (the saved plan, and the person's rows), not of the plan at the start.
      const invoiced = !compare ? null : m.invoice ?? (m.id ? c.current.milestones.find(x => x.id === m.id)?.invoice ?? null : null)
      return { key: `${m.id ?? 'new'}-${i}`, line, tag: compare ? tag(m.id, line) : null, invoice: invoiced ? invoiceName(invoiced) : null }
    }),
    removed: compare ? removed(ms.map(m => m.id)) : [],
  })
  return [col('start', c.start.milestones, false), col('current', c.current.milestones, true), col('mine', mine, true)]
})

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
const planState = computed(() => (saving.value ? t('accounting.plan.saving') : conflict.value ? t('accounting.plan.conflict.pending') : dirty.value ? t('accounting.plan.unsaved') : t('accounting.plan.noChanges')))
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
        <!-- 409 stale: the rows stay; what changed is said, compared, and checked again before saving on the new version. -->
        <ConflictPanel v-if="conflict" id="plan-conflict" ref="conflictPanel" nested :title="t('accounting.plan.conflict.title')">
          <template #help>
            <p>{{ t('accounting.plan.conflict.help') }}</p>
            <ul class="list-disc pl-5 flex flex-col gap-0.5">
              <li v-for="(n, i) in conflict.notes" :key="i">{{ n }}</li>
            </ul>
          </template>
          <details class="group rounded-box border-[1.5px] border-[var(--line)]">
            <summary class="list-none [&::-webkit-details-marker]:hidden cursor-pointer rounded-box px-3 py-2 flex items-center gap-2 text-sm font-semibold min-h-9">
              <AppIcon name="right" :size="16" class="transition-transform group-open:rotate-90 motion-reduce:transition-none" />{{ t('accounting.plan.conflict.review') }}
            </summary>
            <div class="grid lg:grid-cols-3 gap-2 px-3 pb-3">
              <div v-for="c in comparison" :key="c.key" class="rounded-box bg-base-200 px-3 py-2 min-w-0 text-sm flex flex-col gap-1.5">
                <h4 class="text-meta font-semibold">{{ c.title }}</h4>
                <ol v-if="c.items.length" class="flex flex-col gap-1">
                  <li v-for="m in c.items" :key="m.key" class="break-words">
                    <span :class="m.tag ? 'diff-mark' : ''">{{ m.line }}</span>
                    <span v-if="m.tag" class="text-meta font-semibold"> · {{ m.tag }}</span>
                    <span v-if="m.invoice" class="text-meta muted"> · {{ t('accounting.plan.conflict.tagInvoiced', { invoice: m.invoice }) }}</span>
                  </li>
                </ol>
                <p v-else class="text-meta muted">{{ t('accounting.plan.none') }}</p>
                <p v-if="c.removed.length" class="text-meta"><span class="font-semibold">{{ t('accounting.plan.conflict.removed') }}</span> {{ c.removed.join(', ') }}</p>
              </div>
            </div>
          </details>
          <template #actions>
            <button type="button" class="btn btn-primary btn-sm" :aria-busy="saving || previewState === 'pending' || undefined" @click="saveMine">{{ t('accounting.plan.conflict.saveMine') }}</button>
            <button type="button" class="btn btn-sm" @click="takeCurrent">{{ t('accounting.plan.conflict.takeCurrent') }}</button>
            <button type="button" class="btn btn-ghost btn-sm" @click="keepEditing">{{ t('accounting.conflict.keepEditing') }}</button>
          </template>
        </ConflictPanel>
        <div v-if="unread">
          <LoadError compact :text="recovering ? t('accounting.conflict.recovering') : t('accounting.plan.conflict.unread')" @retry="recovering || recover()" />
        </div>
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
        <div id="plan-summary" role="status" aria-live="polite" tabindex="-1" class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm rounded-box bg-base-200 px-3 py-2 min-h-9 outline-offset-2">
          <span v-if="previewState === 'pending'" class="muted">{{ t('accounting.plan.recalculating') }}</span>
          <template v-else-if="previewState === 'error'">
            <span class="flex-1 min-w-40">{{ t('accounting.plan.previewFailed') }}</span>
            <button type="button" class="btn btn-sm" @click="retryPreview">{{ t('common.retry') }}</button>
          </template>
          <template v-else-if="summary">
            <span class="badge badge-sm status-pill" :class="summary.state === 'ok' ? 'pstatus-active' : summary.state === 'over' ? 'pstatus-on_hold' : 'pstatus-draft'">{{ t(`accounting.plan.state.${summary.state}`) }}</span>
            <span class="num">{{ summary.assigned }}</span><span aria-hidden="true" class="muted">·</span><span class="num font-semibold">{{ summary.rest }}</span>
            <ul v-if="issues.length" class="basis-full flex flex-col gap-0.5 font-semibold">
              <li v-for="(x, i) in issues" :key="i" class="flex items-start gap-1.5"><AppIcon name="warn" :size="16" class="shrink-0 mt-0.5" />{{ x }}</li>
            </ul>
          </template>
          <span v-else-if="blocked" class="muted">{{ t('accounting.plan.waitingLines') }}</span>
        </div>
        <p v-if="planError" id="plan-error" role="alert" class="text-sm text-error font-semibold -mt-1">{{ planError }}</p>
        <div class="flex flex-wrap items-center gap-2">
          <button ref="addButton" type="button" data-hold class="btn btn-sm" :aria-disabled="saving || undefined" @click="addRow"><AppIcon name="plus" :size="16" />{{ t('accounting.plan.add') }}</button>
          <!-- A conflict has one way on: its panel. «Desa» comes back once it is settled. -->
          <button v-if="conflict" type="button" class="btn btn-primary btn-sm" aria-describedby="plan-state" @click="focusConflict">{{ t('accounting.conflict.review') }}</button>
          <button v-else class="btn btn-primary btn-sm" :disabled="blocked" :aria-busy="saving || undefined" :aria-describedby="blocked ? 'plan-blocked' : 'plan-state'">{{ saving ? t('accounting.plan.saving') : t('common.save') }}</button>
          <button v-if="plan.milestones.length && !anyLocked" type="button" data-hold class="btn btn-ghost btn-sm text-error" :aria-disabled="saving || undefined" :aria-describedby="saving ? 'plan-state' : undefined" @click="removePlan">{{ t('accounting.plan.removePlan') }}</button>
          <!-- Not while saving: the answer closes the form (or says what is wrong); the focus stays here. -->
          <button type="button" data-hold class="btn btn-ghost btn-sm" :aria-disabled="saving || undefined" :aria-describedby="saving ? 'plan-state' : undefined" @click="cancelEdit">{{ t('common.cancel') }}</button>
          <p id="plan-state" role="status" aria-live="polite" class="text-meta sm:ml-auto" :class="dirty || saving || conflict ? 'font-semibold' : 'muted'">{{ planState }}</p>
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

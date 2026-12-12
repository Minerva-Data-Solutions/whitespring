<script setup lang="ts">
// A project template (project-templates OR-5): its structure, edited as lists — milestones and tasks with days from
// the start, roles instead of people — its contract and budget (amounts only with the finance permission), and its
// rules (created paused). Reordering uses «up» and «down» buttons, never drag and drop. Its creator or an admin edits,
// shares and archives it; the rest of the team reads it and uses it.
// As a service (v0.37.0, offer-to-project OR-8): phases with a tone, tasks chained with «Després de» and a lag in
// working days (fixed, range or open), parallel tasks, waits for a payment, a payment plan in percent and, with the
// accounting flag only, the quote lines «Crea el pressupost» fills in. Dates are never computed here: the server
// computes them when a project is prepared. The strip at the top shows the service as the offer will.
import { DOCUMENT_UNITS, PERCENT_PATTERN, QUANTITY_PATTERN, plainDecimal } from '~/utils/documents'
interface Tpl {
  id: string, name: string, description: string | null, createdByName: string, mine: boolean, canManage: boolean, shared: boolean, archived: boolean
  currency: string | null, contractType: 'fixed_price' | 'hourly' | 'hour_bank', billingIncrementMinutes: number, budgetMinutes: number | null
  agreedAmount?: string | null, hourlyAmount?: string | null, hourBank: { includedMinutes: number, monthlyFee?: string | null } | null
  roles: string[]
  milestones: { key: string, title: string, offsetDays: number | null, tone: PhaseTone | null }[]
  tasks: {
    key: string, parentKey: string | null, milestoneKey: string | null, title: string, description: string | null, priority: 'low' | 'normal' | 'high' | 'urgent', estimateMinutes: number | null, dueOffsetDays: number | null, role: string | null
    afterKey: string | null, lagMinDays: number | null, lagMaxDays: number | null, parallel: boolean, paymentKey: string | null
  }[]
  payments: { key: string, label: string, percent: string, moment: PaymentMoment, milestoneKey: string | null, offsetDays: number | null }[]
  quoteLines?: { catalogItemId?: string | null, description?: string, quantity: string, unit?: string, unitPrice?: string, discountPercent?: string | null }[] | null
  automations: { id: string, name: string, rule: Record<string, unknown> }[]
  version: number
}
type Priority = Tpl['tasks'][number]['priority']
interface Role { uid: number, name: string, was: string | null }
interface DraftMilestone { key: string, title: string, offset: string, tone: PhaseTone | '' }
type LagType = 'fix' | 'range' | 'open'
interface DraftTask {
  key: string, parentKey: string, milestoneKey: string, title: string, description: string, priority: Priority, estimate: string, offset: string, roleUid: string
  afterKey: string, lagType: LagType, lagMin: string, lagMax: string, parallel: boolean, paymentKey: string
}
interface DraftPayment { key: string, label: string, percent: string, moment: PaymentMoment, milestoneKey: string, offset: string }
/** A quote line; `catalogItemId` and `discountPercent` are kept as they came (this editor does not change them). */
interface DraftLine { uid: number, catalogItemId: string | null, description: string, quantity: string, unit: string, unitPrice: string, discountPercent: string | null }

const { t, te } = useI18n()
const route = useRoute()
const toasts = useToasts()
const me = useMe()
const { confirm } = useConfirm()
const id = String(route.params.id)
const finance = computed(() => !!me.value?.canViewFinance)
/** Quote lines are accounting: without the flag the API neither returns them nor takes them (omitted = kept). */
const accounting = computed(() => !!me.value?.canManageAccounting)
const { data: tpl, refresh, error } = await useFetch<Tpl>(`/api/v1/project-templates/${id}`)
useHead({ title: () => tpl.value?.name ?? t('projectTemplates.title') })
const PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const

const str = (n: number | null | undefined) => (n == null ? '' : String(n))
const hours = (m: number | null | undefined) => (m == null ? '' : String(Math.round((m / 60) * 100) / 100))
const toMinutes = (h: string) => (h.trim() === '' ? null : Math.round(Number(h.replace(',', '.')) * 60))
const toInt = (s: string) => (s.trim() === '' ? null : Math.trunc(Number(s)))
const amount = (s: string) => (s.trim() === '' ? null : toApiAmount(s))

let uid = 0
const draft = reactive({
  name: '', description: '', currency: '', contractType: 'fixed_price' as Tpl['contractType'], increment: 15, budgetHours: '',
  agreedAmount: '', hourlyAmount: '', bankHours: '', bankFee: '',
  roles: [] as Role[], milestones: [] as DraftMilestone[], tasks: [] as DraftTask[], automations: [] as Tpl['automations'],
  payments: [] as DraftPayment[], lines: [] as DraftLine[],
})
/** Fixed: one value (no maximum or the same); range: a maximum above the minimum; open: no minimum. */
function lagType(k: Tpl['tasks'][number]): LagType {
  if (k.lagMinDays == null) return k.afterKey ? 'open' : 'fix'
  return k.lagMaxDays != null && k.lagMaxDays > k.lagMinDays ? 'range' : 'fix'
}
/** What the server refused, by row (`task:<key>`, `payment:<key>`, `line:<uid>`, `plan`), shown next to the fields. */
const issues = ref<Record<string, string[]>>({})
const snapshot = ref('')
/** The version the draft was copied from: what a save says it builds on (a newer one on the server is a conflict). */
const baseVersion = ref(0)
/** Someone else changed the template while this draft had unsaved edits: the draft stays, the reader chooses. */
const conflict = ref(false)
function reset(x: Tpl) {
  const roles = x.roles.map(name => ({ uid: ++uid, name, was: name }))
  const roleUid = (name: string | null) => String(roles.find(r => r.name === name)?.uid ?? '')
  Object.assign(draft, {
    name: x.name, description: x.description ?? '', currency: x.currency ?? '', contractType: x.contractType, increment: x.billingIncrementMinutes,
    budgetHours: hours(x.budgetMinutes), agreedAmount: x.agreedAmount ?? '', hourlyAmount: x.hourlyAmount ?? '',
    bankHours: hours(x.hourBank?.includedMinutes), bankFee: x.hourBank?.monthlyFee ?? '',
    roles, automations: [...x.automations],
    milestones: x.milestones.map(m => ({ key: m.key, title: m.title, offset: str(m.offsetDays), tone: m.tone ?? '' })),
    tasks: x.tasks.map(k => ({
      key: k.key, parentKey: k.parentKey ?? '', milestoneKey: k.milestoneKey ?? '', title: k.title, description: k.description ?? '', priority: k.priority, estimate: hours(k.estimateMinutes), offset: str(k.dueOffsetDays), roleUid: roleUid(k.role),
      afterKey: k.afterKey ?? '', lagType: lagType(k), lagMin: str(k.lagMinDays), lagMax: str(k.lagMaxDays ?? k.lagMinDays), parallel: k.parallel, paymentKey: k.paymentKey ?? '',
    })),
    payments: x.payments.map(p => ({ key: p.key, label: p.label, percent: plainDecimal(p.percent), moment: p.moment, milestoneKey: p.milestoneKey ?? '', offset: str(p.offsetDays) })),
    lines: (x.quoteLines ?? []).map(l => ({
      uid: ++uid, catalogItemId: l.catalogItemId ?? null, description: l.description ?? '', quantity: plainDecimal(l.quantity), unit: l.unit ?? (l.catalogItemId ? '' : 'unit'),
      unitPrice: plainDecimal(l.unitPrice), discountPercent: l.discountPercent ?? null,
    })),
  })
  issues.value = {}
  snapshot.value = JSON.stringify(draft)
  baseVersion.value = x.version
  conflict.value = false
}
const dirty = computed(() => snapshot.value !== '' && JSON.stringify(draft) !== snapshot.value)
// The draft follows the server only while it has no unsaved edits; otherwise what was typed is never overwritten.
watch(tpl, (x) => { if (x && !dirty.value) reset(x) }, { immediate: true })
const discard = useDiscard()
onBeforeRouteLeave(() => discard(dirty.value))
const onUnload = (e: BeforeUnloadEvent) => { if (dirty.value) e.preventDefault() }
onMounted(() => window.addEventListener('beforeunload', onUnload))
onBeforeUnmount(() => window.removeEventListener('beforeunload', onUnload))
async function cancelEdits() { if (tpl.value && await discard(dirty.value)) reset(tpl.value) }
const editable = computed(() => !!tpl.value?.canManage && !tpl.value.archived)

// ---- lists (keys stay stable: tasks point to milestones and parents by key)
function nextKey(prefix: string, used: string[]) {
  let n = used.length + 1
  while (used.includes(`${prefix}${n}`)) n++
  return `${prefix}${n}`
}
function move<T>(list: T[], i: number, by: -1 | 1) {
  const j = i + by
  if (j < 0 || j >= list.length) return
  ;[list[i], list[j]] = [list[j]!, list[i]!]
}
/** A new row takes the focus, so the keyboard goes straight to its first field. */
async function focusLast(list: string) {
  await nextTick()
  const inputs = document.querySelectorAll<HTMLInputElement>(`[data-list="${list}"] input:not([type=number])`)
  inputs[inputs.length - 1]?.focus()
}
function addRole() { draft.roles.push({ uid: ++uid, name: '', was: null }); void focusLast('roles') }
function removeRole(i: number) {
  const r = draft.roles[i]!
  draft.tasks.forEach((x) => { if (x.roleUid === String(r.uid)) x.roleUid = '' })
  draft.roles.splice(i, 1)
}
function addMilestone() { draft.milestones.push({ key: nextKey('m', draft.milestones.map(m => m.key)), title: '', offset: '', tone: '' }); void focusLast('milestones') }
function removeMilestone(i: number) {
  const k = draft.milestones[i]!.key
  draft.tasks.forEach((x) => { if (x.milestoneKey === k) x.milestoneKey = '' })
  draft.payments.forEach((p) => { if (p.milestoneKey === k) p.milestoneKey = '' }) // its select asks for another phase
  draft.milestones.splice(i, 1)
}
function addTask() {
  draft.tasks.push({
    key: nextKey('t', draft.tasks.map(x => x.key)), parentKey: '', milestoneKey: '', title: '', description: '', priority: 'normal', estimate: '', offset: '', roleUid: '',
    afterKey: '', lagType: 'fix', lagMin: '', lagMax: '', parallel: false, paymentKey: '',
  })
  void focusLast('tasks')
}
function removeTask(i: number) {
  const k = draft.tasks[i]!.key
  draft.tasks.forEach((x) => {
    if (x.parentKey === k) x.parentKey = ''
    if (x.afterKey === k) x.afterKey = '' // it goes back to days from the start
  })
  draft.tasks.splice(i, 1)
}
/** A subtask never follows another task, and nothing follows a subtask: the chain is of top-level tasks. */
function onParent(x: DraftTask) {
  if (!x.parentKey) return
  x.afterKey = ''
  draft.tasks.forEach((y) => { if (y.afterKey === x.key) y.afterKey = '' })
}
/** Choosing «Després de» starts with a fixed lag of one working day. */
function onAfter(x: DraftTask) {
  if (x.afterKey && x.lagType === 'fix' && x.lagMin === '') { x.lagMin = '1'; x.lagMax = '1' }
}
/** A range starts a few days wider than its minimum, so it does not read back as a fixed lag. */
function onLagType(x: DraftTask) {
  const min = toInt(x.lagMin) ?? 0
  if (x.lagType === 'range' && (toInt(x.lagMax) ?? 0) <= min) x.lagMax = String(min + 3)
  if (x.lagType !== 'open' && x.lagMin === '') x.lagMin = String(min)
}
/** Tasks `x` may follow: top-level, not itself and not one that already comes after it (that would be a cycle). */
function afterOptions(x: DraftTask) {
  const later = new Set([x.key])
  for (let grew = true; grew;) {
    grew = false
    for (const y of draft.tasks) if (y.afterKey && later.has(y.afterKey) && !later.has(y.key)) { later.add(y.key); grew = true }
  }
  return draft.tasks.filter(p => !p.parentKey && !later.has(p.key))
}
const titleOf = (k: string) => label(draft.tasks.find(x => x.key === k)?.title ?? '')
function addPayment() {
  draft.payments.push({ key: nextKey('p', draft.payments.map(p => p.key)), label: '', percent: '', moment: 'on_win', milestoneKey: '', offset: '' })
  void focusLast('payments')
}
function removePayment(i: number) {
  const k = draft.payments[i]!.key
  draft.tasks.forEach((x) => { if (x.paymentKey === k) x.paymentKey = '' })
  draft.payments.splice(i, 1)
}
const paymentName = (p: DraftPayment, i: number) => p.label.trim() || t('projectTemplates.service.paymentN', { n: i + 1 })
const waitName = (k: string) => { const i = draft.payments.findIndex(p => p.key === k); return i < 0 ? '' : paymentName(draft.payments[i]!, i) }
const pctText = (p: string) => `${Number(p.replace(',', '.')).toLocaleString('ca', { maximumFractionDigits: 3 })} %`
/** The running sum in thousandths (integers: no float drift); the server checks it again (`payment_plan_mismatch`). */
const sum = computed(() => draft.payments.reduce((a, p) => a + Math.round((Number(p.percent.replace(',', '.')) || 0) * 1000), 0))
const sumText = computed(() => (sum.value / 1000).toLocaleString('ca', { maximumFractionDigits: 3 }))
const offBy = computed(() => (Math.abs(100_000 - sum.value) / 1000).toLocaleString('ca', { maximumFractionDigits: 3 }))
function addLine() { draft.lines.push({ uid: ++uid, catalogItemId: null, description: '', quantity: '1', unit: 'unit', unitPrice: '', discountPercent: null }); void focusLast('lines') }
/** The service as the offer shows it: phases in their tones and the plan in words. */
const stripPhases = computed(() => draft.milestones.map(m => ({ key: m.key, title: label(m.title), tone: m.tone || null })))
const stripPayments = computed(() => draft.payments.filter(p => p.percent.trim()).map(p => ({ label: p.label, percent: p.percent.replace(',', '.'), moment: p.moment, milestoneKey: p.milestoneKey || null })))
const issueText = (code: string) => (te(`projectTemplates.service.issue.${code}`) ? t(`projectTemplates.service.issue.${code}`) : t('projectTemplates.service.issue.generic'))
/** The server's paths (`tasks.3.afterKey`) become rows by key, so moving a row afterwards keeps its message on it. */
function mapIssues(e: unknown, sent: { tasks: string[], payments: string[], lines: number[] }) {
  const data = (e as { data?: { data?: { code?: string, issues?: { path: string, code: string }[], keys?: string[] } } }).data?.data
  const out: Record<string, string[]> = {}
  const add = (row: string, code: string) => { (out[row] ??= []).includes(issueText(code)) || out[row].push(issueText(code)) }
  if (data?.code === 'dependency_cycle') for (const k of data.keys ?? []) add(`task:${k}`, 'dependency_cycle')
  for (const x of data?.issues ?? []) {
    const [list, at] = x.path.split('.')
    const i = Number(at)
    if (list === 'payments' && at === undefined) add('plan', x.code)
    else if (list === 'tasks' && sent.tasks[i]) add(`task:${sent.tasks[i]}`, x.code)
    else if (list === 'payments' && sent.payments[i]) add(`payment:${sent.payments[i]}`, x.code)
    else if (list === 'quoteLines' && sent.lines[i] != null) add(`line:${sent.lines[i]}`, x.code)
  }
  issues.value = out
}
/** A parent is a top-level task other than itself; a task with subtasks cannot become a subtask (one level). */
const parents = (x: DraftTask) => draft.tasks.filter(p => p.key !== x.key && !p.parentKey)
const hasChildren = (x: DraftTask) => draft.tasks.some(c => c.parentKey === x.key)
const label = (s: string) => s.trim() || t('projectTemplates.untitled')

// ---- save
const saving = ref(false)
async function save() {
  if (!tpl.value || saving.value) return
  const roleName = (u: string) => draft.roles.find(r => String(r.uid) === u)?.name.trim() || null
  // A renamed role keeps its rules: `role:<old>` becomes `role:<new>`.
  const renames = draft.roles.filter(r => r.was && r.was !== r.name.trim()).map(r => [`"role:${r.was}"`, JSON.stringify(`role:${r.name.trim()}`)] as const)
  const automations = draft.automations.map((a) => {
    let rule = JSON.stringify(a.rule)
    for (const [from, to] of renames) rule = rule.split(from).join(to)
    return { name: a.name, rule: JSON.parse(rule) }
  })
  const hourBank = draft.contractType === 'hour_bank' && draft.bankHours.trim() !== ''
    ? { includedMinutes: toMinutes(draft.bankHours)!, ...(finance.value ? { monthlyFee: amount(draft.bankFee) } : {}) }
    : null
  const days = (s: string) => toInt(s) ?? 0
  const lag = (x: DraftTask) => (!x.afterKey || x.lagType === 'open'
    ? { lagMinDays: null, lagMaxDays: null }
    : { lagMinDays: days(x.lagMin), lagMaxDays: x.lagType === 'range' ? Math.max(days(x.lagMax), days(x.lagMin)) : null })
  const sent = { tasks: draft.tasks.map(x => x.key), payments: draft.payments.map(p => p.key), lines: draft.lines.map(l => l.uid) }
  issues.value = {}
  saving.value = true
  try {
    await $fetch(`/api/v1/project-templates/${id}` as string, {
      method: 'PUT',
      body: {
        version: baseVersion.value, name: draft.name, description: draft.description.trim() || null, currency: draft.currency.trim().toUpperCase() || null,
        contractType: draft.contractType, billingIncrementMinutes: draft.increment, budgetMinutes: toMinutes(draft.budgetHours), hourBank,
        ...(finance.value ? { agreedAmount: draft.contractType === 'fixed_price' ? amount(draft.agreedAmount) : null, hourlyAmount: draft.contractType === 'fixed_price' ? null : amount(draft.hourlyAmount) } : {}),
        roles: draft.roles.map(r => r.name.trim()).filter(Boolean),
        milestones: draft.milestones.map(m => ({ key: m.key, title: m.title, offsetDays: toInt(m.offset), tone: m.tone || null })),
        tasks: draft.tasks.map(x => ({
          key: x.key, parentKey: x.parentKey || null, milestoneKey: x.milestoneKey || null, title: x.title, description: x.description.trim() || null,
          priority: x.priority, estimateMinutes: toMinutes(x.estimate), dueOffsetDays: toInt(x.offset), role: roleName(x.roleUid),
          afterKey: (!x.parentKey && x.afterKey) || null, ...lag(x), parallel: x.parallel, paymentKey: x.paymentKey || null,
        })),
        payments: draft.payments.map(p => ({
          key: p.key, label: p.label, percent: p.percent.trim().replace(',', '.'), moment: p.moment,
          milestoneKey: p.moment === 'phase_end' ? p.milestoneKey || null : null, offsetDays: p.moment === 'date' ? toInt(p.offset) : null,
        })),
        // Omitted without the accounting flag: the stored lines are kept.
        ...(accounting.value
          ? {
              quoteLines: draft.lines.length
                ? draft.lines.map(l => ({
                    ...(l.catalogItemId ? { catalogItemId: l.catalogItemId } : {}), ...(l.description.trim() ? { description: l.description.trim() } : {}),
                    quantity: l.quantity.trim().replace(',', '.'), ...(l.unit ? { unit: l.unit } : {}), ...(l.unitPrice.trim() ? { unitPrice: toApiAmount(l.unitPrice) } : {}),
                    ...(l.discountPercent ? { discountPercent: l.discountPercent } : {}),
                  }))
                : null,
            }
          : {}),
        automations,
      },
    })
    toasts.success(t('common.saved'))
    await refresh()
    if (tpl.value) reset(tpl.value) // saved: the draft is the server's again
  }
  catch (e) {
    toasts.error(e)
    mapIssues(e, sent)
    // Any failure keeps what was typed. A conflict also loads the server's version, shown next to the draft.
    if (errorCode(e) === 'stale') { await refresh(); conflict.value = true }
  }
  finally { saving.value = false }
}

// ---- share, archive
async function act(path: string, body?: Record<string, unknown>) {
  try {
    await $fetch(`/api/v1/project-templates/${id}/${path}` as string, { method: 'POST', body })
    await refresh()
    // Sharing and archiving do not touch what the draft edits: unsaved edits now build on the new version.
    if (dirty.value && tpl.value) baseVersion.value = tpl.value.version
    return true
  }
  catch (e) { toasts.error(e); return false }
}
async function share() { if (await act('share')) toasts.success(t('projectTemplates.shareDone')) }
async function unshare() {
  if (await confirm({ title: t('projectTemplates.unshareTitle'), text: t('projectTemplates.unshareText'), confirmLabel: t('projectTemplates.unshare') })) await act('unshare')
}
async function archive(archived: boolean) {
  if (archived && !await confirm({ title: t('projectTemplates.archiveTitle'), text: t('projectTemplates.archiveText'), confirmLabel: t('projectTemplates.archive'), danger: true })) return
  if (await act('archive', { archived })) toasts.success(t('common.saved'))
}
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <LoadError v-if="error" @retry="refresh()" />
    <template v-else-if="tpl">
      <PageHeader :title="tpl.name" :back="{ to: '/projects?tab=templates', label: t('projectTemplates.title') }">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
          <span class="badge badge-sm" :class="tpl.shared ? 'badge-outline' : 'badge-ghost'"><AppIcon v-if="!tpl.shared" name="lock" :size="12" />{{ tpl.shared ? t('projectTemplates.shared') : t('projectTemplates.private') }}</span>
          <span v-if="tpl.archived" class="badge badge-sm badge-ghost">{{ t('projectTemplates.archived') }}</span>
          <span v-if="!tpl.mine">{{ t('projectTemplates.by', { name: tpl.createdByName }) }}</span>
        </div>
        <template #actions>
          <NuxtLink v-if="!tpl.archived" :to="`/projects?template=${tpl.id}`" class="btn btn-primary btn-sm gap-2"><AppIcon name="plus" :size="16" />{{ t('projectTemplates.useIt') }}</NuxtLink>
          <template v-if="tpl.canManage">
            <button v-if="!tpl.archived && !tpl.shared" type="button" class="btn btn-sm" @click="share">{{ t('projectTemplates.share') }}</button>
            <button v-if="!tpl.archived && tpl.shared" type="button" class="btn btn-ghost btn-sm" @click="unshare">{{ t('projectTemplates.unshare') }}</button>
            <button v-if="tpl.archived" type="button" class="btn btn-sm" @click="archive(false)">{{ t('projectTemplates.unarchive') }}</button>
            <button v-else type="button" class="btn btn-ghost btn-sm" @click="archive(true)">{{ t('projectTemplates.archive') }}</button>
          </template>
        </template>
      </PageHeader>
      <p v-if="tpl.archived" class="text-sm rounded-field border border-(--edge) bg-[var(--tone-sand)] px-3 py-2" role="status">{{ t('projectTemplates.archivedNote') }}</p>
      <p v-else-if="!tpl.canManage" class="text-sm muted">{{ t('projectTemplates.readOnly') }}</p>
      <p v-else-if="!tpl.shared" class="text-sm muted">{{ t('projectTemplates.privateNote') }}</p>

      <div v-if="conflict" role="alert" class="alert alert-warning flex flex-col items-start gap-2 text-sm">
        <p class="font-medium">{{ t('projectView.conflict') }}</p>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="btn btn-sm" @click="tpl && reset(tpl)">{{ t('projectView.loadServer') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" @click="tpl && (baseVersion = tpl.version, conflict = false)">{{ t('projectView.keepMine') }}</button>
        </div>
      </div>
      <section class="card bg-base-100" aria-labelledby="tpl-strip">
        <div class="card-body gap-2">
          <h2 id="tpl-strip" class="card-title text-base">{{ t('projectTemplates.service.previewTitle') }}</h2>
          <ServiceStrip :phases="stripPhases" :payments="stripPayments" />
        </div>
      </section>
      <form class="flex flex-col gap-4 sm:gap-6" v-submit="save">
        <fieldset :disabled="!editable" class="contents">
          <section class="card bg-base-100" aria-labelledby="tpl-general">
            <div class="card-body gap-4">
              <h2 id="tpl-general" class="card-title">{{ t('projectTemplates.general') }}</h2>
              <label class="form-control max-w-xl"><span class="label">{{ t('common.name') }}</span><input v-model="draft.name" required maxlength="200" class="input input-sm w-full"></label>
              <label class="form-control"><span class="label">{{ t('common.description') }} <span class="font-normal muted">(Markdown)</span></span><textarea v-model="draft.description" rows="4" maxlength="20000" class="textarea textarea-sm w-full" /></label>
            </div>
          </section>

          <section class="card bg-base-100" aria-labelledby="tpl-contract">
            <div class="card-body gap-4">
              <h2 id="tpl-contract" class="card-title">{{ t('projectTemplates.contract') }}</h2>
              <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <label class="form-control"><span class="label">{{ t('hourly.contractType') }}</span>
                  <select v-model="draft.contractType" class="select select-sm w-full">
                    <option v-for="c in ['fixed_price', 'hourly', 'hour_bank'] as const" :key="c" :value="c">{{ t(`hourly.${c}`) }}</option>
                  </select>
                </label>
                <label v-if="draft.contractType !== 'fixed_price'" class="form-control"><span class="label">{{ t('hourly.rounding') }}</span>
                  <select v-model.number="draft.increment" class="select select-sm w-full">
                    <option v-for="m in [1, 6, 15, 30]" :key="m" :value="m">{{ t('hourly.roundTo', { n: m }, m) }}</option>
                  </select>
                </label>
                <label class="form-control"><span class="label">{{ t('projectTemplates.currency') }}</span>
                  <input v-model="draft.currency" maxlength="3" pattern="[A-Za-z]{3}" class="input input-sm w-full uppercase" aria-describedby="tpl-currency-help">
                  <span id="tpl-currency-help" class="text-meta muted mt-1">{{ t('projectTemplates.currencyHelp') }}</span>
                </label>
                <label class="form-control"><span class="label">{{ t('projectTemplates.budgetHours') }}</span><input v-model="draft.budgetHours" type="number" min="0" step="0.25" class="input input-sm w-full"></label>
                <template v-if="draft.contractType === 'hour_bank'">
                  <label class="form-control"><span class="label">{{ t('projectTemplates.includedHours') }}</span><input v-model="draft.bankHours" type="number" min="0" step="0.25" class="input input-sm w-full"></label>
                </template>
                <template v-if="finance">
                  <label v-if="draft.contractType === 'fixed_price'" class="form-control"><span class="label">{{ t('projectTemplates.agreedAmount') }}</span><input v-model="draft.agreedAmount" inputmode="decimal" :pattern="AMOUNT_PATTERN" class="input input-sm w-full"></label>
                  <label v-else class="form-control"><span class="label">{{ t('projectTemplates.hourlyAmount') }}</span><input v-model="draft.hourlyAmount" inputmode="decimal" :pattern="AMOUNT_PATTERN" class="input input-sm w-full"></label>
                  <label v-if="draft.contractType === 'hour_bank'" class="form-control"><span class="label">{{ t('projectTemplates.monthlyFee') }}</span><input v-model="draft.bankFee" inputmode="decimal" :pattern="AMOUNT_PATTERN" class="input input-sm w-full"></label>
                </template>
              </div>
              <p v-if="!finance" class="text-sm muted">{{ t('projectTemplates.noFinance') }}</p>
            </div>
          </section>

          <section class="card bg-base-100" aria-labelledby="tpl-roles">
            <div class="card-body gap-3">
              <h2 id="tpl-roles" class="card-title">{{ t('projectTemplates.roles') }}</h2>
              <p class="text-sm muted">{{ t('projectTemplates.rolesHelp') }}</p>
              <ul class="flex flex-col gap-2" data-list="roles">
                <li v-for="(r, i) in draft.roles" :key="r.uid" class="flex gap-2 items-center max-w-md">
                  <input v-model="r.name" required maxlength="60" class="input input-sm w-full" :aria-label="t('projectTemplates.roleName', { n: i + 1 })">
                  <button v-if="editable" type="button" class="btn btn-ghost btn-sm btn-square" :aria-label="t('projectTemplates.removeItem', { name: label(r.name) })" @click="removeRole(i)"><AppIcon name="trash" :size="16" /></button>
                </li>
              </ul>
              <div v-if="editable"><button type="button" class="btn btn-sm gap-2" @click="addRole"><AppIcon name="plus" :size="16" />{{ t('projectTemplates.addRole') }}</button></div>
            </div>
          </section>

          <section class="card bg-base-100" aria-labelledby="tpl-milestones">
            <div class="card-body gap-3">
              <h2 id="tpl-milestones" class="card-title">{{ t('projectTemplates.milestones') }}</h2>
              <p class="text-sm muted">{{ t('projectTemplates.offsetHelp') }}</p>
              <ol class="flex flex-col gap-2" data-list="milestones">
                <li v-for="(m, i) in draft.milestones" :key="m.key" class="flex flex-wrap gap-2 items-end py-2 border-t border-[var(--line)] first:border-t-0">
                  <label class="form-control flex-1 basis-56"><span class="label">{{ t('projectTemplates.titleField') }}</span><input v-model="m.title" required maxlength="300" class="input input-sm w-full"></label>
                  <label class="form-control w-24"><span class="label">{{ t('projectTemplates.offsetDays') }}</span><input v-model="m.offset" type="number" min="-3650" max="3650" step="1" class="input input-sm w-full"></label>
                  <div v-if="editable" class="flex gap-1">
                    <button type="button" class="btn btn-ghost btn-sm btn-square" :disabled="i === 0" :aria-label="t('projectTemplates.moveUp', { name: label(m.title) })" @click="move(draft.milestones, i, -1)"><AppIcon name="left" :size="16" class="rotate-90" /></button>
                    <button type="button" class="btn btn-ghost btn-sm btn-square" :disabled="i === draft.milestones.length - 1" :aria-label="t('projectTemplates.moveDown', { name: label(m.title) })" @click="move(draft.milestones, i, 1)"><AppIcon name="right" :size="16" class="rotate-90" /></button>
                    <button type="button" class="btn btn-ghost btn-sm btn-square" :aria-label="t('projectTemplates.removeItem', { name: label(m.title) })" @click="removeMilestone(i)"><AppIcon name="trash" :size="16" /></button>
                  </div>
                  <!-- The phase's colour: always with its name; «Automàtic» takes the tone of its position. -->
                  <fieldset class="basis-full flex flex-wrap items-center gap-1.5">
                    <legend class="text-meta muted mb-1">{{ t('projectTemplates.service.tone', { name: label(m.title) }) }}</legend>
                    <label v-for="tone in ['', ...PHASE_TONES] as const" :key="tone" class="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-(--edge) px-2 py-0.5 text-xs cursor-pointer has-[:checked]:font-semibold has-[:checked]:outline-2 has-[:checked]:outline-(--edge) has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-(--focus)" :style="{ background: `var(--tone-${tone || toneAt(null, i)})` }">
                      <input v-model="m.tone" type="radio" :name="`tone-${m.key}`" :value="tone" class="radio radio-xs">
                      {{ tone ? t(`projectTemplates.service.tones.${tone}`) : t('projectTemplates.service.toneAuto', { tone: t(`projectTemplates.service.tones.${toneAt(null, i)}`) }) }}
                    </label>
                  </fieldset>
                </li>
              </ol>
              <div v-if="editable"><button type="button" class="btn btn-sm gap-2" @click="addMilestone"><AppIcon name="plus" :size="16" />{{ t('projectTemplates.addMilestone') }}</button></div>
            </div>
          </section>

          <section class="card bg-base-100" aria-labelledby="tpl-payments">
            <div class="card-body gap-3">
              <h2 id="tpl-payments" class="card-title">{{ t('projectTemplates.service.payments') }}</h2>
              <p class="text-sm muted">{{ t('projectTemplates.service.paymentsHelp') }}</p>
              <p v-if="!draft.payments.length" class="text-sm muted">{{ t('projectTemplates.service.noPayments') }}</p>
              <ol class="flex flex-col" data-list="payments">
                <li v-for="(p, i) in draft.payments" :key="p.key" class="flex flex-col gap-1 py-2 border-t border-[var(--line)] first:border-t-0">
                  <div class="flex flex-wrap gap-2 items-end">
                    <label class="form-control flex-1 basis-48"><span class="label">{{ t('projectTemplates.service.paymentLabel') }}</span><input v-model="p.label" required maxlength="200" class="input input-sm w-full"></label>
                    <label class="form-control w-24"><span class="label">{{ t('projectTemplates.service.percent') }}</span><input v-model="p.percent" required inputmode="decimal" :pattern="PERCENT_PATTERN" class="input input-sm w-full"></label>
                    <label class="form-control w-48"><span class="label">{{ t('projectTemplates.service.moment') }}</span>
                      <select v-model="p.moment" class="select select-sm w-full">
                        <option v-for="mo in PAYMENT_MOMENTS" :key="mo" :value="mo">{{ t(`projectTemplates.service.momentOption.${mo}`) }}</option>
                      </select>
                    </label>
                    <label v-if="p.moment === 'phase_end'" class="form-control w-48"><span class="label">{{ t('projectTemplates.service.phase') }}</span>
                      <select v-model="p.milestoneKey" required class="select select-sm w-full">
                        <option value="" disabled>{{ t('projectTemplates.service.pickPhase') }}</option>
                        <option v-for="m in draft.milestones" :key="m.key" :value="m.key">{{ label(m.title) }}</option>
                      </select>
                    </label>
                    <label v-if="p.moment === 'date'" class="form-control w-24"><span class="label">{{ t('projectTemplates.offsetDays') }}</span><input v-model="p.offset" required type="number" min="-3650" max="3650" step="1" class="input input-sm w-full"></label>
                    <div v-if="editable" class="flex gap-1">
                      <button type="button" class="btn btn-ghost btn-sm btn-square" :disabled="i === 0" :aria-label="t('projectTemplates.moveUp', { name: paymentName(p, i) })" @click="move(draft.payments, i, -1)"><AppIcon name="left" :size="16" class="rotate-90" /></button>
                      <button type="button" class="btn btn-ghost btn-sm btn-square" :disabled="i === draft.payments.length - 1" :aria-label="t('projectTemplates.moveDown', { name: paymentName(p, i) })" @click="move(draft.payments, i, 1)"><AppIcon name="right" :size="16" class="rotate-90" /></button>
                      <button type="button" class="btn btn-ghost btn-sm btn-square" :aria-label="t('projectTemplates.removeItem', { name: paymentName(p, i) })" @click="removePayment(i)"><AppIcon name="trash" :size="16" /></button>
                    </div>
                  </div>
                  <p v-if="p.moment === 'phase_end' && !draft.milestones.length" class="text-meta muted">{{ t('projectTemplates.service.noPhasesYet') }}</p>
                  <ul v-if="issues[`payment:${p.key}`]" class="text-sm font-semibold flex flex-col gap-0.5">
                    <li v-for="(msg, j) in issues[`payment:${p.key}`]" :key="j" class="flex items-start gap-1.5"><AppIcon name="warn" :size="16" class="shrink-0 mt-0.5" />{{ msg }}</li>
                  </ul>
                </li>
              </ol>
              <!-- The sum, and a warning in place while it is not 100 %: the server refuses the plan otherwise. -->
              <div v-if="draft.payments.length" role="status" class="text-sm flex flex-wrap items-center gap-x-3 gap-y-1">
                <span class="font-semibold tabular-nums">{{ t('projectTemplates.service.sum', { sum: sumText }) }}</span>
                <span v-if="sum < 100_000" class="flex items-center gap-1.5 rounded-field border border-(--edge) bg-[var(--tone-sand)] px-2 py-0.5"><AppIcon name="warn" :size="14" />{{ t('projectTemplates.service.sumMissing', { n: offBy }) }}</span>
                <span v-else-if="sum > 100_000" class="flex items-center gap-1.5 rounded-field border border-(--edge) bg-[var(--tone-sand)] px-2 py-0.5"><AppIcon name="warn" :size="14" />{{ t('projectTemplates.service.sumOver', { n: offBy }) }}</span>
              </div>
              <ul v-if="issues.plan" class="text-sm font-semibold flex flex-col gap-0.5">
                <li v-for="(msg, j) in issues.plan" :key="j" class="flex items-start gap-1.5"><AppIcon name="warn" :size="16" class="shrink-0 mt-0.5" />{{ msg }}</li>
              </ul>
              <div v-if="editable"><button type="button" class="btn btn-sm gap-2" @click="addPayment"><AppIcon name="plus" :size="16" />{{ t('projectTemplates.service.addPayment') }}</button></div>
            </div>
          </section>

          <section v-if="accounting" class="card bg-base-100" aria-labelledby="tpl-lines">
            <div class="card-body gap-3">
              <h2 id="tpl-lines" class="card-title">{{ t('projectTemplates.service.quoteLines') }}</h2>
              <p class="text-sm muted">{{ t('projectTemplates.service.quoteLinesHelp') }}</p>
              <p v-if="!draft.lines.length" class="text-sm muted">{{ t('projectTemplates.service.noQuoteLines') }}</p>
              <ol class="flex flex-col" data-list="lines">
                <li v-for="(l, i) in draft.lines" :key="l.uid" class="flex flex-col gap-1 py-2 border-t border-[var(--line)] first:border-t-0">
                  <div class="flex flex-wrap gap-2 items-end">
                    <label class="form-control flex-1 basis-56"><span class="label">{{ t('projectTemplates.service.lineDescription') }}<span v-if="l.catalogItemId" class="font-normal muted"> ({{ t('projectTemplates.service.fromCatalog') }})</span></span><input v-model="l.description" :required="!l.catalogItemId" maxlength="2000" class="input input-sm w-full"></label>
                    <label class="form-control w-24"><span class="label">{{ t('projectTemplates.service.quantity') }}</span><input v-model="l.quantity" required inputmode="decimal" :pattern="QUANTITY_PATTERN" class="input input-sm w-full"></label>
                    <label class="form-control w-28"><span class="label">{{ t('projectTemplates.service.unit') }}</span>
                      <select v-model="l.unit" class="select select-sm w-full">
                        <option v-if="l.catalogItemId" value="">{{ t('projectTemplates.service.fromCatalog') }}</option>
                        <option v-for="u in DOCUMENT_UNITS" :key="u" :value="u">{{ t(`accounting.units.${u}`) }}</option>
                      </select>
                    </label>
                    <label class="form-control w-32"><span class="label">{{ t('projectTemplates.service.unitPrice') }}</span><input v-model="l.unitPrice" :required="!l.catalogItemId" inputmode="decimal" :pattern="AMOUNT_PATTERN" class="input input-sm w-full"></label>
                    <button v-if="editable" type="button" class="btn btn-ghost btn-sm btn-square" :aria-label="t('projectTemplates.removeItem', { name: l.description.trim() || t('projectTemplates.service.lineN', { n: i + 1 }) })" @click="draft.lines.splice(i, 1)"><AppIcon name="trash" :size="16" /></button>
                  </div>
                  <ul v-if="issues[`line:${l.uid}`]" class="text-sm font-semibold flex flex-col gap-0.5">
                    <li v-for="(msg, j) in issues[`line:${l.uid}`]" :key="j" class="flex items-start gap-1.5"><AppIcon name="warn" :size="16" class="shrink-0 mt-0.5" />{{ msg }}</li>
                  </ul>
                </li>
              </ol>
              <div v-if="editable"><button type="button" class="btn btn-sm gap-2" @click="addLine"><AppIcon name="plus" :size="16" />{{ t('projectTemplates.service.addQuoteLine') }}</button></div>
            </div>
          </section>

          <section class="card bg-base-100" aria-labelledby="tpl-tasks">
            <div class="card-body gap-3">
              <h2 id="tpl-tasks" class="card-title">{{ t('projectTemplates.tasks') }}</h2>
              <ol class="flex flex-col" data-list="tasks">
                <li v-for="(x, i) in draft.tasks" :key="x.key" class="flex flex-col gap-2 py-3 border-t border-[var(--line)] first:border-t-0" :class="{ 'sm:pl-8': x.parentKey }">
                  <div class="flex flex-wrap gap-2 items-end">
                    <label class="form-control flex-1 basis-56"><span class="label">{{ t('projectTemplates.titleField') }}</span><input v-model="x.title" required maxlength="300" class="input input-sm w-full"></label>
                    <label v-if="!x.parentKey" class="form-control w-48"><span class="label">{{ t('projectTemplates.service.after') }}</span>
                      <select v-model="x.afterKey" class="select select-sm w-full" @change="onAfter(x)">
                        <option value="">{{ t('projectTemplates.service.afterNone') }}</option>
                        <option v-for="o in afterOptions(x)" :key="o.key" :value="o.key">{{ label(o.title) }}</option>
                      </select>
                    </label>
                    <label v-if="!x.afterKey || x.parentKey" class="form-control w-24"><span class="label">{{ t('projectTemplates.offsetDays') }}</span><input v-model="x.offset" type="number" min="-3650" max="3650" step="1" class="input input-sm w-full"></label>
                    <label class="form-control w-40"><span class="label">{{ t('projectTemplates.role') }}</span>
                      <select v-model="x.roleUid" class="select select-sm w-full">
                        <option value="">{{ t('projectTemplates.noRole') }}</option>
                        <option v-for="r in draft.roles.filter(r => r.name.trim())" :key="r.uid" :value="String(r.uid)">{{ r.name }}</option>
                      </select>
                    </label>
                    <div v-if="editable" class="flex gap-1">
                      <button type="button" class="btn btn-ghost btn-sm btn-square" :disabled="i === 0" :aria-label="t('projectTemplates.moveUp', { name: label(x.title) })" @click="move(draft.tasks, i, -1)"><AppIcon name="left" :size="16" class="rotate-90" /></button>
                      <button type="button" class="btn btn-ghost btn-sm btn-square" :disabled="i === draft.tasks.length - 1" :aria-label="t('projectTemplates.moveDown', { name: label(x.title) })" @click="move(draft.tasks, i, 1)"><AppIcon name="right" :size="16" class="rotate-90" /></button>
                      <button type="button" class="btn btn-ghost btn-sm btn-square" :aria-label="t('projectTemplates.removeItem', { name: label(x.title) })" @click="removeTask(i)"><AppIcon name="trash" :size="16" /></button>
                    </div>
                  </div>
                  <!-- The lag after the task it follows, in working days from its due date: fixed, a range or open. -->
                  <fieldset v-if="x.afterKey && !x.parentKey" class="flex flex-wrap items-end gap-x-4 gap-y-2 rounded-field border border-[var(--line)] px-3 pb-2.5 pt-1 text-sm">
                    <legend class="px-1 text-meta muted">{{ t('projectTemplates.service.lagLegend', { name: titleOf(x.afterKey) }) }}</legend>
                    <div class="flex flex-wrap gap-x-3 gap-y-1" role="radiogroup" :aria-label="t('projectTemplates.service.lagKind')">
                      <label v-for="k in (['fix', 'range', 'open'] as const)" :key="k" class="label cursor-pointer gap-1.5">
                        <input v-model="x.lagType" type="radio" :name="`lag-${x.key}`" :value="k" class="radio radio-xs" @change="onLagType(x)">
                        <span><span class="font-semibold text-base-content">{{ t(`projectTemplates.service.lagType.${k}`) }}</span> <span class="muted">{{ t(`projectTemplates.service.lagTypeHelp.${k}`) }}</span></span>
                      </label>
                    </div>
                    <label v-if="x.lagType !== 'open'" class="form-control w-28"><span class="label">{{ x.lagType === 'range' ? t('projectTemplates.service.lagMin') : t('projectTemplates.service.lagDays') }}</span>
                      <input v-model="x.lagMin" required type="number" min="0" max="365" step="1" class="input input-sm w-full">
                    </label>
                    <label v-if="x.lagType === 'range'" class="form-control w-28"><span class="label">{{ t('projectTemplates.service.lagMax') }}</span>
                      <input v-model="x.lagMax" required type="number" :min="toInt(x.lagMin) ?? 0" max="365" step="1" class="input input-sm w-full">
                    </label>
                    <p class="basis-full text-meta muted">{{ t(`projectTemplates.service.lagHelp.${x.lagType}`, { name: titleOf(x.afterKey) }) }}</p>
                  </fieldset>
                  <ul v-if="issues[`task:${x.key}`]" class="text-sm font-semibold flex flex-col gap-0.5">
                    <li v-for="(msg, j) in issues[`task:${x.key}`]" :key="j" class="flex items-start gap-1.5"><AppIcon name="warn" :size="16" class="shrink-0 mt-0.5" />{{ msg }}</li>
                  </ul>
                  <details class="text-sm">
                    <summary class="cursor-pointer w-fit py-1"><span class="muted">{{ t('projectTemplates.more') }}</span>
                      <span v-if="x.parallel" class="badge badge-sm badge-outline ml-2">{{ t('projectTemplates.service.parallel') }}</span>
                      <span v-if="x.paymentKey" class="badge badge-sm badge-outline ml-2 gap-1"><AppIcon name="wallet" :size="12" />{{ t('projectTemplates.service.waitsChip', { name: waitName(x.paymentKey) }) }}</span>
                    </summary>
                    <div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-2">
                      <label class="form-control"><span class="label">{{ t('tasks.parent') }}</span>
                        <select v-model="x.parentKey" class="select select-sm w-full" :disabled="hasChildren(x)" @change="onParent(x)">
                          <option value="">{{ t('projectTemplates.noParent') }}</option>
                          <option v-for="p in parents(x)" :key="p.key" :value="p.key">{{ label(p.title) }}</option>
                        </select>
                      </label>
                      <label class="form-control"><span class="label">{{ t('projectTemplates.service.phase') }}</span>
                        <select v-model="x.milestoneKey" class="select select-sm w-full">
                          <option value="">{{ t('projectTemplates.noMilestone') }}</option>
                          <option v-for="m in draft.milestones" :key="m.key" :value="m.key">{{ label(m.title) }}</option>
                        </select>
                      </label>
                      <label class="form-control"><span class="label">{{ t('tasks.priority') }}</span>
                        <select v-model="x.priority" class="select select-sm w-full">
                          <option v-for="p in PRIORITIES" :key="p" :value="p">{{ t(`tasks.priorities.${p}`) }}</option>
                        </select>
                      </label>
                      <label class="form-control"><span class="label">{{ t('projectTemplates.estimateHours') }}</span><input v-model="x.estimate" type="number" min="0" step="0.25" class="input input-sm w-full"></label>
                      <label class="form-control"><span class="label">{{ t('projectTemplates.service.waits') }}</span>
                        <select v-model="x.paymentKey" class="select select-sm w-full">
                          <option value="">{{ t('projectTemplates.service.waitsNone') }}</option>
                          <option v-for="(p, j) in draft.payments" :key="p.key" :value="p.key">{{ paymentName(p, j) }}{{ p.percent.trim() ? ` · ${pctText(p.percent)}` : '' }}</option>
                        </select>
                      </label>
                      <div class="form-control sm:col-span-full">
                        <label class="label cursor-pointer gap-2 w-fit"><input v-model="x.parallel" type="checkbox" class="checkbox checkbox-sm" :aria-describedby="`parallel-help-${x.key}`"><span class="text-base-content">{{ t('projectTemplates.service.parallel') }}</span></label>
                        <span :id="`parallel-help-${x.key}`" class="text-meta muted">{{ t('projectTemplates.service.parallelHelp') }}</span>
                      </div>
                      <label class="form-control sm:col-span-full"><span class="label">{{ t('common.description') }} <span class="font-normal muted">(Markdown)</span></span><textarea v-model="x.description" rows="3" maxlength="20000" class="textarea textarea-sm w-full" /></label>
                    </div>
                  </details>
                </li>
              </ol>
              <div v-if="editable"><button type="button" class="btn btn-sm gap-2" @click="addTask"><AppIcon name="plus" :size="16" />{{ t('projectTemplates.addTask') }}</button></div>
            </div>
          </section>

          <section class="card bg-base-100" aria-labelledby="tpl-automations">
            <div class="card-body gap-3">
              <h2 id="tpl-automations" class="card-title">{{ t('projectTemplates.automations') }}</h2>
              <p class="text-sm muted">{{ t('projectTemplates.automationsHelp') }}</p>
              <p v-if="!draft.automations.length" class="text-sm muted">{{ t('projectTemplates.noAutomations') }}</p>
              <ul v-else class="flex flex-col gap-1">
                <li v-for="(a, i) in draft.automations" :key="a.id" class="flex items-center gap-2 text-sm">
                  <span class="mr-auto">{{ a.name }}</span>
                  <button v-if="editable" type="button" class="btn btn-ghost btn-sm btn-square" :aria-label="t('projectTemplates.removeItem', { name: a.name })" @click="draft.automations.splice(i, 1)"><AppIcon name="trash" :size="16" /></button>
                </li>
              </ul>
            </div>
          </section>
        </fieldset>

        <div v-if="editable" class="flex flex-wrap items-center gap-3 sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] lg:bottom-0 bg-base-200/95 py-3 z-10">
          <button class="btn btn-primary btn-sm" :disabled="saving || !dirty">{{ t('common.save') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" :disabled="!dirty" @click="cancelEdits">{{ t('common.cancel') }}</button>
          <span v-if="dirty" class="text-sm muted" role="status">{{ t('projectTemplates.dirty') }}</span>
        </div>
      </form>
    </template>
  </div>
</template>

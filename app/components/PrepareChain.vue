<script setup lang="ts">
// «Prepara el projecte» (v0.37.0, offer-to-project OR-7): the service's plan as ONE vertical chain that is both timeline
// and task list. Phases are lanes in their tone (always with their name), a gap's height grows with the lag in working
// days (fixed = line, range = soft band, open = hatched «per programar»), payments sit where they become due. Editing is
// secondary and works with buttons and the keyboard: a gap opens Fix / Rang / Obert with − +, a task opens its options
// (date, title, person, add after, remove), ‹ › moves a date one day, phase names are editable, «Desfés» instead of
// confirmations. Every edit asks the server again with `preview` (debounced; only the latest answer counts): the browser
// never computes a date of the chain. The page passes how to preview and how to create (offer won, or project pending).
export interface PlanPhase { key: string, title: string, dueDate: string | null, tone: string, offsetDays: number | null }
export interface PlanTask {
  key: string, parentKey: string | null, milestoneKey: string | null, title: string, dueDate: string | null, role: string | null, assigneeId: string | null, assigneeName: string | null
  priority: 'low' | 'normal' | 'high' | 'urgent', estimateMinutes: number | null, dueOffsetDays: number | null, afterKey: string | null, lagMinDays: number | null, lagMaxDays: number | null
  parallel: boolean, paymentKey: string | null, pinned: boolean, unscheduled: 'open_lag' | 'after_unscheduled' | null, warnings: ('lag_too_short' | 'lag_exceeded' | 'non_working_day')[]
}
export interface PlanPayment { key: string, label: string, percent: string, moment: 'on_win' | 'phase_end' | 'project_end' | 'date', milestoneKey: string | null, dueDate: string | null }
export interface PlanPreview { milestones: PlanPhase[], tasks: PlanTask[], payments: PlanPayment[] }
export interface PlanWarning { code: string, count?: number, role?: string, automation?: string }
export interface PlanAnswer { preview: PlanPreview | null, warnings: PlanWarning[] }
/** A task as sent back: the template's shape, `dueDate` only when pinned by hand, `assigneeId` only when changed. */
interface Edit {
  key: string, parentKey: string | null, milestoneKey: string | null, title: string, priority: PlanTask['priority'], estimateMinutes: number | null, dueOffsetDays: number | null
  role: string | null, afterKey: string | null, lagMinDays: number | null, lagMaxDays: number | null, parallel: boolean, paymentKey: string | null
  dueDate?: string | null, assigneeId?: string | null
}
interface Phase { key: string, title: string, offsetDays: number | null, tone: string }
export interface PlanBody { startDate: string | null, roles: Record<string, string | null>, milestones?: Phase[], tasks?: Edit[] }

const props = defineProps<{
  initialStart?: string | null
  /** An offer with a service cannot be won without a start date. */
  startRequired?: boolean
  preview: (body: PlanBody & { preview: true }) => Promise<PlanAnswer>
  create: (body: PlanBody, idempotencyKey: string) => Promise<void>
}>()
const { t, locale } = useI18n()
const toasts = useToasts()
const message = useErrorMessage()
const { data: people } = await useRead<{ id: string, name: string }[]>('/api/v1/users', { default: () => [] })

// ---------- State: what is sent; the last good answer: what is drawn
const state = reactive({ startDate: props.initialStart ?? '', roles: {} as Record<string, string | null>, milestones: [] as Phase[], tasks: [] as Edit[] })
const loaded = ref(false)
const plan = shallowRef<PlanPreview | null>(null)
// The plan's own warnings (a role nobody plays, no working week, automations left out). The offer's budget wins, so the
// template's amounts never apply here; the start date has its own message.
const SKIP = new Set(['amounts_not_copied', 'hour_bank_without_fee', 'no_start_date'])
const planWarnings = shallowRef<PlanWarning[]>([])
const warningText = (w: PlanWarning) => w.code === 'moved_to_workday' || w.code === 'payment_wait_omitted'
  ? t(`projectTemplates.warning.${w.code}`, { count: w.count ?? 0 }, w.count ?? 0)
  : t(`projectTemplates.warning.${w.code}`, { role: w.role ?? '', automation: w.automation ?? '' })
const pending = ref(false)
const loadError = ref(false)
const chainError = ref<string | null>(null)
const live = ref('')
const history = ref<{ snap: string, label: string }[]>([])
const creating = ref(false)
let createKey: string | null = null

const body = (): PlanBody => ({
  startDate: state.startDate || null,
  roles: { ...state.roles },
  ...(loaded.value ? { milestones: state.milestones.map(m => ({ ...m })), tasks: state.tasks.map(x => ({ ...x })) } : {}),
})

let seq = 0
let timer: ReturnType<typeof setTimeout> | undefined
function schedule() {
  createKey = null
  clearTimeout(timer)
  pending.value = true
  timer = setTimeout(run, 250)
}
async function run() {
  const n = ++seq
  pending.value = true
  try {
    const res = await props.preview({ ...body(), preview: true })
    if (n !== seq || !res.preview) return
    if (!loaded.value) {
      state.milestones = res.preview.milestones.map(m => ({ key: m.key, title: m.title, offsetDays: m.offsetDays, tone: m.tone }))
      state.tasks = res.preview.tasks.map(x => ({
        key: x.key, parentKey: x.parentKey, milestoneKey: x.milestoneKey, title: x.title, priority: x.priority, estimateMinutes: x.estimateMinutes, dueOffsetDays: x.dueOffsetDays,
        role: x.role, afterKey: x.afterKey, lagMinDays: x.lagMinDays, lagMaxDays: x.lagMaxDays, parallel: x.parallel, paymentKey: x.paymentKey,
      }))
      loaded.value = true
    }
    plan.value = res.preview
    planWarnings.value = res.warnings.filter(w => !SKIP.has(w.code))
    chainError.value = null
    loadError.value = false
  }
  catch (e) {
    if (n !== seq) return
    const code = errorCode(e)
    if (!plan.value) loadError.value = true
    if (code === 'dependency_cycle' || code === 'validation_error') chainError.value = message(e)
    else toasts.error(e)
  }
  finally { if (n === seq) pending.value = false }
}
onMounted(run)
onBeforeUnmount(() => clearTimeout(timer))

/** Every edit: remember the state before it (for «Desfés»), apply it, say it, ask the server again. */
function edit(label: string, fn: () => void) {
  history.value.push({ snap: JSON.stringify(state), label })
  if (history.value.length > 50) history.value.shift()
  fn()
  live.value = label
  schedule()
}
function undo() {
  const h = history.value.pop()
  if (!h) return
  Object.assign(state, JSON.parse(h.snap))
  live.value = t('prepare.undone', { what: h.label })
  schedule()
}

// ---------- Reading the answer
const byKey = computed(() => new Map((plan.value?.tasks ?? []).map(x => [x.key, x])))
const taskOf = (key: string) => state.tasks.find(x => x.key === key)
const titleOf = (key: string | null) => (key ? taskOf(key)?.title ?? '' : '')
const top = computed(() => state.tasks.filter(x => !x.parentKey))
const subsOf = (key: string) => state.tasks.filter(x => x.parentKey === key)
const toneOf = (m: Phase, i: number) => `var(--tone-${toneAt(m.tone, i)})`
const lanes = computed(() => {
  const known = new Set(state.milestones.map(m => m.key))
  const out = state.milestones.map((m, i) => ({ phase: m as Phase | null, index: i, tasks: top.value.filter(x => x.milestoneKey === m.key) }))
  const loose = top.value.filter(x => !x.milestoneKey || !known.has(x.milestoneKey))
  if (loose.length) out.push({ phase: null, index: out.length, tasks: loose })
  return out
})
/** The tasks in the order the chain draws them (for «the previous one» and the numbers). */
const drawn = computed(() => lanes.value.flatMap(l => l.tasks))
const numberOf = (key: string) => drawn.value.findIndex(x => x.key === key) + 1
const payments = computed(() => plan.value?.payments ?? [])
const paysAt = (where: 'start' | 'end' | string) => payments.value.filter((p) => {
  const phaseKnown = !!p.milestoneKey && state.milestones.some(m => m.key === p.milestoneKey)
  if (where === 'start') return p.moment === 'on_win'
  if (where === 'end') return p.moment === 'project_end' || p.moment === 'date' || (p.moment === 'phase_end' && !phaseKnown)
  return p.moment === 'phase_end' && p.milestoneKey === where
})
const day = (d: string) => formatDay(d, locale.value)
const pct = (p: string) => `${Number(p).toLocaleString(locale.value, { maximumFractionDigits: 3 })} %`
const momentWords = (p: PlanPayment) => (p.moment === 'phase_end'
  ? t('offer.moment.phase_end', { phase: state.milestones.find(m => m.key === p.milestoneKey)?.title ?? '' })
  : p.moment === 'date' && p.dueDate ? t('prepare.payOn', { date: day(p.dueDate) }) : t(`offer.moment.${p.moment}`))
const payLabel = (key: string | null) => payments.value.find(p => p.key === key)?.label ?? ''
const waitingFor = (p: PlanPayment) => state.tasks.filter(x => x.paymentKey === p.key).map(x => `«${x.title}»`).join(', ')
const datesOf = (keys: Set<string>) => (plan.value?.tasks ?? []).filter(x => keys.has(x.key) && x.dueDate).map(x => x.dueDate!).sort()
const phaseRange = (l: { tasks: Edit[] }) => {
  const keys = new Set(l.tasks.flatMap(x => [x.key, ...subsOf(x.key).map(s => s.key)]))
  const ds = datesOf(keys)
  if (!ds.length) return ''
  return ds.length > 1 && ds[0] !== ds[ds.length - 1] ? `${formatDay(ds[0]!, locale.value, undefined, false)} → ${formatDay(ds[ds.length - 1]!, locale.value, undefined, false)}` : formatDay(ds[0]!, locale.value, undefined, false)
}
const endDate = computed(() => {
  const ds = top.value.map(x => byKey.value.get(x.key)?.dueDate ?? null)
  return ds.length && ds.every(Boolean) ? (ds as string[]).sort().pop()! : null
})
const unscheduled = computed(() => (plan.value?.tasks ?? []).filter(x => x.unscheduled))
const warningCount = computed(() => (plan.value?.tasks ?? []).reduce((n, x) => n + x.warnings.length, 0))
const roleList = computed(() => [...new Set(state.tasks.map(x => x.role).filter((r): r is string => !!r))])
const roleCount = (r: string) => state.tasks.filter(x => x.role === r).length
const personName = (id: string | null | undefined) => people.value.find(p => p.id === id)?.name ?? ''

// ---------- Ids for focus (keys are free text)
const base = useId()
const ids = new Map<string, number>()
const idOf = (key: string, part: string) => {
  if (!ids.has(key)) ids.set(key, ids.size)
  return `${base}-${part}-${ids.get(key)}`
}
const focus = (id: string) => nextTick(() => document.getElementById(id)?.focus())

// ---------- Gaps: the lag before a task
type GapKind = 'start' | 'manual' | 'fix' | 'range' | 'open'
const kindOf = (x: Edit): GapKind => (x.dueDate ? 'manual' : !x.afterKey ? 'start' : x.lagMinDays == null ? 'open' : x.lagMaxDays != null && x.lagMaxDays > x.lagMinDays ? 'range' : 'fix')
const K = 7, BASE = 18, OPEN_H = 64, CAP = 15
const cap = (n: number | null) => Math.min(Math.max(n ?? 0, 0), CAP)
function gapStyle(x: Edit) {
  const k = kindOf(x)
  if (k === 'open') return { '--h': `${OPEN_H}px`, '--band': '0px' }
  if (k === 'manual') return { '--h': `${BASE}px`, '--band': '0px' }
  if (k === 'start') return { '--h': `${BASE + K * cap(x.dueOffsetDays)}px`, '--band': '0px' }
  if (k === 'range') return { '--h': `${BASE + K * cap(x.lagMaxDays)}px`, '--band': `${K * (cap(x.lagMaxDays) - cap(x.lagMinDays)) + 4}px` }
  return { '--h': `${BASE + K * cap(x.lagMinDays)}px`, '--band': '0px' }
}
function gapLabel(x: Edit) {
  const k = kindOf(x)
  let s: string
  if (k === 'manual') s = t('prepare.gap.manual')
  else if (k === 'start') s = x.dueOffsetDays == null ? t('prepare.gap.noDay') : t('prepare.gap.fromStart', { n: x.dueOffsetDays }, x.dueOffsetDays)
  else if (k === 'open') s = t('prepare.gap.open')
  else if (k === 'range') s = t('prepare.gap.range', { min: x.lagMinDays, max: x.lagMaxDays })
  else s = x.lagMinDays === 0 ? t('prepare.gap.sameDay') : t('prepare.gap.fix', { n: x.lagMinDays }, x.lagMinDays!)
  // A branch: say which task it follows when that is not the one drawn just above.
  const i = drawn.value.findIndex(d => d.key === x.key)
  if (x.afterKey && drawn.value[i - 1]?.key !== x.afterKey) s = t('prepare.gap.after', { lag: s, task: titleOf(x.afterKey) })
  return s
}
const gapOpen = ref<string | null>(null)
const panelOpen = ref<string | null>(null)
function toggleGap(key: string) {
  gapOpen.value = gapOpen.value === key ? null : key
  panelOpen.value = null
}
function closeGap(key: string) { gapOpen.value = null; focus(idOf(key, 'gap')) }
function setLagType(x: Edit, type: 'fix' | 'range' | 'open') {
  if (kindOf(x) === type) return
  edit(t('prepare.did.lag', { task: x.title }), () => {
    const min = x.lagMinDays ?? 0
    if (type === 'fix') { x.lagMinDays = min; x.lagMaxDays = null }
    else if (type === 'range') { x.lagMinDays = min; x.lagMaxDays = min + 2 }
    else { x.lagMinDays = null; x.lagMaxDays = null }
  })
}
function setLagValue(x: Edit, field: 'lagMinDays' | 'lagMaxDays' | 'dueOffsetDays', raw: number) {
  const lo = field === 'dueOffsetDays' ? -3650 : 0
  const hi = field === 'dueOffsetDays' ? 3650 : 365
  let v = Math.min(Math.max(Math.trunc(Number.isFinite(raw) ? raw : 0), lo), hi)
  if (field === 'lagMaxDays') v = Math.max(v, (x.lagMinDays ?? 0) + 1)
  if (x[field] === v) return
  edit(t('prepare.did.lag', { task: x.title }), () => {
    x[field] = v
    if (field === 'lagMinDays' && x.lagMaxDays != null && x.lagMaxDays <= v) x.lagMaxDays = v + 1
  })
}

// ---------- Tasks
function togglePanel(key: string, focusPart?: string) {
  panelOpen.value = panelOpen.value === key && !focusPart ? null : key
  gapOpen.value = null
  adding.value = null
  if (focusPart) focus(idOf(key, focusPart))
}
function closePanel(key: string) { panelOpen.value = null; adding.value = null; focus(idOf(key, 'title-btn')) }
function rename(x: Edit, e: Event) {
  const el = e.target as HTMLInputElement
  const v = el.value.trim()
  if (!v) { el.value = x.title; toasts.warning(t('prepare.titleRequired')); return }
  if (v !== x.title) edit(t('prepare.did.rename', { task: v }), () => { x.title = v })
}
function pin(x: Edit, date: string | null) {
  if ((x.dueDate ?? null) === date) return
  edit(date ? t('prepare.did.pin', { task: x.title, date: day(date) }) : t('prepare.did.unpin', { task: x.title }), () => {
    if (date) x.dueDate = date
    else delete x.dueDate
  })
}
function nudge(x: Edit, by: 1 | -1) {
  const d = byKey.value.get(x.key)?.dueDate
  if (d) pin(x, addDays(d, by))
}
/** '' = the role's person (nothing sent), '-' = nobody, else a person. */
const assigneeValue = (x: Edit) => (x.assigneeId === undefined ? '' : x.assigneeId === null ? '-' : x.assigneeId)
function setAssignee(x: Edit, v: string) {
  if (v === assigneeValue(x)) return
  edit(t('prepare.did.person', { task: x.title }), () => {
    if (v === '') delete x.assigneeId
    else x.assigneeId = v === '-' ? null : v
  })
}
function remove(x: Edit) {
  const i = drawn.value.findIndex(d => d.key === x.key)
  const next = drawn.value[i + 1] ?? drawn.value[i - 1]
  edit(t('prepare.did.remove', { task: x.title }), () => {
    // Whoever followed it now follows what it followed, with its own lag; its subtasks go with it.
    for (const f of state.tasks) {
      if (f.afterKey !== x.key) continue
      f.afterKey = x.afterKey
      if (!x.afterKey) { f.dueOffsetDays = x.dueOffsetDays; f.lagMinDays = null; f.lagMaxDays = null }
    }
    state.tasks = state.tasks.filter(f => f.key !== x.key && f.parentKey !== x.key)
  })
  panelOpen.value = null
  if (next) focus(idOf(next.key, 'title-btn'))
}
const adding = ref<string | null>(null)
const newTitle = ref('')
let seqNew = 0
function startAdd(x: Edit) { adding.value = x.key; newTitle.value = ''; focus(idOf(x.key, 'new')) }
function add(x: Edit) {
  const title = newTitle.value.trim()
  if (!title) { toasts.warning(t('prepare.titleRequired')); focus(idOf(x.key, 'new')); return }
  let key: string
  do key = `new-${++seqNew}`; while (taskOf(key))
  edit(t('prepare.did.add', { task: title }), () => {
    // Into the chain right after it, the same day (lag 0, fixed): whoever followed it now follows the new one.
    for (const f of state.tasks) if (f.afterKey === x.key && !f.parentKey) f.afterKey = key
    const at = state.tasks.findIndex(f => f.key === x.key)
    let end = at + 1
    while (state.tasks[end]?.parentKey === x.key) end++
    state.tasks.splice(end, 0, { key, parentKey: null, milestoneKey: x.milestoneKey, title, priority: 'normal', estimateMinutes: null, dueOffsetDays: null, role: x.role, afterKey: x.key, lagMinDays: 0, lagMaxDays: null, parallel: false, paymentKey: null })
  })
  adding.value = null
  panelOpen.value = null
  focus(idOf(key, 'title-btn'))
}

// ---------- Phases, start, people
const renaming = ref<string | null>(null)
function startRename(m: Phase) { renaming.value = m.key; focus(idOf(m.key, 'phase-input')) }
function renamePhase(m: Phase, e: Event) {
  if (renaming.value !== m.key) return
  const v = (e.target as HTMLInputElement).value.trim()
  renaming.value = null
  if (v && v !== m.title) edit(t('prepare.did.phase', { phase: v }), () => { m.title = v })
  focus(idOf(m.key, 'phase-btn'))
}
function setStart(e: Event) {
  const v = (e.target as HTMLInputElement).value
  if (v !== state.startDate) edit(v ? t('prepare.did.start', { date: day(v) }) : t('prepare.did.noStart'), () => { state.startDate = v })
}
function setRole(r: string, e: Event) {
  const v = (e.target as HTMLSelectElement).value || null
  edit(t('prepare.did.role', { role: r }), () => { state.roles[r] = v })
}

// ---------- Creating
const canCreate = computed(() => !!plan.value && !creating.value && !pending.value && !chainError.value && (!props.startRequired || !!state.startDate))
async function create() {
  if (!canCreate.value) return
  creating.value = true
  createKey ??= newKey()
  try { await props.create(body(), createKey) }
  catch (e) { toasts.error(e) }
  finally { creating.value = false }
}
function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape') return
  if (gapOpen.value) { closeGap(gapOpen.value); e.preventDefault() }
  else if (panelOpen.value) { closePanel(panelOpen.value); e.preventDefault() }
}
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6" @keydown="onKey">
    <div class="sr-only" role="status" aria-live="polite">{{ live }}</div>
    <LoadError v-if="loadError && !plan" @retry="run()" />
    <p v-else-if="!plan" class="muted" role="status">{{ t('prepare.loading') }}</p>
    <template v-else>
      <!-- When and who -->
      <section class="card bg-base-100" :aria-labelledby="`${base}-when`">
        <div class="card-body gap-5">
          <div class="start-grid">
            <div class="flex flex-col gap-1.5">
              <label :id="`${base}-when`" :for="`${base}-start`" class="font-bold text-base">{{ t('prepare.when') }}</label>
              <input :id="`${base}-start`" type="date" class="input w-full max-w-60" :required="startRequired" :value="state.startDate" :aria-describedby="`${base}-start-help`" @change="setStart">
              <p :id="`${base}-start-help`" class="text-meta muted">{{ state.startDate ? t('prepare.startHelp') : startRequired ? t('prepare.startNeeded') : t('prepare.startNone') }}</p>
            </div>
            <fieldset v-if="roleList.length" class="flex flex-col gap-3 min-w-0">
              <legend class="font-bold text-base mb-1.5">{{ t('prepare.team') }}</legend>
              <div v-for="r in roleList" :key="r" class="flex flex-col gap-1">
                <label class="flex flex-col gap-1">
                  <span class="text-sm font-semibold">{{ r }} <span class="muted font-normal">· {{ t('prepare.tasksCount', { n: roleCount(r) }, roleCount(r)) }}</span></span>
                  <select class="select w-full" :value="state.roles[r] ?? ''" @change="setRole(r, $event)">
                    <option value="">{{ t('prepare.nobodyYet') }}</option>
                    <option v-for="p in people" :key="p.id" :value="p.id">{{ p.name }}</option>
                  </select>
                </label>
                <p v-if="!state.roles[r]" class="text-meta muted flex items-center gap-1.5"><AppIcon name="warn" :size="14" />{{ t('prepare.roleEmpty') }}</p>
              </div>
            </fieldset>
          </div>

          <!-- The phases with the payments pinned where they become due -->
          <div v-if="state.milestones.length" tabindex="0" role="group" :aria-label="t('prepare.phases')" class="overflow-x-auto pb-1">
            <ol class="strip">
              <li v-for="(l, i) in lanes.filter(x => x.phase)" :key="l.phase!.key" class="seg" :style="{ '--ph': toneOf(l.phase!, l.index) }">
                <span class="seg-name">{{ l.phase!.title }}</span>
                <span class="seg-when num">{{ phaseRange(l) || t('prepare.noDate') }}</span>
                <span v-if="i === 0" class="pins at-start">
                  <span v-for="p in paysAt('start')" :key="p.key" class="pin-tag" :title="`${p.label} · ${momentWords(p)}`"><AppIcon name="wallet" :size="12" />{{ pct(p.percent) }}<span class="sr-only"> {{ p.label }}, {{ momentWords(p) }}</span></span>
                </span>
                <span class="pins at-end">
                  <span v-for="p in [...paysAt(l.phase!.key), ...(i === lanes.filter(x => x.phase).length - 1 ? paysAt('end') : [])]" :key="p.key" class="pin-tag" :title="`${p.label} · ${momentWords(p)}`"><AppIcon name="wallet" :size="12" />{{ pct(p.percent) }}<span class="sr-only"> {{ p.label }}, {{ momentWords(p) }}</span></span>
                </span>
              </li>
            </ol>
          </div>
        </div>
      </section>

      <ul v-if="planWarnings.length" class="alert alert-warning flex flex-col items-start gap-1 text-sm" role="list">
        <li v-for="(w, i) in planWarnings" :key="i" class="flex items-start gap-2"><AppIcon name="warn" :size="14" class="mt-0.5 shrink-0" />{{ warningText(w) }}</li>
      </ul>

      <!-- The chain -->
      <section class="card bg-base-100" :aria-labelledby="`${base}-tasks`">
        <div class="card-body gap-3">
          <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 :id="`${base}-tasks`" class="card-title">{{ t('prepare.tasks') }}</h2>
            <span class="text-meta muted">{{ t('prepare.howTo') }}</span>
            <span v-if="pending" class="text-meta muted ml-auto">{{ t('prepare.computing') }}</span>
          </div>
          <p class="legend text-meta muted">
            <span><i class="lg lg-fix" aria-hidden="true" />{{ t('prepare.legend.fix') }}</span>
            <span><i class="lg lg-range" aria-hidden="true" />{{ t('prepare.legend.range') }}</span>
            <span><i class="lg lg-open" aria-hidden="true" />{{ t('prepare.legend.open') }}</span>
            <span>{{ t('prepare.legend.height') }}</span>
          </p>
          <p v-if="chainError" role="alert" class="rounded-field border-[1.5px] border-(--edge-ink) bg-[var(--tone-rose)] px-3 py-2 text-sm flex items-start gap-2"><AppIcon name="warn" :size="16" /><span>{{ chainError }} {{ t('prepare.undoHint') }}</span></p>

          <div class="chain">
            <div class="c-row c-start"><span class="c-rail" aria-hidden="true"><span class="c-flag" /></span><div class="c-start-txt">{{ state.startDate ? t('prepare.startOn', { date: day(state.startDate) }) : t('prepare.noStart') }}</div></div>
            <div v-for="p in paysAt('start')" :key="p.key" class="c-row c-pay">
              <span class="c-rail" aria-hidden="true"><span class="c-coin"><AppIcon name="wallet" :size="14" /></span></span>
              <div class="c-body"><span><b>{{ p.label }} · {{ pct(p.percent) }}</b> {{ momentWords(p) }}</span><span class="text-meta muted">· {{ t('prepare.readyOnCreate') }}</span><span v-if="waitingFor(p)" class="text-meta muted">· {{ t('prepare.waitedBy', { tasks: waitingFor(p) }) }}</span></div>
            </div>

            <template v-for="l in lanes" :key="l.phase?.key ?? '-'">
              <section class="c-phase" :style="{ '--ph': l.phase ? toneOf(l.phase, l.index) : 'var(--color-base-200)' }" :aria-labelledby="idOf(l.phase?.key ?? '-', 'phase')">
                <div class="c-row c-phase-head">
                  <span class="c-rail" aria-hidden="true" />
                  <div class="c-body">
                    <template v-if="l.phase && renaming === l.phase.key">
                      <h3 :id="idOf(l.phase.key, 'phase')" class="sr-only">{{ l.phase.title }}</h3>
                      <label class="flex items-center gap-2"><span class="sr-only">{{ t('prepare.phaseName') }}</span>
                        <input :id="idOf(l.phase.key, 'phase-input')" class="input input-sm" :value="l.phase.title" maxlength="300" @blur="renamePhase(l.phase, $event)" @keydown.enter.prevent="($event.target as HTMLInputElement).blur()" @keydown.esc.stop.prevent="renaming = null; focus(idOf(l.phase.key, 'phase-btn'))">
                      </label>
                    </template>
                    <template v-else>
                      <h3 :id="idOf(l.phase?.key ?? '-', 'phase')" class="ph-chip">{{ l.phase?.title ?? t('prepare.noPhase') }}</h3>
                      <button v-if="l.phase" :id="idOf(l.phase.key, 'phase-btn')" type="button" class="btn btn-ghost btn-xs btn-square" :aria-label="t('prepare.renamePhase', { phase: l.phase.title })" @click="startRename(l.phase)"><AppIcon name="edit" :size="14" /></button>
                    </template>
                    <span class="text-meta muted">{{ t('prepare.tasksCount', { n: l.tasks.length }, l.tasks.length) }}<template v-if="phaseRange(l)"> · {{ phaseRange(l) }}</template></span>
                  </div>
                </div>
                <ol class="c-list">
                  <li v-for="x in l.tasks" :key="x.key">
                    <!-- The gap before it -->
                    <div class="c-row c-gap" :class="`g-${kindOf(x)}`" :style="gapStyle(x)">
                      <span class="c-rail" aria-hidden="true"><i v-if="kindOf(x) === 'range'" class="band" /><i v-if="kindOf(x) === 'open'" class="hatch" /></span>
                      <span class="c-gap-lab">
                        <button :id="idOf(x.key, 'gap')" type="button" class="gap-btn" :aria-expanded="gapOpen === x.key" :aria-label="t('prepare.gap.speech', { task: x.title, lag: gapLabel(x) })" :disabled="kindOf(x) === 'manual'" @click="toggleGap(x.key)">{{ gapLabel(x) }}<AppIcon v-if="kindOf(x) !== 'manual'" name="edit" :size="12" class="pen" /></button>
                      </span>
                    </div>
                    <div v-if="gapOpen === x.key" class="gap-ed" role="group" :aria-label="t('prepare.gap.editor', { task: x.title })">
                      <template v-if="kindOf(x) === 'start'">
                        <span class="stepper">
                          <button type="button" class="btn btn-xs btn-square" :aria-label="t('prepare.dayLess')" @click="setLagValue(x, 'dueOffsetDays', (x.dueOffsetDays ?? 0) - 1)">−</button>
                          <input class="input input-xs w-16 num" type="number" min="-3650" max="3650" :value="x.dueOffsetDays ?? 0" :aria-label="t('prepare.gap.fromStartField')" @change="setLagValue(x, 'dueOffsetDays', Number(($event.target as HTMLInputElement).value))">
                          <button type="button" class="btn btn-xs btn-square" :aria-label="t('prepare.dayMore')" @click="setLagValue(x, 'dueOffsetDays', (x.dueOffsetDays ?? 0) + 1)">+</button>
                        </span>
                        <span class="text-meta muted">{{ t('prepare.gap.fromStartUnit') }}</span>
                      </template>
                      <template v-else>
                        <fieldset class="flex flex-wrap gap-1">
                          <legend class="sr-only">{{ t('prepare.gap.type') }}</legend>
                          <label v-for="k in (['fix', 'range', 'open'] as const)" :key="k" class="opt">
                            <input type="radio" :name="idOf(x.key, 'lt')" :value="k" :checked="kindOf(x) === k" class="radio radio-xs" @change="setLagType(x, k)">
                            <b>{{ t(`prepare.gap.kind.${k}`) }}</b><small class="muted">{{ t(`prepare.gap.kindHelp.${k}`) }}</small>
                          </label>
                        </fieldset>
                        <template v-if="kindOf(x) === 'fix' || kindOf(x) === 'range'">
                          <span v-if="kindOf(x) === 'range'" class="text-sm">{{ t('prepare.gap.from') }}</span>
                          <span class="stepper">
                            <button type="button" class="btn btn-xs btn-square" :aria-label="t('prepare.dayLess')" :disabled="(x.lagMinDays ?? 0) <= 0" @click="setLagValue(x, 'lagMinDays', (x.lagMinDays ?? 0) - 1)">−</button>
                            <input class="input input-xs w-16 num" type="number" min="0" max="365" :value="x.lagMinDays ?? 0" :aria-label="kindOf(x) === 'range' ? t('prepare.gap.minField') : t('prepare.gap.lagField')" @change="setLagValue(x, 'lagMinDays', Number(($event.target as HTMLInputElement).value))">
                            <button type="button" class="btn btn-xs btn-square" :aria-label="t('prepare.dayMore')" @click="setLagValue(x, 'lagMinDays', (x.lagMinDays ?? 0) + 1)">+</button>
                          </span>
                          <template v-if="kindOf(x) === 'range'">
                            <span class="text-sm">{{ t('prepare.gap.to') }}</span>
                            <span class="stepper">
                              <button type="button" class="btn btn-xs btn-square" :aria-label="t('prepare.dayLess')" :disabled="(x.lagMaxDays ?? 0) <= (x.lagMinDays ?? 0) + 1" @click="setLagValue(x, 'lagMaxDays', (x.lagMaxDays ?? 0) - 1)">−</button>
                              <input class="input input-xs w-16 num" type="number" min="1" max="365" :value="x.lagMaxDays ?? 0" :aria-label="t('prepare.gap.maxField')" @change="setLagValue(x, 'lagMaxDays', Number(($event.target as HTMLInputElement).value))">
                              <button type="button" class="btn btn-xs btn-square" :aria-label="t('prepare.dayMore')" @click="setLagValue(x, 'lagMaxDays', (x.lagMaxDays ?? 0) + 1)">+</button>
                            </span>
                          </template>
                          <span class="text-meta muted">{{ kindOf(x) === 'range' ? t('prepare.gap.rangeUnit') : t('prepare.gap.fixUnit') }}</span>
                        </template>
                        <span v-else class="text-sm">{{ t('prepare.gap.openHelp') }}</span>
                      </template>
                      <span class="flex-1" />
                      <button type="button" class="btn btn-xs" @click="closeGap(x.key)">{{ t('prepare.done') }}</button>
                    </div>

                    <!-- The task -->
                    <div class="c-row c-node">
                      <span class="c-rail"><span class="c-dot" :class="{ manual: !!x.dueDate, open: byKey.get(x.key)?.unscheduled === 'open_lag' }" aria-hidden="true">{{ numberOf(x.key) }}</span></span>
                      <div class="c-body">
                        <div class="c-main">
                          <button :id="idOf(x.key, 'title-btn')" type="button" class="c-title-btn" :aria-expanded="panelOpen === x.key" @click="togglePanel(x.key)"><span class="t">{{ x.title }}</span><AppIcon name="edit" :size="14" class="pen" /><span class="sr-only">: {{ t('prepare.options') }}</span></button>
                          <span class="c-chips">
                            <span class="inline-flex items-center gap-1"><AppIcon name="user" :size="12" />
                              <template v-if="byKey.get(x.key)?.assigneeName">{{ byKey.get(x.key)!.assigneeName }}</template><span v-else class="muted">{{ t('prepare.nobody') }}</span>
                              <span v-if="x.role" class="muted">· {{ x.role }}</span>
                            </span>
                            <span v-if="x.parallel" class="badge badge-sm badge-ghost">{{ t('prepare.parallel') }}</span>
                            <span v-if="x.paymentKey" class="badge badge-sm badge-warning"><AppIcon name="wallet" :size="12" />{{ t('prepare.waits', { label: payLabel(x.paymentKey) }) }}</span>
                            <span v-if="x.dueDate" class="badge badge-sm badge-info"><AppIcon name="edit" :size="12" />{{ t('prepare.pinned') }}</span>
                            <span v-for="w in byKey.get(x.key)?.warnings ?? []" :key="w" class="badge badge-sm badge-warning"><AppIcon name="warn" :size="12" />{{ t(`prepare.warning.${w}`) }}</span>
                          </span>
                        </div>
                        <div class="c-side">
                          <template v-if="byKey.get(x.key)?.dueDate">
                            <button type="button" class="btn btn-ghost btn-xs btn-square nudge" :aria-label="t('prepare.dayBefore', { task: x.title })" @click="nudge(x, -1)"><AppIcon name="left" :size="14" /></button>
                            <button type="button" class="c-date num" :aria-label="t('prepare.dateOf', { task: x.title, date: day(byKey.get(x.key)!.dueDate!) })" @click="togglePanel(x.key, 'date')">{{ day(byKey.get(x.key)!.dueDate!) }}</button>
                            <button type="button" class="btn btn-ghost btn-xs btn-square nudge" :aria-label="t('prepare.dayAfter', { task: x.title })" @click="nudge(x, 1)"><AppIcon name="right" :size="14" /></button>
                          </template>
                          <template v-else-if="byKey.get(x.key)?.unscheduled === 'after_unscheduled'">
                            <span class="text-meta muted">{{ t('prepare.whenDated', { task: titleOf(x.afterKey) }) }}</span>
                          </template>
                          <template v-else-if="byKey.get(x.key)">
                            <span class="pill-open">{{ byKey.get(x.key)!.unscheduled ? t('prepare.unscheduled') : t('prepare.noDate') }}</span>
                            <button type="button" class="btn btn-xs" @click="togglePanel(x.key, 'date')"><AppIcon name="week" :size="14" />{{ t('prepare.setDate') }}<span class="sr-only">: «{{ x.title }}»</span></button>
                          </template>
                          <span v-else class="text-meta muted">{{ t('prepare.computing') }}</span>
                        </div>
                      </div>
                    </div>

                    <!-- Its options -->
                    <div v-if="panelOpen === x.key" class="c-panel" role="group" :aria-label="t('prepare.optionsOf', { task: x.title })">
                      <label class="flex flex-col gap-1 grow basis-56"><span class="text-sm font-semibold">{{ t('common.name') }}</span>
                        <input :id="idOf(x.key, 'title')" class="input w-full" :value="x.title" maxlength="300" required @change="rename(x, $event)">
                      </label>
                      <label class="flex flex-col gap-1"><span class="text-sm font-semibold">{{ t('common.date') }}</span>
                        <input :id="idOf(x.key, 'date')" class="input" type="date" :value="x.dueDate ?? byKey.get(x.key)?.dueDate ?? ''" @change="pin(x, ($event.target as HTMLInputElement).value || null)">
                      </label>
                      <label class="flex flex-col gap-1"><span class="text-sm font-semibold">{{ t('common.person') }}</span>
                        <select class="select" :value="assigneeValue(x)" @change="setAssignee(x, ($event.target as HTMLSelectElement).value)">
                          <option value="">{{ x.role ? t('prepare.asRole', { role: x.role, person: personName(state.roles[x.role]) || t('prepare.nobody') }) : t('prepare.nobody') }}</option>
                          <option value="-">{{ t('prepare.nobody') }}</option>
                          <option v-for="p in people" :key="p.id" :value="p.id">{{ p.name }}</option>
                        </select>
                      </label>
                      <div class="basis-full flex flex-wrap items-center gap-1.5">
                        <button v-if="x.dueDate" type="button" class="btn btn-xs" @click="pin(x, null)"><AppIcon name="refresh" :size="14" />{{ t('prepare.recompute') }}</button>
                        <button v-if="adding !== x.key" type="button" class="btn btn-xs" @click="startAdd(x)"><AppIcon name="plus" :size="14" />{{ t('prepare.addAfter') }}</button>
                        <button type="button" class="btn btn-xs btn-ghost" @click="remove(x)"><AppIcon name="trash" :size="14" />{{ t('prepare.remove') }}</button>
                        <span class="flex-1" />
                        <button type="button" class="btn btn-xs" @click="closePanel(x.key)">{{ t('prepare.done') }}</button>
                      </div>
                      <form v-if="adding === x.key" class="basis-full flex flex-wrap items-end gap-2" @submit.prevent="add(x)">
                        <label class="flex flex-col gap-1 grow basis-56"><span class="text-sm font-semibold">{{ t('prepare.newTitle', { task: x.title }) }}</span>
                          <input :id="idOf(x.key, 'new')" v-model="newTitle" class="input input-sm w-full" maxlength="300" required @keydown.esc.stop.prevent="adding = null; focus(idOf(x.key, 'title'))">
                        </label>
                        <button type="submit" class="btn btn-sm btn-primary">{{ t('common.add') }}</button>
                        <button type="button" class="btn btn-sm btn-ghost" @click="adding = null">{{ t('common.cancel') }}</button>
                      </form>
                    </div>

                    <!-- Its subtasks, compact -->
                    <ul v-if="subsOf(x.key).length" class="c-subs">
                      <li v-for="s in subsOf(x.key)" :key="s.key" class="c-row">
                        <span class="c-rail" aria-hidden="true" />
                        <span class="flex flex-wrap items-baseline gap-x-2 text-sm min-w-0">
                          <span class="truncate">{{ s.title }}</span>
                          <span v-if="byKey.get(s.key)?.dueDate" class="muted num">{{ day(byKey.get(s.key)!.dueDate!) }}</span>
                          <span v-if="byKey.get(s.key)?.assigneeName" class="muted">· {{ byKey.get(s.key)!.assigneeName }}</span>
                        </span>
                      </li>
                    </ul>
                  </li>
                </ol>
              </section>
              <div v-for="p in (l.phase ? paysAt(l.phase.key) : [])" :key="p.key" class="c-row c-pay">
                <span class="c-rail" aria-hidden="true"><span class="c-coin"><AppIcon name="wallet" :size="14" /></span></span>
                <div class="c-body"><span><b>{{ p.label }} · {{ pct(p.percent) }}</b> {{ momentWords(p) }}</span><span class="text-meta muted">· {{ t('prepare.readyOnEnd') }}</span><span v-if="waitingFor(p)" class="text-meta muted">· {{ t('prepare.waitedBy', { tasks: waitingFor(p) }) }}</span></div>
              </div>
            </template>

            <div v-for="p in paysAt('end')" :key="p.key" class="c-row c-pay">
              <span class="c-rail" aria-hidden="true"><span class="c-coin"><AppIcon name="wallet" :size="14" /></span></span>
              <div class="c-body"><span><b>{{ p.label }} · {{ pct(p.percent) }}</b> {{ momentWords(p) }}</span><span v-if="p.moment !== 'date'" class="text-meta muted">· {{ t('prepare.readyOnEnd') }}</span><span v-if="waitingFor(p)" class="text-meta muted">· {{ t('prepare.waitedBy', { tasks: waitingFor(p) }) }}</span></div>
            </div>
            <div class="c-row c-end"><span class="c-rail" aria-hidden="true"><span class="c-flag" /></span><div class="c-start-txt muted">{{ endDate ? t('prepare.endOn', { date: day(endDate) }) : t('prepare.endOpen') }}</div></div>
          </div>
        </div>
      </section>

      <!-- Summary and the one primary action -->
      <div class="actionbar sticky z-10 max-lg:bottom-[calc(4.5rem+env(safe-area-inset-bottom))] lg:bottom-4" role="region" :aria-label="t('prepare.createRegion')">
        <div class="flex flex-wrap items-center gap-1.5 min-w-0">
          <span class="badge" :class="state.startDate ? 'badge-success' : 'badge-ghost'">{{ state.startDate ? t('prepare.bornActive') : t('prepare.bornDraft') }}</span>
          <span class="text-sm">{{ t('prepare.tasksCount', { n: state.tasks.length }, state.tasks.length) }}</span>
          <span v-if="unscheduled.length" class="badge pill-open">{{ t('prepare.unscheduledCount', { n: unscheduled.length }, unscheduled.length) }}</span>
          <span v-if="warningCount" class="badge badge-warning"><AppIcon name="warn" :size="12" />{{ t('prepare.warningsCount', { n: warningCount }, warningCount) }}</span>
          <span v-else class="badge badge-success"><AppIcon name="check" :size="12" />{{ t('prepare.noWarnings') }}</span>
        </div>
        <span class="flex-1" />
        <button type="button" class="btn btn-ghost btn-sm" :disabled="!history.length" @click="undo"><AppIcon name="back" :size="14" />{{ t('prepare.undo') }}<span v-if="history.length" class="sr-only">: {{ history[history.length - 1]!.label }}</span></button>
        <button type="button" class="btn btn-primary" :disabled="!canCreate" :aria-busy="creating" @click="create">{{ creating ? t('prepare.creating') : t('prepare.create') }}</button>
        <p class="basis-full text-meta muted">{{ startRequired && !state.startDate ? t('prepare.startNeeded') : t('prepare.allOrNothing') }}</p>
      </div>
    </template>
  </div>
</template>

<style scoped>
.start-grid { display: grid; grid-template-columns: minmax(14rem, 1fr) minmax(0, 1.3fr); gap: 1rem 1.5rem; align-items: start; }
@media (max-width: 40rem) { .start-grid { grid-template-columns: minmax(0, 1fr); } }

/* Phase strip: one segment per phase in its tone, always with its name; payments pinned above where they are due. */
.strip { display: flex; gap: 4px; padding-top: 2rem; min-width: min-content; list-style: none; margin: 0; padding-inline: 0; }
.seg { position: relative; flex: 1 1 0; min-width: 5.5rem; min-height: 3.125rem; padding: 0.375rem 0.625rem 0.5rem; border: 1.5px solid var(--edge-ink); border-radius: var(--radius-field); background: var(--ph); font-size: 0.8125rem; line-height: 1.3; }
.seg-name { display: block; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.seg-when { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pins { position: absolute; bottom: calc(100% + 4px); display: flex; gap: 2px; z-index: 1; }
.pins.at-start { left: -1.5px; }
.pins.at-end { right: -1.5px; }
.pins:empty { display: none; }
.pin-tag { display: inline-flex; align-items: center; gap: 0.25rem; padding: 0 0.4375rem; border: 1.5px solid var(--edge-ink); border-radius: 999px; background: var(--tone-sand); font-size: 0.75rem; font-weight: 700; line-height: 1.5; white-space: nowrap; }

.legend { display: flex; flex-wrap: wrap; gap: 0.25rem 1rem; }
.legend > span { display: inline-flex; align-items: center; gap: 0.375rem; }
.lg { display: inline-block; width: 10px; height: 16px; }
.lg-fix { width: 2px; background: var(--color-base-content); margin-inline: 4px; }
.lg-range { border-radius: 999px; background: color-mix(in oklab, var(--color-base-content) 20%, transparent); border: 1.5px solid color-mix(in oklab, var(--color-base-content) 40%, transparent); }
.lg-open { border: 1.5px dashed var(--edge-ink); border-radius: 3px; background: repeating-linear-gradient(135deg, var(--color-base-100) 0 3px, var(--hatch) 3px 6px); }
.pill-open { display: inline-flex; align-items: center; font-size: 0.75rem; font-weight: 600; padding: 1px 0.5rem; border-radius: 999px; border: 1.5px dashed var(--edge-ink); background: repeating-linear-gradient(135deg, var(--color-base-100) 0 4px, var(--hatch) 4px 8px); white-space: nowrap; }

/* The chain: one vertical line that is both timeline and task list. A gap's height means working days. */
.chain { --rail: 2.5rem; display: flex; flex-direction: column; }
.c-row { display: grid; grid-template-columns: var(--rail) minmax(0, 1fr); column-gap: 0.75rem; }
.c-rail { position: relative; display: flex; justify-content: center; align-items: center; }
.c-rail::before { content: ""; position: absolute; top: 0; bottom: 0; left: 50%; width: 2px; transform: translateX(-50%); background: var(--color-base-content); opacity: .6; }
.c-start .c-rail::before { top: 50%; }
.c-end .c-rail::before { bottom: 50%; }
.c-start, .c-end { min-height: 2.5rem; }
.c-flag { position: relative; z-index: 1; width: 0.875rem; height: 0.875rem; border-radius: 999px; background: var(--color-base-content); }
.c-end .c-flag { border-radius: 2px; background: var(--color-base-100); border: 2px solid var(--color-base-content); }
.c-start-txt { display: flex; align-items: center; font-weight: 700; }
.c-gap { min-height: var(--h); }
.c-gap-lab { display: flex; align-items: center; min-height: var(--h); padding-block: 0.125rem; }
.c-gap .band { position: absolute; left: 50%; transform: translateX(-50%); bottom: 3px; height: var(--band); width: 12px; border-radius: 999px; background: color-mix(in oklab, var(--color-base-content) 20%, transparent); border: 1.5px solid color-mix(in oklab, var(--color-base-content) 40%, transparent); }
.c-gap.g-open .c-rail::before { display: none; }
.c-gap .hatch { position: absolute; left: 50%; transform: translateX(-50%); top: 4px; bottom: 4px; width: 14px; border: 1.5px dashed var(--edge-ink); border-radius: var(--radius-selector); background: repeating-linear-gradient(135deg, var(--color-base-100) 0 3px, var(--hatch) 3px 6px); }
.c-gap.g-manual .c-rail::before { opacity: 1; background: repeating-linear-gradient(var(--color-base-content) 0 4px, transparent 4px 7px); }
.gap-btn { font: inherit; font-size: 0.8125rem; font-weight: 600; color: var(--muted); background: transparent; border: 1.5px dashed color-mix(in oklab, var(--color-base-content) 30%, transparent); border-radius: var(--radius-selector); padding: 0.0625rem 0.5rem; cursor: pointer; display: inline-flex; align-items: center; gap: 0.375rem; min-height: 1.625rem; text-align: left; }
.gap-btn:hover:not(:disabled) { border-color: var(--field-line); color: var(--color-base-content); background: var(--color-base-100); }
.gap-btn:disabled { cursor: default; border-color: transparent; }
.gap-btn[aria-expanded="true"] { border-style: solid; border-color: var(--edge-ink); color: var(--color-base-content); background: var(--color-base-100); }
.g-open .gap-btn { color: var(--color-base-content); }
.gap-ed, .c-panel { margin: 0.25rem 0 0.5rem calc(var(--rail) + 0.75rem); padding: 0.75rem 0.875rem; border: 1.5px solid var(--edge-ink); border-radius: var(--radius-box); background: var(--surface-raised); display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1rem; }
.c-panel { align-items: flex-end; }
.opt { display: inline-flex; align-items: center; gap: 0.375rem; padding: 0.25rem 0.625rem; border: 1.5px solid var(--field-line); border-radius: var(--radius-field); cursor: pointer; font-size: 0.875rem; }
.opt:has(input:checked) { border-color: var(--edge-ink); background: var(--tone-sky); }
.opt small { font-size: 0.75rem; }
.stepper { display: inline-flex; align-items: center; gap: 0.25rem; }
.c-node { min-height: 3rem; }
.c-body { display: flex; align-items: center; gap: 0.25rem 1rem; flex-wrap: wrap; padding: 0.375rem 0.5rem; margin-left: -0.5rem; border-radius: var(--radius-field); min-width: 0; }
.c-dot { position: relative; z-index: 1; display: inline-grid; place-items: center; width: 1.75rem; height: 1.75rem; border: 1.5px solid var(--edge-ink); border-radius: var(--radius-selector); background: var(--color-base-100); font-size: 0.75rem; font-weight: 700; font-variant-numeric: tabular-nums; }
.c-dot.manual { background: var(--tone-sky); }
.c-dot.open { border-style: dashed; background: repeating-linear-gradient(135deg, var(--color-base-100) 0 4px, var(--hatch) 4px 7px); }
.c-main { flex: 1 1 13rem; min-width: 0; display: flex; flex-direction: column; gap: 0.1875rem; }
.c-title-btn { font: inherit; font-weight: 650; font-size: 0.9375rem; line-height: 1.3; background: none; border: 0; padding: 0; color: inherit; cursor: pointer; text-align: left; display: inline-flex; align-items: center; gap: 0.375rem; width: fit-content; max-width: 100%; border-radius: 4px; }
.c-title-btn .pen, .gap-btn .pen { opacity: .45; flex: none; }
.c-title-btn:hover .t { text-decoration: underline 1.5px; text-underline-offset: 3px; }
.c-title-btn:hover .pen, .c-title-btn:focus-visible .pen, .c-title-btn[aria-expanded="true"] .pen { opacity: 1; }
.c-chips { display: flex; flex-wrap: wrap; gap: 0.25rem 0.5rem; align-items: center; font-size: 0.8125rem; }
.c-side { display: flex; align-items: center; gap: 0.25rem; margin-left: auto; }
.c-date { font: inherit; font-weight: 700; background: none; border: 1.5px solid transparent; border-radius: var(--radius-selector); padding: 0.125rem 0.375rem; color: inherit; cursor: pointer; white-space: nowrap; min-width: 6.5rem; text-align: center; }
.c-date:hover { border-color: var(--field-line); background: var(--color-base-100); }
.c-phase { position: relative; }
.c-phase::before { content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: var(--rail); border-radius: var(--radius-field); background: color-mix(in oklab, var(--ph) 80%, transparent); }
.c-phase > * { position: relative; }
.c-phase-head { min-height: 2.75rem; }
.c-phase-head .c-body { gap: 0.5rem; }
.ph-chip { display: inline-flex; align-items: center; padding: 0 0.5rem; border: 1.5px solid var(--edge-ink); border-radius: var(--radius-selector); background: var(--ph); font-weight: 700; font-size: 0.875rem; line-height: 1.6; }
.c-list, .c-subs { list-style: none; margin: 0; padding: 0; }
.c-subs .c-row { min-height: 1.75rem; }
.c-subs .c-row > span:last-child { padding-left: 2.25rem; border-left: 0; }
.c-pay { min-height: 2.75rem; }
.c-coin { position: relative; z-index: 1; display: inline-grid; place-items: center; width: 1.75rem; height: 1.75rem; border-radius: 999px; border: 1.5px solid var(--edge-ink); background: var(--tone-sand); }
.c-pay .c-body { gap: 0.25rem 0.625rem; }
.actionbar { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.75rem; padding: 0.75rem 1rem; border: 1.5px solid var(--edge-ink); border-radius: var(--radius-box); background: var(--surface-raised); box-shadow: 4px 4px 0 var(--shadow-ink); }

@media (max-width: 40rem) {
  .chain { --rail: 2rem; }
  .c-row { column-gap: 0.5rem; }
  .c-date { min-width: 0; }
  .gap-ed, .c-panel { margin-left: 0; }
  .seg { min-width: 4.5rem; padding-inline: 0.4375rem; }
}
@media (prefers-reduced-motion: reduce) { .c-title-btn, .gap-btn { transition: none; } }
</style>

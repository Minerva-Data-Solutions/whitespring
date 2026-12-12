<script setup lang="ts">
// Projects › «Línia de temps» (visual-redesign 01, OR-6): each project is an outlined bar from its start to its due date
// with a thinner filled band inside for the tasks done (done / not cancelled, from GET /projects/timeline; never hours).
// The «Avui» line crosses every bar: a band that does not reach it is behind. Five months at a time (‹ Avui ›); a row
// unfolds its open tasks; every name links to its detail. Facts are words too (count, «Vençut fa N dies», blocked).
interface Item {
  id: string, name: string, status: 'active' | 'on_hold' | 'draft', startDate: string | null, dueDate: string | null
  client: { id: string, name: string } | null, tasks: { done: number, total: number }, overdueDays: number | null, blockedTasks: number
  healthLevel: 'on_track' | 'at_risk' | 'off_track' | 'not_evaluable' | null
}
interface OpenTask { id: string, title: string, status: string, dueDate: string | null, assigneeName: string | null }
const { t, locale } = useI18n()
const { day } = useFormat()
const { sheetLink } = useTaskSheet()
const { data, error, refresh, pending } = useFetch<{ today: string, items: Item[] }>('/api/v1/projects/timeline')

const MONTHS = 5
const offset = ref(0)
const DAY = 86_400_000
const idx = (d: string) => Math.round(Date.parse(`${d}T00:00:00Z`) / DAY)
const iso = (n: number) => new Date(n * DAY).toISOString().slice(0, 10)
const monthStart = (d: string, add: number) => {
  const [y, m] = d.split('-').map(Number) as [number, number]
  const date = new Date(Date.UTC(y, m - 1 + add, 1))
  return date.toISOString().slice(0, 10)
}
const today = computed(() => data.value?.today ?? new Date().toISOString().slice(0, 10))
/** The window: two months before this one to two after, moved a month at a time. */
const from = computed(() => monthStart(today.value, -2 + offset.value))
const to = computed(() => iso(idx(monthStart(today.value, -2 + offset.value + MONTHS)) - 1))
const total = computed(() => idx(to.value) - idx(from.value) + 1)
const months = computed(() => Array.from({ length: MONTHS }, (_, i) => monthStart(today.value, -2 + offset.value + i)))
/** Position of a day in the window, in %, unclipped (before the window < 0, after it > 100). */
const raw = (d: string) => ((idx(d) - idx(from.value)) / total.value) * 100
const pct = (d: string) => Math.min(100, Math.max(0, raw(d)))
const inWindow = (d: string) => d >= from.value && d <= to.value
// The year only on January: the range above the chart already says which years the window covers, and «octubre del
// 2026» does not fit a month's width at 1280 px.
const monthLabel = (m: string) => {
  const f = new Intl.DateTimeFormat(locale.value, { month: 'long', timeZone: 'UTC', ...(m.endsWith('-01-01') ? { year: 'numeric' } : {}) })
  return f.format(new Date(`${m}T00:00:00Z`))
}
const range = computed(() => new Intl.DateTimeFormat(locale.value, { month: 'short', year: 'numeric', timeZone: 'UTC' }).formatRange(new Date(`${from.value}T00:00:00Z`), new Date(`${to.value}T00:00:00Z`)))

const GROUPS = ['active', 'on_hold', 'draft'] as const
const folded = usePersistedRef<string[]>('projects.timeline.folded', ['draft'])
const toggleGroup = (g: string) => { folded.value = folded.value.includes(g) ? folded.value.filter(x => x !== g) : [...folded.value, g] }
const groups = computed(() => GROUPS.map(g => ({ key: g, items: (data.value?.items ?? []).filter(i => i.status === g) })).filter(g => g.items.length))

/** The bar of a project: kind and position (clipped to the window, saying so in words). */
function bar(p: Item) {
  const s = p.startDate
  const e = p.dueDate
  if (s && e && e >= s) {
    if (e < from.value || s > to.value) return { kind: 'outside' as const, before: e < from.value }
    const left = pct(s)
    const right = pct(e) + (inWindow(e) ? 100 / total.value : 0)
    // The done share is laid over the whole span first and then clipped, so moving the window never moves the progress
    // in time: a project half done from January to December fills up to June, whatever months are shown.
    const fullLeft = raw(s)
    const doneEnd = fullLeft + (p.tasks.total ? p.tasks.done / p.tasks.total : 0) * (raw(e) + 100 / total.value - fullLeft)
    const done = right > left ? Math.min(1, Math.max(0, (doneEnd - left) / (right - left))) : 0
    return { kind: 'range' as const, left, width: Math.max(0.8, right - left), done, cutStart: s < from.value, cutEnd: e > to.value, late: p.overdueDays != null && inWindow(e) ? { left: right, width: Math.max(0, pct(today.value) - right) } : null }
  }
  if (e) return inWindow(e) ? { kind: 'due' as const, left: pct(e) } : { kind: 'outside' as const, before: e < from.value }
  if (s) return inWindow(s) ? { kind: 'start' as const, left: pct(s) } : { kind: 'outside' as const, before: s < from.value }
  return { kind: 'none' as const }
}
const count = (p: Item) => t('timeline.count', { done: p.tasks.done, total: p.tasks.total })
/** Spoken (and on hover): «4 de 10 tasques fetes (40 %) · ha passat el 55 % del termini». */
function describe(p: Item) {
  const parts = [p.tasks.total ? t('timeline.doneOf', { done: p.tasks.done, total: p.tasks.total, pct: Math.round((p.tasks.done / p.tasks.total) * 100) }) : t('timeline.noTasks')]
  if (p.startDate && p.dueDate && p.dueDate > p.startDate) {
    const share = Math.round(Math.min(1, Math.max(0, (idx(today.value) - idx(p.startDate)) / (idx(p.dueDate) - idx(p.startDate)))) * 100)
    parts.push(t('timeline.elapsed', { pct: share }))
  }
  return parts.join(' · ')
}
const dates = (p: Item) => {
  if (p.startDate && p.dueDate) return t('timeline.due', { date: day(p.dueDate) })
  if (p.dueDate) return t('timeline.dueNoStart', { date: day(p.dueDate) })
  if (p.startDate) return t('timeline.startNoDue', { date: day(p.startDate) })
  return null
}

// ---- a row unfolds its open tasks: read on opening, and again for every open row whenever the timeline reads again
// (a task changed in the sheet), so the list never contradicts the bar.
const open = ref<Record<string, boolean>>({})
const openTasks = ref<Record<string, OpenTask[] | 'error'>>({})
async function loadTasks(id: string) {
  try {
    const list = await $fetch<OpenTask[]>('/api/v1/tasks', { query: { projectId: id, status: 'pending,ready,in_progress,blocked,in_review' } })
    openTasks.value = { ...openTasks.value, [id]: list }
  }
  catch { openTasks.value = { ...openTasks.value, [id]: 'error' } }
}
function toggle(p: Item) {
  open.value = { ...open.value, [p.id]: !open.value[p.id] }
  if (open.value[p.id]) void loadTasks(p.id)
}
watch(data, () => {
  for (const [id, isOpen] of Object.entries(open.value)) if (isOpen) void loadTasks(id)
})
</script>

<template>
  <div class="flex flex-col gap-3" data-timeline>
    <div class="flex flex-wrap items-center gap-2">
      <div class="join">
        <button type="button" class="join-item btn btn-sm" :aria-label="t('timeline.previous')" @click="offset--"><AppIcon name="left" :size="16" /></button>
        <button type="button" class="join-item btn btn-sm" :disabled="offset === 0" @click="offset = 0">{{ t('timeline.today') }}</button>
        <button type="button" class="join-item btn btn-sm" :aria-label="t('timeline.next')" @click="offset++"><AppIcon name="right" :size="16" /></button>
      </div>
      <span class="font-semibold text-sm" aria-live="polite">{{ range }}</span>
    </div>
    <ul class="flex flex-wrap gap-x-4 gap-y-1 text-meta muted" :aria-label="t('timeline.legend')">
      <li class="inline-flex items-center gap-1.5"><span class="inline-block w-7 h-3 rounded-sm border-2 border-current" aria-hidden="true" />{{ t('timeline.legendRange') }}</li>
      <li class="inline-flex items-center gap-1.5"><span class="inline-block w-5 h-1.5 rounded-full bg-base-content" aria-hidden="true" />{{ t('timeline.legendDone') }}</li>
      <li class="inline-flex items-center gap-1.5"><span class="inline-block w-0.5 h-3 bg-[var(--now,currentColor)]" aria-hidden="true" />{{ t('timeline.today') }}</li>
      <li class="inline-flex items-center gap-1.5"><span class="inline-block w-5 h-3 rounded-sm border border-current timeline-held" aria-hidden="true" />{{ t('projects.status.on_hold') }}</li>
      <li class="inline-flex items-center gap-1.5"><span class="inline-block w-5 h-3 rounded-sm timeline-late" aria-hidden="true" />{{ t('timeline.legendLate') }}</li>
    </ul>

    <LoadError v-if="error" @retry="refresh()" />
    <div v-else-if="!data && pending" class="skeleton h-48 w-full" />
    <EmptyState v-else-if="!groups.length" icon="projects" :title="t('timeline.emptyTitle')" :text="t('timeline.emptyText')" />
    <div v-else class="card bg-base-100 overflow-hidden">
      <!-- Month heads (wide screens): the first column is the project, then the window, then the count channel. -->
      <div class="max-sm:hidden grid grid-cols-[15rem_1fr_7.5rem] border-b border-[var(--line)] text-sm" aria-hidden="true">
        <span class="px-4 py-2 muted">{{ t('common.project') }}</span>
        <div class="relative h-9">
          <span v-for="m in months" :key="m" class="absolute top-2 font-semibold whitespace-nowrap overflow-hidden text-ellipsis pl-1.5" :style="{ left: `${pct(m)}%`, maxWidth: `${100 / MONTHS}%` }">{{ monthLabel(m) }}</span>
        </div>
        <span />
      </div>
      <section v-for="g in groups" :key="g.key" :aria-labelledby="`tl-group-${g.key}`">
        <h2 class="bg-base-200 border-b border-[var(--line)]">
          <button :id="`tl-group-${g.key}`" type="button" class="w-full flex items-center gap-2 px-4 min-h-9 text-sm font-semibold text-left" :aria-expanded="!folded.includes(g.key)" @click="toggleGroup(g.key)">
            <AppIcon name="right" :size="14" class="transition-transform" :class="{ 'rotate-90': !folded.includes(g.key) }" />{{ t(`timeline.group.${g.key}`) }} <span class="muted font-normal">· {{ g.items.length }}</span>
          </button>
        </h2>
        <ul v-if="!folded.includes(g.key)">
          <li v-for="p in g.items" :key="p.id" class="border-b border-[var(--line)] last:border-b-0" :data-project="p.id">
            <div class="grid sm:grid-cols-[15rem_1fr_7.5rem] items-center">
              <div class="flex items-start gap-1 px-2 sm:px-3 py-2 min-w-0">
                <button type="button" class="btn btn-ghost btn-xs btn-square mt-0.5 shrink-0 max-sm:size-9" :aria-expanded="!!open[p.id]" :aria-controls="`tl-tasks-${p.id}`" :aria-label="t('timeline.showTasks', { name: p.name })" @click="toggle(p)">
                  <AppIcon name="right" :size="14" class="transition-transform" :class="{ 'rotate-90': open[p.id] }" />
                </button>
                <div class="min-w-0 flex-1">
                  <NuxtLink :to="`/projects/${p.id}`" class="font-semibold link link-hover break-words">{{ p.name }}</NuxtLink>
                  <span class="sm:hidden num text-sm"> · {{ count(p) }}</span>
                  <p v-if="p.client" class="text-meta muted break-words"><NuxtLink :to="`/clients/${p.client.id}`" class="link link-hover inline-flex items-center min-h-6">{{ p.client.name }}</NuxtLink></p>
                  <p v-if="dates(p)" class="text-meta muted">{{ dates(p) }}</p>
                  <p v-if="p.overdueDays != null" class="text-meta text-[var(--late)] font-semibold inline-flex items-center gap-1"><AppIcon name="warn" :size="12" />{{ t('timeline.overdue', { n: p.overdueDays }, p.overdueDays) }}</p>
                  <p v-if="p.blockedTasks" class="text-meta text-[var(--late)] font-semibold inline-flex items-center gap-1"><AppIcon name="warn" :size="12" />{{ t('timeline.blocked', { n: p.blockedTasks }, p.blockedTasks) }}</p>
                </div>
              </div>
              <!-- The track: grid lines per month, the today line, and the bar. -->
              <div class="relative h-10 sm:h-full sm:min-h-14 mx-3 sm:mx-0" role="img" :aria-label="`${p.name}: ${describe(p)}`" :title="describe(p)">
                <span v-for="m in months.slice(1)" :key="m" class="absolute inset-y-0 border-l border-dashed border-[var(--line)]" :style="{ left: `${pct(m)}%` }" aria-hidden="true" />
                <span v-if="inWindow(today)" class="absolute inset-y-0 w-0.5 bg-[var(--now,currentColor)] z-10" :style="{ left: `${pct(today)}%` }" aria-hidden="true" />
                <template v-for="b in [bar(p)]" :key="b.kind">
                  <template v-if="b.kind === 'range'">
                    <span class="absolute top-1/2 -translate-y-1/2 h-5 border-2 border-current rounded-md" :class="[p.status === 'on_hold' ? 'timeline-held' : 'bg-base-200', b.cutStart ? 'rounded-l-none border-l-0' : '', b.cutEnd ? 'rounded-r-none border-r-0' : '']" :style="{ left: `${b.left}%`, width: `${b.width}%` }">
                      <span v-if="b.done > 0" class="absolute left-0.5 top-1/2 -translate-y-1/2 h-2 rounded-full bg-base-content" :style="{ width: `calc(${b.done * 100}% - 4px)`, minWidth: '6px' }" />
                    </span>
                    <span v-if="b.late && b.late.width > 0" class="absolute top-1/2 -translate-y-1/2 h-5 rounded-r-md timeline-late" :style="{ left: `${b.late.left}%`, width: `${b.late.width}%` }" />
                    <span v-if="b.cutStart" class="absolute bottom-0 text-[10px] muted whitespace-nowrap" :style="{ left: `${b.left}%` }">‹ {{ t('timeline.startsOn', { date: day(p.startDate) }) }}</span>
                    <span v-if="b.cutEnd" class="absolute bottom-0 right-0 text-[10px] muted whitespace-nowrap">{{ t('timeline.endsOn', { date: day(p.dueDate) }) }} ›</span>
                  </template>
                  <span v-else-if="b.kind === 'due'" class="absolute top-1/2 size-3.5 border-2 border-current bg-base-100 rotate-45 -translate-x-1/2 -translate-y-1/2" :style="{ left: `${b.left}%` }" />
                  <span v-else-if="b.kind === 'start'" class="absolute top-1/2 -translate-y-1/2 h-5 w-2 border-2 border-r-0 border-current rounded-l-sm" :style="{ left: `${b.left}%` }" />
                  <span v-else-if="b.kind === 'outside'" class="absolute top-1/2 -translate-y-1/2 text-meta muted" :class="b.before ? 'left-1' : 'right-1'">{{ b.before ? `‹ ${t('timeline.before')}` : `${t('timeline.after')} ›` }}</span>
                  <span v-else class="absolute top-1/2 -translate-y-1/2 left-1 text-meta muted">{{ t('timeline.noDates') }}</span>
                </template>
              </div>
              <span class="max-sm:hidden px-3 text-sm num whitespace-nowrap">{{ count(p) }}</span>
            </div>
            <div v-if="open[p.id]" :id="`tl-tasks-${p.id}`" class="px-4 sm:pl-12 pb-3">
              <LoadError v-if="openTasks[p.id] === 'error'" compact @retry="openTasks[p.id] = undefined as never; open[p.id] = false; toggle(p)" />
              <div v-else-if="!openTasks[p.id]" class="skeleton h-6 w-1/2" />
              <p v-else-if="!(openTasks[p.id] as OpenTask[]).length" class="text-sm muted">{{ t('timeline.noOpenTasks') }}</p>
              <ul v-else class="flex flex-col divide-y divide-[var(--line)] text-sm">
                <li v-for="x in openTasks[p.id] as OpenTask[]" :key="x.id" class="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-1.5">
                  <NuxtLink :to="sheetLink(x.id)" class="link link-hover flex-1 min-w-40 min-h-6 break-words">{{ x.title }}</NuxtLink>
                  <span class="badge badge-sm status-pill" :class="`status-${x.status}`">{{ t(`tasks.status.${x.status}`) }}</span>
                  <span class="muted">{{ x.assigneeName ?? t('tasks.unassigned') }}</span>
                  <span v-if="x.dueDate" class="muted num"><DueDate :date="x.dueDate" /></span>
                </li>
              </ul>
              <NuxtLink :to="`/projects/${p.id}`" class="link text-sm font-medium inline-flex items-center min-h-9 sm:min-h-6 mt-1">{{ t('timeline.openProject') }}</NuxtLink>
            </div>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { TaskChange, TaskRef } from '~/composables/useTaskKeys'
const { t } = useI18n()
const route = useRoute()
const toasts = useToasts()
const me = useMe()
const timer = useTimer()
const id = String(route.params.id)
const { data: project, refresh, error } = await useFetch(`/api/v1/projects/${id}`, { query: { health: 'true' } })
// Every task of the project, a page at a time (ui-review B4): the list groups subtasks under their parent and filters
// in place (search, status, person), so a project of more than one page is read whole.
const { items: tasks, refresh: reloadTasks, error: tasksError } = await useTaskPages(`project-tasks-${id}`, () => ({ projectId: id }), { all: true })
const { data: summary, refresh: reloadSummary, error: summaryError } = await useFetch(`/api/v1/projects/${id}/summary`)
/** The header's health (level and main reason, the server's reading for me), apart from the project's data: the first
 *  read brings it, and then only these reads change it, the last one started winning — with the counters (solving the
 *  task behind «En risc»), after the health card acknowledges or withdraws a signal, and after every read of the project
 *  (an edit, a milestone done…), so a slower full read never puts back an older health. */
type Health = { level: NonNullable<typeof project.value>['healthLevel'] | null, signal: NonNullable<typeof project.value>['healthSignal'] | null }
const health = shallowRef<Health>({ level: project.value?.healthLevel ?? null, signal: project.value?.healthSignal ?? null })
let healthReads = 0
async function refreshHealth() {
  const n = ++healthReads
  try {
    const p = await $fetch<Pick<NonNullable<typeof project.value>, 'healthLevel' | 'healthSignal'>>(`/api/v1/projects/${id}` as string, { query: { health: 'true' } })
    if (n === healthReads) health.value = { level: p.healthLevel ?? null, signal: p.healthSignal ?? null }
  }
  catch { /* the header keeps the last reading; the page's own errors say the rest */ }
}
watch(project, (p, old) => {
  if (!p) return
  if (!old && !healthReads) health.value = { level: p.healthLevel ?? null, signal: p.healthSignal ?? null }
  else void refreshHealth()
})
const refreshSummary = () => Promise.all([reloadSummary(), refreshHealth()])
// Every change to the tasks also changes the summary's counters (open, blocked): they are reloaded together.
const board = ref<{ refresh: () => Promise<unknown> } | null>(null)
const refreshTasks = () => Promise.all([reloadTasks(), refreshSummary(), board.value?.refresh()])
/** A card moved on the board: the board already reloaded itself; the list and the counters follow. */
const afterBoardMove = () => Promise.all([reloadTasks(), refreshSummary()])
// Agents can be task assignees and members, never project owners.
const { data: users } = await useFetch('/api/v1/users', { query: { kind: 'all' } })
const people = computed(() => users.value?.filter(u => u.kind !== 'agent') ?? [])
// The people the tasks are assigned to: each becomes a role when the project is saved as a template.
const assignees = computed(() => [...new Map((tasks.value ?? []).filter(x => x.assigneeId && x.assigneeName && x.status !== 'cancelled').map(x => [x.assigneeId!, { id: x.assigneeId!, name: x.assigneeName! }])).values()])
const who = (u: { name: string, kind?: string }) => (u.kind === 'agent' ? `${u.name} (${t('api.agent')})` : u.name)
useHead({ title: () => project.value?.name ?? t('projects.title') })

// Automations (v0.9.0) and health acknowledgements (v0.30.0): the project's owner or an admin, people only (the server checks it again).
const canAutomate = computed(() => me.value?.kind === 'person' && (me.value?.role === 'admin' || project.value?.ownerId === me.value?.id))

// ---- navigation: six sections, three of them with views inside (ui-review projectes ronda 1). The address names the
// view (`?tab=<view>`), so it can be linked to and «back»/«forward» return to it; without one, the view used last.
type Leaf = 'tasks' | 'board' | 'milestones' | 'chain' | 'updates' | 'deliverables' | 'requests' | 'clientDocs' | 'portal' | 'summary' | 'finance' | 'budget' | 'automations' | 'settings'
type Group = 'work' | 'milestones' | 'client' | 'tracking' | 'automations' | 'settings'
const groups = computed<{ key: Group, leaves: Leaf[] }[]>(() => [
  { key: 'work', leaves: ['tasks', 'board'] },
  // v0.37.0: a project from a service also has its chain (dependencies, «per programar», payments).
  { key: 'milestones', leaves: ['milestones', ...(project.value?.templateId ? ['chain' as const] : [])] },
  { key: 'client', leaves: ['updates', 'deliverables', ...(project.value?.client ? ['requests' as const, 'clientDocs' as const] : []), ...(me.value?.canPublish ? ['portal' as const] : [])] },
  { key: 'tracking', leaves: ['summary', ...(me.value?.canViewFinance ? ['finance' as const] : []), 'budget'] },
  ...(canAutomate.value ? [{ key: 'automations' as const, leaves: ['automations' as const] }] : []),
  { key: 'settings', leaves: ['settings'] },
])
const leaves = computed(() => groups.value.flatMap(g => g.leaves))
/** Older addresses still land somewhere sensible. */
const ALIASES: Record<string, Leaf> = { details: 'settings', edit: 'settings', list: 'tasks', hours: 'summary', economics: 'finance', contract: 'budget' }
const router = useRouter()
const remembered = usePersistedRef<string>('project.tab', 'tasks')
const lastInGroup = usePersistedRef<Record<string, string>>('project.groupTab', {})
const named = computed<Leaf | null>(() => {
  const q = route.query.tab
  const k = typeof q === 'string' ? (ALIASES[q] ?? q) : null
  return k && (leaves.value as string[]).includes(k) ? k as Leaf : null
})
// `tab` is the confirmed view: what is rendered, and it only changes once the router accepted the navigation (so a
// declined «Vols descartar els canvis?» keeps the same component instance, its text, selections and chosen file).
// `navTab` is what the tabs show as selected: while a change travels through the router it is already the chosen one,
// so focus and selection move together with the keyboard; a refused change goes back to the confirmed view.
const pending = ref<Leaf | null>(null)
const tab = computed<Leaf>(() => named.value ?? ((leaves.value as string[]).includes(remembered.value) ? remembered.value as Leaf : 'tasks'))
const navTab = computed<Leaf>(() => pending.value ?? tab.value)
const group = computed(() => groups.value.find(g => g.leaves.includes(tab.value))!)
const navGroup = computed(() => groups.value.find(g => g.leaves.includes(navTab.value))!)
const settle = () => {
  if (named.value && route.query.tab === named.value) remembered.value = named.value
  else void router.replace({ query: { ...route.query, tab: tab.value } })
}
onMounted(() => nextTick(settle))
watch(named, () => { if (import.meta.client) settle() })
watch(tab, (v) => { lastInGroup.value = { ...lastInGroup.value, [group.value.key]: v } })
function go(leaf: Leaf) {
  if (leaf === navTab.value) return
  pending.value = leaf
  void router.push({ query: { ...route.query, tab: leaf, sessions: undefined } }).then((failure) => {
    // A newer choice took over (arrows pressed quickly cancel the navigation still under way): that one owns the
    // selection and the focus, so this one must not send the focus back.
    if (pending.value !== leaf) return
    pending.value = null
    // Refused (discard declined): the keyboard focus goes back to the tab of the view still on screen.
    if (failure && document.activeElement?.getAttribute('role') === 'tab') {
      const back = document.activeElement.id.startsWith('psub-') ? `psub-${tab.value}` : `ptab-${group.value.key}`
      void nextTick(() => document.getElementById(back)?.focus())
    }
  })
}
const goGroup = (key: Group) => {
  const g = groups.value.find(x => x.key === key)!
  const last = lastInGroup.value[key] as Leaf | undefined
  go(last && g.leaves.includes(last) ? last : g.leaves[0]!)
}
const groupKeys = computed(() => groups.value.map(g => g.key))
/** The phone's section select (v-model, so the server-rendered page already shows the right option). */
const tabModel = computed({ get: () => navTab.value, set: (v: Leaf) => go(v) })
const leafLabel = (k: Leaf) => t(`projectView.leaves.${k}`)
const groupLabel = (k: Group) => t(`projectView.groups.${k}`)
// The selected tab is always in view, also when the row scrolls sideways.
function reveal() {
  const el = document.getElementById(`ptab-${navGroup.value.key}`)
  const row = el?.parentElement
  if (!el || !row) return
  if (el.offsetLeft < row.scrollLeft) row.scrollLeft = el.offsetLeft - 8
  else if (el.offsetLeft + el.offsetWidth > row.scrollLeft + row.clientWidth) row.scrollLeft = el.offsetLeft + el.offsetWidth - row.clientWidth + 8
}
onMounted(() => nextTick(reveal))
watch(navTab, () => nextTick(reveal))
const { data: finance, refresh: refreshFinance, error: financeError } = await useFetch(`/api/v1/projects/${id}/finance-summary`, { immediate: !!me.value?.canViewFinance })
const taskOptions = usePersistedRef('project.taskOptions', false)
// Task filters shared by «Llista» and «Tauler»: search and person apply to both; status is the list's (board = columns).
// They live in the address — `status` (`open`, the default and left out; `all`; or one status), `person` (an id or
// `none`) and `q` — so a link opens the list already filtered (`?tab=tasks&status=blocked`, also from the projects list).
// Filters replace the address (no history entry per change); the search is written a moment after typing stops.
const FILTER_STATUSES: string[] = ['open', 'all', ...TASK_STATUSES]
const queryText = (k: string) => (typeof route.query[k] === 'string' ? route.query[k] as string : '')
const taskStatus = computed(() => (FILTER_STATUSES.includes(queryText('status')) ? queryText('status') : 'open'))
const taskPerson = computed(() => queryText('person'))
const taskQ = ref(queryText('q'))
let qWritten = taskQ.value.trim()
let qTimer: ReturnType<typeof setTimeout> | undefined
function setTaskQuery(patch: Record<string, string>) {
  const query: Record<string, unknown> = { ...route.query }
  for (const [k, v] of Object.entries(patch)) query[k] = v || undefined
  if ('q' in patch) qWritten = patch.q!
  return router.replace({ query: query as typeof route.query })
}
// «Back» or a link changed the search: the field follows (never while what was typed is still on its way).
watch(() => route.query.q, (v) => {
  const s = typeof v === 'string' ? v : ''
  if (s !== qWritten && s !== taskQ.value.trim()) { clearTimeout(qTimer); taskQ.value = s; qWritten = s }
})
onBeforeUnmount(() => clearTimeout(qTimer))
const taskFilters = computed({
  get: () => ({ q: taskQ.value, person: taskPerson.value, status: taskStatus.value }),
  set: (v: { q: string, person: string, status: string }) => {
    taskQ.value = v.q
    clearTimeout(qTimer)
    if (v.person !== taskPerson.value || v.status !== taskStatus.value) void setTaskQuery({ q: v.q.trim(), person: v.person, status: v.status === 'open' ? '' : v.status })
    else if (v.q.trim() !== qWritten) qTimer = setTimeout(() => void setTaskQuery({ q: taskQ.value.trim() }), 300)
  },
})
function clearTaskFilters() { taskFilters.value = { q: '', person: '', status: 'open' } }
const taskPeople = computed<[string, string][]>(() => [...new Map((tasks.value ?? []).filter(x => x.assigneeId && x.assigneeName).map(x => [x.assigneeId!, x.assigneeName!])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'ca')))
// A person filter that no longer matches anyone (the task moved, the list changed) falls back to everyone.
watch(taskPeople, (list) => { if (taskPerson.value && taskPerson.value !== 'none' && !list.some(([pid]) => pid === taskPerson.value)) void setTaskQuery({ person: '' }) })
const taskList = ref<{ shown: unknown[], checks: boolean, toggleSelecting: () => void } | null>(null)
const pasteOpen = ref(false)
/** Phones: the quick-add row is behind «Nova tasca» (wider screens always show it). */
const addOpen = ref(false)
const newTitle = ref<HTMLInputElement>()
function toggleAdd() {
  addOpen.value = !addOpen.value
  if (addOpen.value) void nextTick(() => newTitle.value?.focus())
}
// «N bloquejades» in the summary: the list with only the status filter, on «Bloquejada», and the focus on its first row.
const blockedQuery = () => ({ ...route.query, tab: 'tasks', status: 'blocked', person: undefined, q: undefined, sessions: undefined })
const blockedHref = computed(() => router.resolve({ query: blockedQuery() }).href)
async function showBlocked(e: MouseEvent) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return // a new tab or window: the link does it
  e.preventDefault()
  const there = tab.value === 'tasks' && taskStatus.value === 'blocked' && !taskPerson.value && !taskQ.value.trim()
  if (!there && await router.push({ query: blockedQuery() })) return // refused: unsaved changes stay
  await nextTick()
  requestAnimationFrame(() => document.querySelector<HTMLElement>('[role="grid"] [data-row-id][tabindex="0"]')?.focus())
}
const nul = (s: string | number | null | undefined) => (s === '' || s == null ? null : s)

// ---- tasks
const newTask = reactive({ title: '', assigneeId: '', milestoneId: '', dueDate: '', estimate: '' })
const creating = ref(false)
async function createTask() {
  if (creating.value) return // a second click or Enter while the first is on its way would create the task twice
  const sent = { ...newTask }
  creating.value = true
  try {
    await $fetch(`/api/v1/projects/${id}/tasks` as string, {
      method: 'POST',
      body: { title: sent.title, assigneeId: nul(sent.assigneeId), milestoneId: nul(sent.milestoneId), dueDate: nul(sent.dueDate), estimateMinutes: sent.estimate ? Number(sent.estimate) : null },
    })
    // Clear what was sent — not a next title the person has already started typing.
    if (newTask.title === sent.title) Object.assign(newTask, { title: '', dueDate: '', estimate: '' })
    await refreshTasks()
  }
  catch (e) { toasts.error(e) }
  finally { creating.value = false }
}

/** Sends one change of a task; `true` when the server accepted it. Either way the list is reloaded (a refused change goes back to what it was). */
async function patchTask(task: { id: string, version: number }, patch: Record<string, unknown>) {
  let accepted = false
  try {
    await $fetch(`/api/v1/tasks/${task.id}` as string, { method: 'PATCH', body: { version: task.version, ...patch } })
    accepted = true
  }
  catch (e) { toasts.error(e) }
  await refreshTasks()
  return accepted
}

async function setStatus(task: { id: string, version: number }, status: string) {
  // Offering to stop the timer only makes sense once the task really is done or cancelled.
  if (await patchTask(task, { status })) await timer.afterStatusChange(task.id, status)
}
/** Tasks changed with the letters, ⌘K or the sheet (keyboard-first OR-7): new values and versions into the list, and
 *  the counters again. */
function mergeTasks(changed: readonly TaskRef[], change?: TaskChange) {
  if (!tasks.value) return
  const r = mergeTaskRows(tasks.value, changed, { change, nameOf: uid => users.value?.find(u => u.id === uid)?.name })
  if (r.rows === tasks.value) return
  tasks.value = r.rows
  void refreshSummary()
  // Status, person and due date are what the filters look at, and the estimate decides «per sobre»: read the list again
  // so it keeps matching them. From the sheet the change comes without `change`: what moved in the rows says it.
  const read = ['status', 'assigneeId', 'dueDate', 'estimateMinutes']
  if (r.nameUnknown || (change && read.includes(change.field)) || read.some(f => r.changed.has(f))) void reloadTasks()
}

const paste = ref('')
const pasteKey = ref(newKey())
const pasteLines = computed(() => taskTitlesFromLines(paste.value))
async function createFromPaste() {
  try {
    await $fetch(`/api/v1/projects/${id}/tasks/bulk` as string, { method: 'POST', body: { lines: paste.value.split('\n').filter(l => l.trim()) }, headers: { 'Idempotency-Key': pasteKey.value } })
    paste.value = ''
    pasteKey.value = newKey()
    await refreshTasks()
  }
  catch (e) { toasts.error(e) }
}

const { confirm } = useConfirm()

// ---- details
// The form is a copy of the project's fields. It follows the server while untouched; once someone types, what they
// typed stays — through reloads caused by other cards and through a failed save — until it is saved or a conflict
// (`stale`: somebody else changed the project) makes the server's version the only honest thing to show.
// The estimate of hours left is not here: it is edited on «Hores», next to the forecast it feeds.
type Details = { name: string, description: string, status: string, ownerId: string, startDate: string, dueDate: string }
const details = reactive<Details>({ name: '', description: '', status: 'active', ownerId: '', startDate: '', dueDate: '' })
const detailsOf = (p: NonNullable<typeof project.value>): Details => ({
  name: p.name, description: p.description ?? '', status: p.status, ownerId: p.ownerId, startDate: p.startDate ?? '', dueDate: p.dueDate ?? '',
})
/** The server's fields as last copied into the form, and the project version they belong to (sent when saving). */
const detailsBase = ref<{ fields: string, version: number } | null>(null)
/** Remounts the description editor whenever the form is copied again from the server. */
const editorSeq = ref(0)
const editorRef = ref<{ startReview: (markdown: string) => void, reviewing: () => boolean, focus: () => void } | null>(null)
const agentPanel = ref<{ open: (quote: string | null) => void, decide: (markdown: string | null) => void, postponed: () => void, agents: number } | null>(null)
/** A suggestion was decided on the server: the form follows the server again. */
async function afterAgent() {
  detailsBase.value = null
  await refresh()
}
watch(project, (p) => {
  if (!p) return
  const server = JSON.stringify(detailsOf(p))
  const untouched = !detailsBase.value || JSON.stringify(details) === detailsBase.value.fields
  if (untouched) {
    if (!detailsBase.value || details.description !== (p.description ?? '')) editorSeq.value++
    Object.assign(details, detailsOf(p))
    detailsBase.value = { fields: server, version: p.version }
  }
  // Unsaved edits, and these fields are the same on the server: only the version moved (a milestone, a member…).
  else if (server === detailsBase.value!.fields) detailsBase.value!.version = p.version
  // Unsaved edits and the fields changed on the server too: keep the old version, so saving reports the conflict.
}, { immediate: true })
const savingDetails = ref(false)
const detailsConflict = ref(false)
/** Conflict, «load the server's»: the form is the server's again (what was typed is discarded on purpose). */
function loadServerDetails() {
  if (!project.value) return
  editorSeq.value++
  Object.assign(details, detailsOf(project.value))
  detailsBase.value = { fields: JSON.stringify(detailsOf(project.value)), version: project.value.version }
  detailsConflict.value = false
}
/** Conflict, «keep mine»: the typed fields stay and the next save builds on the server's current version. */
function keepMyDetails() {
  if (!project.value) return
  detailsBase.value = { fields: JSON.stringify(detailsOf(project.value)), version: project.value.version }
  detailsConflict.value = false
}
async function saveDetails() {
  savingDetails.value = true
  try {
    await $fetch(`/api/v1/projects/${id}`, {
      method: 'PATCH',
      body: {
        version: detailsBase.value?.version ?? project.value!.version, name: details.name, status: details.status,
        // Only a changed description is sent: writing it makes it `markdown` (block-editor 02).
        ...(details.description !== (project.value!.description ?? '') ? { description: nul(details.description) } : {}), ownerId: details.ownerId,
        startDate: nul(details.startDate), dueDate: nul(details.dueDate),
      },
    })
    toasts.success(t('common.saved'))
    detailsBase.value = null // saved: the form follows the server again
    detailsConflict.value = false
    await Promise.all([refresh(), refreshSummary()])
  }
  catch (e) {
    toasts.error(e)
    // Any failure keeps what was typed and the version it builds on. A conflict (`stale`: someone else changed the
    // project) also loads the server's project and asks: load the server's fields, or keep mine and save over it.
    if (errorCode(e) === 'stale') { detailsConflict.value = true; await refresh() }
  }
  finally { savingDetails.value = false }
}

const reloadAll = () => Promise.all([refresh(), refreshSummary(), ...(me.value?.canViewFinance ? [refreshFinance()] : [])])

const newMember = ref('')
async function setMember(userId: string, member: boolean) {
  try { await $fetch(`/api/v1/projects/${id}/members/${userId}` as string, { method: member ? 'PUT' : 'DELETE' }); newMember.value = ''; await refresh() }
  catch (e) { toasts.error(e) }
}

/** Unsaved edits in «Dades generals»: shown on the form and its tab, and asked about before leaving the page. */
const detailsDirty = computed(() => !!detailsBase.value && JSON.stringify(details) !== detailsBase.value.fields)
// The other forms of the page (an update, the portal, the estimate, budget, costs, deliverables, requests…) register
// themselves: they live in one view, so a change of view, «back»/«forward» or leaving asks before discarding them.
// The general data stays when switching views (it lives on the page), so only leaving asks for it.
const unsaved = provideUnsaved()
const discard = () => confirm({ title: t('projectView.discardTitle'), text: t('projectView.discardText'), confirmLabel: t('projectView.discardConfirm'), danger: true })
onBeforeRouteUpdate(async (to, from) => to.path !== from.path || to.query.tab === from.query.tab || !unsaved.dirty.value || await discard())
// A task title being typed in the quick-add row or a pasted list count too (they live on the page). Its other fields
// (person, milestone) stay chosen on purpose after each task, so they are not an unsaved edit.
const quickDirty = computed(() => newTask.title.trim() !== '' || paste.value.trim() !== '')
onBeforeRouteLeave(async () => {
  if ((unsaved.dirty.value || quickDirty.value) && !await discard()) return false
  return !detailsDirty.value || await confirm({ title: t('projectView.leaveTitle'), text: t('projectView.leaveText'), confirmLabel: t('projectView.leaveConfirm'), danger: true })
})
const onUnload = (e: BeforeUnloadEvent) => { if (detailsDirty.value || unsaved.dirty.value || quickDirty.value) e.preventDefault() }
onMounted(() => window.addEventListener('beforeunload', onUnload))
onBeforeUnmount(() => window.removeEventListener('beforeunload', onUnload))

const pct = (x: number | null | undefined) => (x == null ? '—' : `${Math.round(x * 100)} %`)
const { signalName } = useHealth()
const healthLabel = computed(() => {
  const h = health.value
  if (!h.level) return ''
  const level = t(`health.level.${h.level}`)
  return h.signal ? t('projectView.healthLinkReason', { level, reason: signalName(h.signal) }) : t('projectView.healthLink', { level })
})
const amount = computed(() => (project.value?.budget.current as { agreedAmount?: string | null } | null)?.agreedAmount)
const projectOpen = computed(() => !!project.value && !['completed', 'archived'].includes(project.value.status))
const financeLinks = computed(() => ({
  sessions: `/projects/${id}?tab=summary&sessions=unvalued`, unpriced: `/projects/${id}?tab=summary&sessions=unpriced`, rates: '/settings?tab=rates', price: `/projects/${id}?tab=budget`,
}))
</script>

<template>
  <PageError v-if="error" :error="error" :back="{ to: '/projects', label: t('projects.title') }" @retry="refresh()" />
  <div v-else-if="project" class="flex flex-col gap-3 sm:gap-5">
    <PageHeader :title="project.name" :back="{ to: '/projects', label: t('projects.title') }">
      <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <!-- The status, and the reader's health as on the projects list (the server's reading): a link to «Resum», where
             its card says why. Its name says the main reason too. -->
        <span class="inline-flex flex-wrap items-center gap-1.5">
          <ProjectStatusBadge :status="project.status" />
          <NuxtLink v-if="health.level" :to="{ query: { ...route.query, tab: 'summary' } }" class="inline-flex items-center min-h-9 sm:min-h-6 rounded-sm hover:underline" :aria-label="healthLabel" :title="healthLabel">
            <HealthBadge :level="health.level" />
          </NuxtLink>
        </span>
        <!-- Phones keep status, client and due date; the area is in «Configuració». -->
        <span class="max-sm:hidden">{{ project.area.kind === 'personal' ? t('settings.personal') : project.area.name }}</span>
        <NuxtLink v-if="project.client" :to="`/clients/${project.client.id}`" class="link link-hover font-medium">{{ project.client.name }}</NuxtLink>
        <span v-if="project.dueDate" class="whitespace-nowrap">{{ t('common.dueDate') }}: <DueDate :date="project.dueDate" :closed="project.status === 'completed' || project.status === 'archived'" /></span>
      </div>
      <template #actions><TalkToAgent type="project" :id="project.id" :label="project.name" responsive /></template>
    </PageHeader>

    <p v-if="project.needsPreparation" class="flex flex-wrap items-center gap-3 text-sm rounded-field border border-(--edge) bg-[var(--tone-sand)] px-3 py-2" role="status">
      <span>{{ t('projectChain.needsPreparation') }}</span>
      <NuxtLink :to="`/projects/${id}/prepare`" class="btn btn-xs btn-primary">{{ t('offer.prepareNow') }}</NuxtLink>
    </p>
    <!-- At a glance, two short lines: «64 h de 120 h · 53 %» with its bar, then open work. The detail is one click away
         («Resum»), at the end of the second line (on phones an arrow, so the line stays one line). -->
    <section v-if="summaryError" class="border-y border-[var(--line)] py-2" :aria-label="t('projects.glance')"><LoadError compact @retry="refreshSummary()" /></section>
    <section v-else-if="summary" class="border-y border-[var(--line)] py-1 sm:py-2.5" :aria-label="t('projects.glance')">
      <dl class="flex flex-wrap items-center gap-x-8 sm:gap-y-1 text-sm">
        <div class="flex items-center gap-x-2.5 flex-1 basis-full sm:basis-72 min-w-0">
          <dt class="muted font-semibold max-sm:sr-only">{{ t('summary.closed') }}</dt>
          <dd class="flex flex-wrap items-center gap-x-2.5 gap-y-1 flex-1 min-w-0">
            <span class="whitespace-nowrap"><span class="num font-extrabold sm:text-lg tracking-tight">{{ formatMinutes(Math.floor(summary.closedSeconds / 60)) }}</span> <span class="muted">{{ summary.budgetMinutes == null ? t('summary.noBudget') : t('projectView.ofBudgetShort', { budget: formatMinutes(summary.budgetMinutes), pct: pct(summary.consumption) }) }}</span></span>
            <span v-if="summary.consumption != null" class="flex-1 min-w-12 max-w-xs h-2.5 rounded-full border border-(--edge) bg-base-200 overflow-hidden" role="progressbar" :aria-valuenow="Math.min(100, Math.round(summary.consumption * 100))" aria-valuemin="0" aria-valuemax="100" :aria-valuetext="pct(summary.consumption)" :aria-label="t('summary.consumption')">
              <span class="block h-full" :class="summary.consumption > 1 ? 'bg-[var(--late)]' : 'bg-(--bar)'" :style="{ width: `${Math.min(100, Math.round(summary.consumption * 100))}%` }" />
            </span>
            <span v-if="summary.consumption != null && summary.consumption > 1" class="badge badge-sm badge-error gap-1"><AppIcon name="warn" :size="12" />{{ t('projects.overBudget') }}</span>
          </dd>
        </div>
        <div class="flex flex-wrap items-center gap-x-2 sm:gap-x-2.5 max-sm:w-full">
          <dt class="sr-only">{{ t('projects.openTasks') }}</dt>
          <dd class="font-semibold num">{{ t('projectView.openTasksN', { n: summary.tasks.open }, summary.tasks.open) }}</dd>
          <dd v-if="summary.tasks.blocked">
            <a :href="blockedHref" class="inline-flex items-center min-h-9 sm:min-h-6 group" :title="t('projectView.showBlockedHelp')" @click="showBlocked">
              <span class="badge badge-sm badge-error gap-1 group-hover:underline">{{ t('projects.blockedCount', { n: summary.tasks.blocked }, summary.tasks.blocked) }}<span class="sr-only">: {{ t('projectView.showBlocked', summary.tasks.blocked) }}</span><AppIcon name="right" :size="12" /></span>
            </a>
          </dd>
          <template v-if="summary.estimatedRemainingMinutes != null">
            <dt class="sr-only">{{ t('summary.remaining') }}</dt>
            <dd class="muted num max-sm:min-h-9 inline-flex items-center">· {{ t('projectView.remainingShort', { h: formatMinutes(summary.estimatedRemainingMinutes) }) }}</dd>
          </template>
          <!-- Phones: an arrow at the line's end (named, and titled, «Detall de les hores»). -->
          <dd v-if="tab !== 'summary'" class="max-sm:ml-auto max-sm:-mr-2">
            <NuxtLink :to="{ query: { ...route.query, tab: 'summary' } }" class="link link-hover font-medium inline-flex items-center justify-center min-h-6 max-sm:size-9" :title="t('projectView.hoursDetail')">
              <span class="max-sm:sr-only">{{ t('projectView.hoursDetail') }}</span><AppIcon name="right" :size="16" class="sm:hidden" />
            </NuxtLink>
          </dd>
        </div>
      </dl>
    </section>

    <!-- Wide screens: the sections as tabs, and the views of the current section as a second row. Phones: one select
         that always shows where you are. -->
    <label class="sm:hidden flex flex-col gap-1">
      <span class="sr-only">{{ t('projectView.section') }}</span>
      <select v-model="tabModel" class="select w-full font-semibold" :aria-label="t('projectView.section')">
        <template v-for="g in groups" :key="g.key">
          <option v-if="g.leaves.length === 1" :value="g.leaves[0]">{{ groupLabel(g.key) }}{{ g.key === 'settings' && detailsDirty ? ` · ${t('projectView.unsavedTab')}` : '' }}</option>
          <optgroup v-else :label="groupLabel(g.key)">
            <option v-for="k in g.leaves" :key="k" :value="k">{{ groupLabel(g.key) }} · {{ leafLabel(k) }}</option>
          </optgroup>
        </template>
      </select>
    </label>
    <div v-more role="tablist" class="tabs tabs-border max-sm:hidden" :aria-label="t('projectView.sections')" @keydown="tabKeydown($event, groupKeys, navGroup.key, k => goGroup(k))">
      <button
        v-for="g in groups" :id="`ptab-${g.key}`" :key="g.key" type="button" role="tab" class="tab gap-1.5" :class="{ 'tab-active': navGroup.key === g.key }"
        :aria-selected="navGroup.key === g.key" :aria-controls="`ppanel-${g.key}`" :tabindex="navGroup.key === g.key ? 0 : -1" @click="goGroup(g.key)"
      >
        {{ groupLabel(g.key) }}<span v-if="g.key === 'settings' && detailsDirty" class="inline-block w-2 h-2 rounded-full bg-[var(--late)]" :title="t('projectView.unsaved')"><span class="sr-only">({{ t('projectView.unsavedTab') }})</span></span>
      </button>
    </div>

    <div :id="`ppanel-${group.key}`" role="tabpanel" :aria-labelledby="`ptab-${group.key}`" class="flex flex-col gap-3 sm:gap-4 min-w-0">
      <!-- Tasks: one toolbar row before the work — the view (Llista / Tauler, a small segment; on phones the section
           select already says it), quick-add (on phones behind «Nova tasca») and the search with its filters. -->
      <template v-if="group.key === 'work'">
        <div class="flex flex-col gap-2">
          <ProjectTaskFilters v-model="taskFilters" :view="tab === 'board' ? 'board' : 'tasks'" :people="taskPeople" :shown="taskList?.shown.length" :total="tasks?.length">
            <div role="tablist" class="join shrink-0 max-sm:hidden" :aria-label="groupLabel(group.key)" @keydown="tabKeydown($event, group.leaves, navTab, k => go(k))">
              <button
                v-for="k in group.leaves" :id="`psub-${k}`" :key="k" type="button" role="tab" class="join-item btn btn-sm" :class="navTab === k ? 'pick-on' : ''"
                :aria-selected="navTab === k" :aria-controls="`psubpanel-${k}`" :tabindex="(group.leaves.includes(navTab) ? navTab === k : tab === k) ? 0 : -1" @click="go(k)"
              >{{ leafLabel(k) }}</button>
            </div>
            <form id="new-task-form" class="flex items-center gap-2 flex-[2_1_20rem] min-w-0 max-sm:order-3 max-sm:basis-full" :class="{ 'max-sm:hidden': !addOpen }" @submit.prevent="createTask">
              <label class="input input-sm flex-1 min-w-0"><AppIcon name="plus" :size="16" /><span class="sr-only">{{ t('tasks.new') }}</span><input ref="newTitle" v-model="newTask.title" required maxlength="300" :placeholder="t('tasks.newPlaceholder')"></label>
              <button class="btn btn-primary btn-sm shrink-0" :disabled="creating">{{ t('common.add') }}</button>
              <button type="button" class="btn btn-sm btn-ghost btn-square shrink-0" :aria-expanded="taskOptions" aria-controls="new-task-options" :title="`${t('tasks.moreOptions')}: ${t('tasks.moreOptionsHelp')}`" @click="taskOptions = !taskOptions"><AppIcon name="dots" :size="16" /><span class="sr-only">{{ t('tasks.moreOptions') }}: {{ t('tasks.moreOptionsHelp') }}</span></button>
              <button type="button" class="btn btn-sm btn-ghost btn-square shrink-0" :aria-expanded="pasteOpen" aria-controls="paste-tasks" :title="t('projects.paste')" @click="pasteOpen = !pasteOpen"><AppIcon name="list" :size="16" /><span class="sr-only">{{ t('projects.paste') }}</span></button>
            </form>
            <!-- A visible way into the list's selection (as on Tasques), besides X and ⌘/Maj+click: a box on each row. -->
            <!-- Phones: quick-add opens from a «+» on the search's line (the form drops below the toolbar). -->
            <template #lead>
              <button type="button" class="btn btn-sm btn-primary btn-square shrink-0 sm:hidden" :aria-expanded="addOpen" aria-controls="new-task-form" :title="t('tasks.new')" @click="toggleAdd"><AppIcon :name="addOpen ? 'close' : 'plus'" :size="16" /><span class="sr-only">{{ t('tasks.new') }}</span></button>
            </template>
            <template v-if="tab === 'tasks' && tasks?.length" #tools>
              <button type="button" class="btn btn-sm gap-1.5 shrink-0" @click="taskList?.toggleSelecting()">
                <AppIcon :name="taskList?.checks ? 'close' : 'check'" :size="16" /><span>{{ taskList?.checks ? t('tasks.selectDone') : t('tasks.select') }}</span>
              </button>
            </template>
          </ProjectTaskFilters>
          <div v-show="taskOptions" id="new-task-options" class="grid gap-3 sm:grid-cols-3" :class="{ 'max-sm:hidden': !addOpen }">
            <label class="form-control"><span class="label">{{ t('tasks.assignee') }}</span>
              <select v-model="newTask.assigneeId" form="new-task-form" class="select select-sm w-full"><option value="">—</option><option v-for="u in users" :key="u.id" :value="u.id">{{ who(u) }}</option></select>
            </label>
            <label class="form-control"><span class="label">{{ t('tasks.milestone') }}</span>
              <select v-model="newTask.milestoneId" form="new-task-form" class="select select-sm w-full"><option value="">—</option><option v-for="m in project.milestones" :key="m.id" :value="m.id">{{ m.title }}</option></select>
            </label>
            <label class="form-control"><span class="label">{{ t('common.dueDate') }}</span><input v-model="newTask.dueDate" form="new-task-form" type="date" class="input input-sm w-full"></label>
          </div>
          <div v-show="pasteOpen" id="paste-tasks" class="card bg-base-100" :class="{ 'max-sm:hidden': !addOpen }"><div class="card-body gap-3">
            <label class="form-control"><span class="label">{{ t('projects.pasteHelp') }}</span><textarea v-model="paste" rows="5" class="textarea textarea-sm w-full font-mono" /></label>
            <div v-if="pasteLines.length" class="text-sm">
              <p>{{ t('projects.pastePreview', { n: pasteLines.length }) }}</p>
              <ul class="list-disc ml-5 max-h-40 overflow-auto"><li v-for="(l, i) in pasteLines" :key="i">{{ l }}</li></ul>
              <p v-if="pasteLines.length > MAX_TASK_LINES" id="paste-too-many" class="mt-3 font-semibold">{{ t('projects.pasteTooMany', { max: MAX_TASK_LINES, n: pasteLines.length }) }}</p>
              <button type="button" class="btn btn-sm btn-primary mt-3" :disabled="pasteLines.length > MAX_TASK_LINES" :aria-describedby="pasteLines.length > MAX_TASK_LINES ? 'paste-too-many' : undefined" @click="createFromPaste">{{ t('projects.pasteCreate') }}</button>
            </div>
          </div></div>
        </div>
      </template>
      <div v-else-if="group.leaves.length > 1" role="tablist" class="flex flex-wrap gap-1 max-sm:hidden" :aria-label="groupLabel(group.key)" @keydown="tabKeydown($event, group.leaves, navTab, k => go(k))">
        <button
          v-for="k in group.leaves" :id="`psub-${k}`" :key="k" type="button" role="tab" class="btn btn-sm" :class="navTab === k ? 'pick-on' : 'btn-ghost'"
          :aria-selected="navTab === k" :aria-controls="`psubpanel-${k}`" :tabindex="(group.leaves.includes(navTab) ? navTab === k : tab === k) ? 0 : -1" @click="go(k)"
        >{{ leafLabel(k) }}</button>
      </div>

      <div :id="`psubpanel-${tab}`" :role="group.leaves.length > 1 ? 'tabpanel' : undefined" :aria-labelledby="group.leaves.length > 1 ? `psub-${tab}` : undefined" class="flex flex-col gap-3 sm:gap-4 min-w-0">
        <!-- Tasks: list or board (their toolbar is above, shared by both views). -->
        <template v-if="tab === 'tasks' || tab === 'board'">
          <div v-if="tasksError" class="card bg-base-100"><LoadError @retry="refreshTasks()" /></div>
          <ProjectTaskList v-else-if="tab === 'tasks'" ref="taskList" :tasks="tasks ?? []" :users="users ?? []" :who="who" :patch="patchTask" :set-status="setStatus" :merge="mergeTasks" :reload="refreshTasks" :filters="taskFilters" @clear="clearTaskFilters" />
          <!-- Board (task-board 02): the shared component, this project only. -->
          <TaskBoard v-else ref="board" :project-id="id" :q="taskFilters.q.trim() || undefined" :assignee-id="taskFilters.person || undefined" @changed="afterBoardMove" :filtered="!!taskFilters.q.trim() || !!taskFilters.person" @clear="clearTaskFilters" />
        </template>

        <ProjectMilestones v-else-if="tab === 'milestones'" :project-id="id" :milestones="project.milestones" :can-publish="!!me?.canPublish" @changed="refresh()" />
        <ProjectChain v-else-if="tab === 'chain'" :project-id="id" @changed="reloadAll" />

        <ProjectUpdates v-else-if="tab === 'updates'" :project-id="id" :can-publish="!!me?.canPublish" :portal-enabled="project.portalEnabled" />
        <ProjectDeliverables v-else-if="tab === 'deliverables'" :project-id="id" :can-publish="!!me?.canPublish" :portal-enabled="project.portalEnabled" />
        <RequestList v-else-if="tab === 'requests'" :project-id="id" :can-publish="!!me?.canPublish" />
        <ClientDocuments v-else-if="tab === 'clientDocs'" :project-id="id" :tasks="(tasks ?? []).filter(x => x.status !== 'done' && x.status !== 'cancelled').map(x => ({ id: x.id, title: x.title }))" />
        <ProjectPortalCard v-else-if="tab === 'portal'" :project-id="id" :version="project.version" :portal="project.portal" :eligible="!!project.client && project.area.kind === 'business'" @changed="reloadAll" />

        <template v-else-if="tab === 'summary'">
          <ProjectOrigin v-if="project.templateId" :key="`origin-${project.version}`" class="mb-4 sm:mb-5" :project-id="id" />
          <ProjectHealthCard :key="`health-${project.version}`" class="mb-4 sm:mb-5" :project-id="id" :can-manage="canAutomate" @changed="refreshHealth" />
          <div v-if="summaryError" class="card bg-base-100"><LoadError @retry="refreshSummary()" /></div>
          <ProjectHours
            v-else-if="summary" :project="project" :summary="summary" :agreed-amount="amount" :can-finance="!!me?.canViewFinance"
            :sessions-filter="route.query.sessions === 'unvalued' || route.query.sessions === 'unpriced' ? route.query.sessions : route.query.sessions === 'open' ? 'all' : null" @changed="reloadAll"
          />
        </template>
        <template v-else-if="tab === 'finance'">
          <div v-if="financeError" class="card bg-base-100"><LoadError @retry="refreshFinance()" /></div>
          <FinanceSummary v-else-if="finance" :f="finance" :open="projectOpen" :links="financeLinks" />
        </template>
        <div v-else-if="tab === 'budget'" class="flex flex-col gap-4 sm:gap-5 max-w-4xl">
          <p class="text-sm muted">{{ t('projectView.budgetHelp') }}</p>
          <BudgetCard :project-id="id" :version="project.version" :currency="project.currency" :can-finance="!!me?.canViewFinance" @changed="reloadAll" />
          <HourlyBilling v-if="me?.canViewFinance" :project-id="id" :version="project.version" :currency="project.currency" :contract-type="project.contractType" :increment-minutes="project.billingIncrementMinutes" :personal="project.area.kind === 'personal'" @changed="reloadAll" />
          <HourBankTerms v-if="me?.canViewFinance && project.contractType === 'hour_bank'" :project-id="id" :currency="project.currency" @changed="reloadAll" />
          <DirectCosts v-if="me?.canViewFinance" :project-id="id" :currency="project.currency" @changed="refreshFinance()" />
        </div>

        <AutomationRules v-else-if="tab === 'automations'" :project-id="id" :can-manage="canAutomate" />

        <!-- Configuration: the general data (one form, one save) and then the cards that save on their own. -->
        <div v-else-if="tab === 'settings'" class="flex flex-col gap-4 sm:gap-5 max-w-4xl">
          <form class="card bg-base-100" aria-labelledby="general-heading" @submit.prevent="saveDetails">
            <!-- Locked while the save is in flight: nothing typed meanwhile can be overwritten by the answer. -->
            <fieldset class="card-body grid sm:grid-cols-2 gap-4 min-w-0" :disabled="savingDetails" :aria-busy="savingDetails">
              <div class="sm:col-span-2 flex flex-col gap-1">
                <h2 id="general-heading" class="card-title">{{ t('projectView.general') }}</h2>
                <div v-if="detailsConflict" role="alert" class="alert alert-warning flex flex-col items-start gap-2 text-sm mt-2">
                  <p class="font-medium">{{ t('projectView.detailsConflict') }}</p>
                  <div class="flex flex-wrap gap-2">
                    <button type="button" class="btn btn-sm" @click="loadServerDetails">{{ t('projectView.loadServer') }}</button>
                    <button type="button" class="btn btn-ghost btn-sm" @click="keepMyDetails">{{ t('projectView.keepMine') }}</button>
                  </div>
                </div>
                <p class="text-sm muted">{{ t('projectView.generalHelp') }}</p>
              </div>
              <label class="form-control sm:col-span-2"><span class="label">{{ t('common.name') }}</span><input v-model="details.name" required class="input input-sm w-full"></label>
              <div class="form-control sm:col-span-2 min-w-0"><span class="label" aria-hidden="true">{{ t('common.description') }}</span>
                <ClientOnly>
                  <DescriptionAgent
                    ref="agentPanel" :resource="{ type: 'project', id: project.id }" :label="project.name" :version="detailsBase?.version ?? project.version"
                    :open-requests="project.openRequests" :open-suggestions="project.openSuggestions" :editor="editorRef" @changed="afterAgent" @sent="refresh()"
                  />
                  <LazyBlockEditor
                    ref="editorRef" :key="editorSeq" :source="details.description || null" :format="details.description === (project.description ?? '') ? project.descriptionFormat : 'markdown'" :label="t('common.description')"
                    ask-agent :agents="agentPanel?.agents ?? 0" @change="md => (details.description = md ?? '')" @commit="() => {}"
                    @ask="q => agentPanel?.open(q)" @reviewed="md => agentPanel?.decide(md)" @review-cancelled="agentPanel?.postponed()"
                  />
                </ClientOnly>
              </div>
              <label class="form-control"><span class="label">{{ t('common.status') }}</span>
                <select v-model="details.status" class="select select-sm w-full"><option v-for="st in ['draft', 'active', 'on_hold', 'completed', 'archived']" :key="st" :value="st">{{ t(`projects.status.${st}`) }}</option></select>
              </label>
              <label class="form-control"><span class="label">{{ t('common.owner') }}</span>
                <select v-model="details.ownerId" class="select select-sm w-full"><option v-for="u in people" :key="u.id" :value="u.id">{{ u.name }}</option></select>
              </label>
              <label class="form-control"><span class="label">{{ t('common.startDate') }}</span><input v-model="details.startDate" type="date" class="input input-sm w-full"></label>
              <label class="form-control"><span class="label">{{ t('common.dueDate') }}</span><input v-model="details.dueDate" type="date" class="input input-sm w-full"></label>
              <div class="sm:col-span-2 flex flex-wrap items-center gap-3 pt-3 border-t border-[var(--line)]">
                <button class="btn btn-primary btn-sm" :disabled="savingDetails || !detailsDirty">{{ t('projectView.saveGeneral') }}</button>
                <span v-if="detailsDirty" class="text-sm font-semibold inline-flex items-center gap-1.5" role="status"><span class="inline-block w-2 h-2 rounded-full bg-[var(--late)]" aria-hidden="true" />{{ t('projectView.unsaved') }}</span>
              </div>
            </fieldset>
          </form>
          <section class="card bg-base-100" aria-labelledby="members-heading">
            <div class="card-body gap-3">
              <h2 id="members-heading" class="card-title">{{ t('projects.members') }}</h2>
              <p v-if="project.area.kind === 'personal'" class="text-sm muted">{{ t('projects.personalNoMembers') }}</p>
              <template v-else>
                <p v-if="!project.members.length" class="text-sm muted">{{ t('projectView.noMembers') }}</p>
                <ul v-else class="rows"><li v-for="m in project.members" :key="m.userId" class="flex items-center gap-2"><span class="flex-1 font-medium">{{ m.name }}</span><button class="btn btn-ghost btn-sm" :aria-label="`${t('common.remove')}: ${m.name}`" @click="setMember(m.userId, false)">{{ t('common.remove') }}</button></li></ul>
                <form class="flex flex-wrap gap-2" v-submit="() => newMember && setMember(newMember, true)">
                  <select v-model="newMember" class="select select-sm flex-1 basis-48" :aria-label="t('projects.addMember')"><option value="">{{ t('projectView.pickPerson') }}</option><option v-for="u in users" :key="u.id" :value="u.id">{{ who(u) }}</option></select>
                  <button class="btn btn-sm">{{ t('projects.addMember') }}</button>
                </form>
              </template>
            </div>
          </section>
          <!-- Area, links and template: one surface, a row each (title, what it is, its action); each still saves on its own. -->
          <section class="card bg-base-100" aria-labelledby="more-settings-heading">
            <div class="card-body gap-0">
              <h2 id="more-settings-heading" class="card-title mb-3">{{ t('projectView.moreSettings') }}</h2>
              <MoveProject bare :project-id="id" :version="project.version" :area="project.area" @moved="reloadAll" @changed="refresh" />
              <ExternalLinks bare resource="projects" :resource-id="id" :links="project.externalRefs" @changed="refresh" />
              <SaveAsTemplate bare :project-id="id" :project-name="project.name" :assignees="assignees" />
            </div>
          </section>
        </div>
      </div>
    </div>
  </div>
</template>

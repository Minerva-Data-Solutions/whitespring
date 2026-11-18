<script setup lang="ts">
const { t } = useI18n()
const { sheetLink } = useTaskSheet()
const route = useRoute()
const toasts = useToasts()
const me = useMe()
const timer = useTimer()
const id = String(route.params.id)
const { data: project, refresh, error } = await useFetch(`/api/v1/projects/${id}`)
const { data: tasks, refresh: reloadTasks, error: tasksError } = await useFetch('/api/v1/tasks', { query: { projectId: id } })
const { data: summary, refresh: refreshSummary, error: summaryError } = await useFetch(`/api/v1/projects/${id}/summary`)
// Every change to the tasks also changes the summary's counters (open, blocked): they are reloaded together.
const refreshTasks = () => Promise.all([reloadTasks(), refreshSummary()])
// Agents can be task assignees and members, never project owners.
const { data: users } = await useFetch('/api/v1/users', { query: { kind: 'all' } })
const people = computed(() => users.value?.filter(u => u.kind !== 'agent') ?? [])
const who = (u: { name: string, kind?: string }) => (u.kind === 'agent' ? `${u.name} (${t('api.agent')})` : u.name)
useHead({ title: () => project.value?.name ?? t('projects.title') })

// Automations (v0.9.0): the project owner and admins manage this project's rules.
const canAutomate = computed(() => me.value?.kind === 'person' && (me.value?.role === 'admin' || project.value?.ownerId === me.value?.id))
const tab = usePersistedRef<'tasks' | 'board' | 'milestones' | 'updates' | 'deliverables' | 'requests' | 'clientDocs' | 'summary' | 'finance' | 'automations' | 'details'>('project.tab', 'tasks')
type ProjectTab = 'tasks' | 'board' | 'milestones' | 'updates' | 'deliverables' | 'requests' | 'clientDocs' | 'summary' | 'finance' | 'automations' | 'details'
const tabs = computed<ProjectTab[]>(() => ['tasks', 'board', 'milestones', 'updates', 'deliverables', ...(project.value?.client ? ['requests' as const, 'clientDocs' as const] : []), 'summary', ...(me.value?.canViewFinance ? ['finance' as const] : []), ...(canAutomate.value ? ['automations' as const] : []), 'details'])
// `?tab=finance` opens that tab (links from other pages); otherwise the last one used.
const asked = route.query.tab
if (typeof asked === 'string' && (tabs.value as string[]).includes(asked)) tab.value = asked as ProjectTab
watch(tab, (v) => { if (!tabs.value.includes(v)) tab.value = 'tasks' }, { immediate: true })
const { data: finance, refresh: refreshFinance, error: financeError } = await useFetch(`/api/v1/projects/${id}/finance-summary`, { immediate: !!me.value?.canViewFinance })
const statuses = TASK_STATUSES
const showClosed = usePersistedRef('project.showClosed', false)
const taskOptions = usePersistedRef('project.taskOptions', false)
const pasteOpen = ref(false)
const visibleTasks = computed(() => (tasks.value ?? []).filter(x => showClosed.value || (x.status !== 'done' && x.status !== 'cancelled')))
const { money } = useFormat()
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
    await $fetch(`/api/v1/tasks/${task.id}`, { method: 'PATCH', body: { version: task.version, ...patch } })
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

const paste = ref('')
const pasteKey = ref(newKey())
const pasteLines = computed(() => taskTitlesFromLines(paste.value))
async function createFromPaste() {
  try {
    await $fetch(`/api/v1/projects/${id}/tasks/bulk` as string, { method: 'POST', body: { lines: paste.value.split('\n') }, headers: { 'Idempotency-Key': pasteKey.value } })
    paste.value = ''
    pasteKey.value = newKey()
    await refreshTasks()
  }
  catch (e) { toasts.error(e) }
}

// ---- milestones
const ms = reactive({ title: '', dueDate: '' })
async function addMilestone() {
  try {
    await $fetch(`/api/v1/projects/${id}/milestones` as string, { method: 'POST', body: { title: ms.title, dueDate: nul(ms.dueDate) } })
    Object.assign(ms, { title: '', dueDate: '' })
    await refresh()
  }
  catch (e) { toasts.error(e) }
}
async function toggleMilestone(m: { id: string, title: string, dueDate: string | null, status: string }) {
  try { await $fetch(`/api/v1/projects/${id}/milestones/${m.id}` as string, { method: 'PUT', body: { title: m.title, dueDate: m.dueDate, status: m.status === 'done' ? 'open' : 'done' } }); await refresh() }
  catch (e) { toasts.error(e) }
}
const { confirm } = useConfirm()
async function removeMilestone(mid: string) {
  if (!await confirm({ title: t('projects.deleteMilestoneTitle'), text: project.value?.milestones.find(m => m.id === mid)?.title, confirmLabel: t('common.delete'), danger: true })) return
  try { await $fetch(`/api/v1/projects/${id}/milestones/${mid}` as string, { method: 'DELETE' }); await refresh() }
  catch (e) { toasts.error(e) }
}

// ---- details
// The form is a copy of the project's fields. It follows the server while untouched; once someone types, what they
// typed stays — through reloads caused by other cards and through a failed save — until it is saved or a conflict
// (`stale`: somebody else changed the project) makes the server's version the only honest thing to show.
type Details = { name: string, description: string, status: string, ownerId: string, startDate: string, dueDate: string, remainingHours: string }
const details = reactive<Details>({ name: '', description: '', status: 'active', ownerId: '', startDate: '', dueDate: '', remainingHours: '' })
const detailsOf = (p: NonNullable<typeof project.value>): Details => ({
  name: p.name, description: p.description ?? '', status: p.status, ownerId: p.ownerId, startDate: p.startDate ?? '', dueDate: p.dueDate ?? '',
  remainingHours: p.estimatedRemainingMinutes == null ? '' : String(p.estimatedRemainingMinutes / 60),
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
        estimatedRemainingMinutes: details.remainingHours === '' ? null : Math.round(Number(details.remainingHours) * 60),
      },
    })
    toasts.success(t('common.saved'))
    detailsBase.value = null // saved: the form follows the server again
    await Promise.all([refresh(), refreshSummary()])
  }
  catch (e) {
    toasts.error(e)
    // Conflict: show what is on the server now. Any other failure (validation, network): keep what was typed.
    if (errorCode(e) === 'stale') { detailsBase.value = null; await refresh() }
  }
  finally { savingDetails.value = false }
}

async function shareMilestone(mid: string, shared: boolean) {
  try { await $fetch(`/api/v1/projects/${id}/milestones/${mid}/sharing` as string, { method: 'PUT', body: { shared } }) }
  catch (e) { toasts.error(e) }
  await refresh()
}
const reloadAll = () => Promise.all([refresh(), refreshSummary(), ...(me.value?.canViewFinance ? [refreshFinance()] : [])])

const newMember = ref('')
async function setMember(userId: string, member: boolean) {
  try { await $fetch(`/api/v1/projects/${id}/members/${userId}` as string, { method: member ? 'PUT' : 'DELETE' }); newMember.value = ''; await refresh() }
  catch (e) { toasts.error(e) }
}

const pct = (x: number | null | undefined) => (x == null ? '—' : `${Math.round(x * 100)} %`)
const amount = computed(() => (project.value?.budget.current as { agreedAmount?: string | null } | null)?.agreedAmount)
</script>

<template>
  <PageError v-if="error" :error="error" :back="{ to: '/projects', label: t('projects.title') }" @retry="refresh()" />
  <div v-else-if="project" class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="project.name" :back="{ to: '/projects', label: t('projects.title') }">
      <div class="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
        <ProjectStatusBadge :status="project.status" />
        <span>{{ project.area.kind === 'personal' ? t('settings.personal') : project.area.name }}</span>
        <NuxtLink v-if="project.client" :to="`/clients/${project.client.id}`" class="link link-hover font-medium">{{ project.client.name }}</NuxtLink>
        <span v-if="project.dueDate" class="whitespace-nowrap">{{ t('common.dueDate') }}: <DueDate :date="project.dueDate" :closed="project.status === 'completed' || project.status === 'archived'" /></span>
      </div>
      <template #actions><TalkToAgent type="project" :id="project.id" :label="project.name" responsive /></template>
    </PageHeader>

    <!-- At a glance, in one slim row: hours against budget, open work, remaining estimate. All from the summary endpoint. -->
    <section v-if="summaryError" class="rounded-box border border-base-300 bg-base-100 px-[1.125rem] sm:px-6 py-3.5" :aria-label="t('projects.glance')"><LoadError compact @retry="refreshSummary()" /></section>
    <section v-else-if="summary" class="rounded-box border border-base-300 bg-base-100 px-[1.125rem] sm:px-6 py-2.5 sm:py-3.5" :aria-label="t('projects.glance')">
      <dl class="flex flex-wrap items-center gap-x-10 gap-y-1.5 sm:gap-y-3">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1 flex-1 basis-80 min-w-0">
          <dt class="muted text-sm font-semibold">{{ t('summary.closed') }}</dt>
          <dd class="flex flex-wrap items-center gap-x-3 gap-y-1 flex-1 min-w-0">
            <span class="num font-extrabold text-lg tracking-tight whitespace-nowrap">{{ formatDuration(summary.closedSeconds) }}</span>
            <span class="muted text-sm whitespace-nowrap">{{ summary.budgetMinutes == null ? t('summary.noBudget') : t('projects.ofBudget', { budget: formatDuration(summary.budgetMinutes * 60), pct: pct(summary.consumption) }) }}</span>
            <span v-if="summary.consumption != null" class="flex-1 min-w-24 max-w-xs h-2.5 rounded-full border border-base-300 bg-base-200 overflow-hidden" role="progressbar" :aria-valuenow="Math.min(100, Math.round(summary.consumption * 100))" aria-valuemin="0" aria-valuemax="100" :aria-valuetext="pct(summary.consumption)" :aria-label="t('summary.consumption')">
              <span class="block h-full" :class="summary.consumption > 1 ? 'bg-[var(--late)]' : 'bg-base-content'" :style="{ width: `${Math.min(100, Math.round(summary.consumption * 100))}%` }" />
            </span>
            <span v-if="summary.consumption != null && summary.consumption > 1" class="badge badge-sm badge-error gap-1"><AppIcon name="warn" :size="12" />{{ t('projects.overBudget') }}</span>
          </dd>
        </div>
        <div class="flex items-center gap-x-3">
          <dt class="muted text-sm font-semibold">{{ t('projects.openTasks') }}</dt>
          <dd class="flex items-center gap-2"><span class="num font-extrabold text-lg">{{ summary.tasks.open }}</span><span v-if="summary.tasks.blocked" class="badge badge-sm badge-error">{{ t('projects.blockedCount', { n: summary.tasks.blocked }, summary.tasks.blocked) }}</span></dd>
        </div>
        <div v-if="summary.estimatedRemainingMinutes != null" class="flex items-center gap-x-3">
          <dt class="muted text-sm font-semibold">{{ t('summary.remaining') }}</dt>
          <dd class="num font-extrabold text-lg whitespace-nowrap">{{ formatDuration(summary.estimatedRemainingMinutes * 60) }}</dd>
        </div>
      </dl>
    </section>

    <div v-more role="tablist" class="tabs tabs-border" @keydown="tabKeydown($event, tabs, tab, k => (tab = k))">
      <button v-for="k in tabs" :key="k" role="tab" class="tab" :class="{ 'tab-active': tab === k }" :aria-selected="tab === k" :tabindex="tab === k ? 0 : -1" @click="tab = k">
        {{ { tasks: t('projects.list'), board: t('projects.board'), milestones: t('projects.milestones'), updates: t('updates.tab'), deliverables: t('deliverables.tab'), requests: t('requests.tab'), clientDocs: t('clientDocs.tab'), summary: t('projects.summary'), finance: t('finance.tab'), automations: t('automations.tab'), details: t('common.edit') }[k] }}
      </button>
    </div>

    <!-- Tasks: list or board, with the quick-add form on top -->
    <div v-if="tab === 'tasks' || tab === 'board'" class="flex flex-col gap-4">
      <!-- Quick add in one row: type and press Enter. Details and «paste a list» open below and stay open once used. -->
      <section class="rounded-box border border-base-300 bg-base-100 px-[1.125rem] sm:px-6 py-3.5 flex flex-col gap-4">
        <form class="flex flex-col gap-4" @submit.prevent="createTask">
          <div class="flex flex-wrap items-center gap-2">
            <label class="input input-sm flex-1 basis-40 min-w-0"><AppIcon name="plus" :size="16" /><span class="sr-only">{{ t('tasks.new') }}</span><input v-model="newTask.title" required maxlength="300" :placeholder="t('tasks.newPlaceholder')"></label>
            <button class="btn btn-primary btn-sm" :disabled="creating">{{ t('common.add') }}</button>
            <button type="button" class="btn btn-sm btn-ghost" :aria-expanded="taskOptions" aria-controls="new-task-options" :title="t('tasks.moreOptionsHelp')" @click="taskOptions = !taskOptions">{{ t('tasks.moreOptions') }}<span class="sr-only">: {{ t('tasks.moreOptionsHelp') }}</span></button>
            <button type="button" class="btn btn-sm btn-ghost gap-2" :aria-expanded="pasteOpen" aria-controls="paste-tasks" @click="pasteOpen = !pasteOpen"><AppIcon name="list" :size="16" />{{ t('projects.paste') }}</button>
          </div>
          <div v-show="taskOptions" id="new-task-options" class="grid gap-4 sm:grid-cols-3">
            <label class="form-control"><span class="label">{{ t('tasks.assignee') }}</span>
              <select v-model="newTask.assigneeId" class="select select-sm w-full"><option value="">—</option><option v-for="u in users" :key="u.id" :value="u.id">{{ who(u) }}</option></select>
            </label>
            <label class="form-control"><span class="label">{{ t('tasks.milestone') }}</span>
              <select v-model="newTask.milestoneId" class="select select-sm w-full"><option value="">—</option><option v-for="m in project.milestones" :key="m.id" :value="m.id">{{ m.title }}</option></select>
            </label>
            <label class="form-control"><span class="label">{{ t('common.dueDate') }}</span><input v-model="newTask.dueDate" type="date" class="input input-sm w-full"></label>
          </div>
        </form>
        <div v-show="pasteOpen" id="paste-tasks" class="flex flex-col gap-3 border-t border-[var(--line)] pt-4">
          <label class="form-control"><span class="label">{{ t('projects.pasteHelp') }}</span><textarea v-model="paste" rows="5" class="textarea textarea-sm w-full font-mono" /></label>
          <div v-if="pasteLines.length" class="text-sm">
            <p>{{ t('projects.pastePreview', { n: pasteLines.length }) }}</p>
            <ul class="list-disc ml-5 max-h-40 overflow-auto"><li v-for="(l, i) in pasteLines" :key="i">{{ l }}</li></ul>
            <button type="button" class="btn btn-sm btn-primary mt-3" @click="createFromPaste">{{ t('projects.pasteCreate') }}</button>
          </div>
        </div>
      </section>

      <div v-if="tasksError" class="card bg-base-100"><LoadError @retry="refreshTasks()" /></div>
      <div v-else-if="tab === 'tasks'" class="card bg-base-100 overflow-x-auto">
        <EmptyState v-if="!visibleTasks.length" icon="tasks" :title="t('projects.noTasksTitle')" :text="t('projects.noTasksText')" />
        <!-- Phone: fixed layout (start · task · status) so the table can never be wider than the card. -->
        <table v-else class="table max-md:table-fixed">
          <thead><tr><th class="w-12 max-md:w-14"><span class="sr-only">{{ t('timer.start') }}</span></th><th>{{ t('common.task') }}</th><th class="max-md:w-36">{{ t('common.status') }}</th><th class="max-md:hidden">{{ t('tasks.assignee') }}</th><th class="max-md:hidden">{{ t('common.dueDate') }}</th><th class="w-12 max-md:hidden"><span class="sr-only">{{ t('common.actions') }}</span></th></tr></thead>
          <tbody>
            <template v-for="task in visibleTasks" :key="task.id">
              <tr class="max-md:border-b-0!">
                <td class="pr-0"><StartButton :task-id="task.id" :label="task.title" /></td>
                <td class="md:min-w-56 font-semibold" :class="{ 'line-through muted font-normal': task.status === 'done' || task.status === 'cancelled' }"><NuxtLink :to="sheetLink(task.id)" class="link link-hover inline-flex items-center min-h-6">{{ task.title }}</NuxtLink></td>
                <td><StatusSelect :status="task.status" :label="task.title" :change="status => setStatus(task, status)" /></td>
                <td class="max-md:hidden"><TaskFields class="w-40" :task="task" :users="users ?? []" :who="who" :patch="fields => patchTask(task, fields)" /></td>
                <td class="max-md:hidden"><TaskFields class="w-40" :task="task" due :patch="fields => patchTask(task, fields)" /></td>
                <td class="pl-0 max-md:hidden"><PlanButton :task-id="task.id" :label="task.title" :assignee-id="task.assigneeId" /></td>
              </tr>
              <!-- Phone: assignee, due date and «plan» on a second line of the same task, so nothing scrolls sideways. -->
              <tr class="md:hidden">
                <td colspan="3" class="pt-0!">
                  <div class="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-1">
                    <TaskFields class="w-full" :task="task" :users="users ?? []" :who="who" :patch="fields => patchTask(task, fields)" />
                    <TaskFields class="w-full" :task="task" due :patch="fields => patchTask(task, fields)" />
                    <PlanButton :task-id="task.id" :label="task.title" :assignee-id="task.assigneeId" />
                  </div>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <!-- Board: simple columns; moving a card = choosing its status (keyboard friendly). -->
      <div v-else-if="tab === 'board'" class="grid gap-4 grid-flow-col auto-cols-[minmax(16rem,1fr)] overflow-x-auto pb-2">
        <section v-for="s in statuses.filter(s => showClosed || (s !== 'done' && s !== 'cancelled'))" :key="s" class="rounded-box p-3 border border-base-300 bg-base-100 flex flex-col gap-3" :aria-label="t(`tasks.status.${s}`)">
          <h2 class="flex justify-between items-center"><span class="badge badge-sm status-pill" :class="`status-${s}`">{{ t(`tasks.status.${s}`) }}</span><span class="muted text-sm num">{{ visibleTasks.filter(x => x.status === s).length }}</span></h2>
          <ul class="flex flex-col gap-2">
            <li v-for="task in visibleTasks.filter(x => x.status === s)" :key="task.id" class="rounded-field border border-[var(--field-line)] bg-base-100 p-3 text-sm flex flex-col gap-2">
              <NuxtLink :to="sheetLink(task.id)" class="font-semibold link link-hover inline-flex items-center min-h-6">{{ task.title }}</NuxtLink>
              <div v-if="task.assigneeName || task.dueDate" class="muted text-meta flex flex-wrap gap-x-2">{{ task.assigneeName }}<DueDate v-if="task.dueDate" :date="task.dueDate" :closed="s === 'done' || s === 'cancelled'" /></div>
              <div class="flex items-center gap-1">
                <StartButton :task-id="task.id" :label="task.title" /><PlanButton :task-id="task.id" :label="task.title" :assignee-id="task.assigneeId" />
                <StatusSelect class="ml-auto" :status="task.status" :label="task.title" :change="status => setStatus(task, status)" />
              </div>
            </li>
          </ul>
        </section>
      </div>
      <!-- «Show finished» sits under the list, where finished work would appear. -->
      <label class="label cursor-pointer gap-2 w-fit text-sm text-base-content"><input v-model="showClosed" type="checkbox" class="checkbox checkbox-sm">{{ t('projects.showClosed') }}</label>
    </div>

    <!-- Milestones -->
    <section v-else-if="tab === 'milestones'" class="card bg-base-100">
      <div class="card-body">
        <p v-if="!project.milestones.length" class="muted text-sm">{{ t('projects.noMilestones') }}</p>
        <ul v-else class="rows">
          <li v-for="m in project.milestones" :key="m.id" class="flex flex-wrap items-center gap-x-4 gap-y-1">
            <input type="checkbox" class="checkbox checkbox-sm" :checked="m.status === 'done'" :aria-label="m.title" @change="askedChecked($event, m.status === 'done'); toggleMilestone(m)">
            <span class="flex-1 min-w-40 font-semibold" :class="{ 'line-through muted font-normal': m.status === 'done' }">{{ m.title }}</span>
            <DueDate :date="m.dueDate" :closed="m.status === 'done'" class="text-sm" />
            <label v-if="me?.canPublish" class="flex items-center gap-2 text-sm"><input type="checkbox" class="toggle toggle-sm" :checked="m.sharedWithClient" @change="shareMilestone(m.id, askedChecked($event, m.sharedWithClient))">{{ t('portalCard.shared') }}</label>
            <span v-else-if="m.sharedWithClient" class="badge badge-sm">{{ t('portalCard.shared') }}</span>
            <button class="btn btn-ghost btn-sm btn-circle" :aria-label="`${t('common.delete')}: ${m.title}`" :title="t('common.delete')" @click="removeMilestone(m.id)"><AppIcon name="trash" :size="16" /></button>
          </li>
        </ul>
        <form class="flex flex-wrap gap-2 mt-3 pt-4 border-t border-[var(--line)]" v-submit="addMilestone">
          <input v-model="ms.title" required class="input input-sm flex-1" :placeholder="t('projects.newMilestone')" :aria-label="t('projects.newMilestone')">
          <input v-model="ms.dueDate" type="date" class="input input-sm" :aria-label="t('common.dueDate')">
          <button class="btn btn-sm">{{ t('common.add') }}</button>
        </form>
      </div>
    </section>

    <!-- Hours summary -->
    <div v-else-if="tab === 'summary' && summaryError" class="card bg-base-100"><LoadError @retry="refreshSummary()" /></div>
    <section v-else-if="tab === 'summary' && summary" class="card bg-base-100">
      <div class="card-body">
        <div class="stats stats-vertical sm:stats-horizontal bg-base-200 border border-base-300">
          <div class="stat"><div class="stat-title">{{ t('summary.closed') }}</div><div class="stat-value text-2xl">{{ formatDuration(summary.closedSeconds) }}</div></div>
          <div class="stat"><div class="stat-title">{{ t('summary.provisional') }}</div><div class="stat-value text-2xl opacity-70">{{ formatDuration(summary.provisional.seconds) }}</div></div>
          <div class="stat">
            <div class="stat-title">{{ t('summary.budget') }}</div>
            <div class="stat-value text-2xl">{{ summary.budgetMinutes == null ? t('summary.noBudget') : formatDuration(summary.budgetMinutes * 60) }}</div>
            <div v-if="summary.initialBudgetMinutes != null && summary.initialBudgetMinutes !== summary.budgetMinutes" class="stat-desc">{{ t('summary.initialBudget') }}: {{ formatDuration(summary.initialBudgetMinutes * 60) }}</div>
          </div>
        </div>
        <dl class="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm mt-2">
          <dt class="muted">{{ t('summary.consumption') }}</dt><dd>{{ pct(summary.consumption) }}</dd>
          <dt class="muted">{{ t('summary.deviation') }}</dt><dd>{{ summary.deviationSeconds == null ? '—' : formatDuration(summary.deviationSeconds) }}</dd>
          <template v-if="summary.revisions > 1"><dt class="muted">{{ t('summary.initialDeviation') }}</dt><dd>{{ summary.initialDeviationSeconds == null ? '—' : formatDuration(summary.initialDeviationSeconds) }}</dd></template>
          <dt class="muted">{{ t('summary.remaining') }}</dt><dd>{{ summary.estimatedRemainingMinutes == null ? t('summary.noEstimate') : formatDuration(summary.estimatedRemainingMinutes * 60) }}</dd>
          <dt class="muted">{{ t('summary.forecast') }}</dt><dd>{{ summary.forecastSeconds == null ? '—' : formatDuration(summary.forecastSeconds) }}</dd>
          <template v-if="me?.canViewFinance"><dt class="muted">{{ t('projects.agreedAmount') }}</dt><dd>{{ amount ? money(amount, project.currency) : t('common.unknown') }}</dd></template>
        </dl>
        <p class="text-meta muted mt-2">{{ t('summary.note') }}</p>
        <div class="flex gap-2 mt-2">
          <a :href="`/api/v1/exports/time-entries.csv?projectId=${id}`" class="btn btn-ghost btn-sm">{{ t('time.export') }}</a>
          <a :href="`/api/v1/exports/tasks.csv?projectId=${id}`" class="btn btn-ghost btn-sm">{{ t('tasks.title') }} CSV</a>
        </div>
      </div>
    </section>

    <!-- Details -->
    <ClientDocuments v-else-if="tab === 'clientDocs'" :project-id="id" :tasks="(tasks ?? []).filter(x => x.status !== 'done' && x.status !== 'cancelled').map(x => ({ id: x.id, title: x.title }))" />

    <RequestList v-else-if="tab === 'requests'" :project-id="id" :can-publish="!!me?.canPublish" />

    <ProjectDeliverables v-else-if="tab === 'deliverables'" :project-id="id" :can-publish="!!me?.canPublish" :portal-enabled="project.portalEnabled" />

    <ProjectUpdates v-else-if="tab === 'updates'" :project-id="id" :can-publish="!!me?.canPublish" :portal-enabled="project.portalEnabled" />

    <div v-else-if="tab === 'finance' && financeError" class="card bg-base-100"><LoadError @retry="refreshFinance()" /></div>
    <FinanceSummary v-else-if="tab === 'finance' && finance" :f="finance" />

    <AutomationRules v-else-if="tab === 'automations'" :project-id="id" :can-manage="canAutomate" />

    <div v-else-if="tab === 'details'" class="grid gap-6 lg:grid-cols-2 items-start">
      <form class="card bg-base-100" @submit.prevent="saveDetails">
        <!-- Locked while the save is in flight: nothing typed meanwhile can be overwritten by the answer. -->
        <fieldset class="card-body grid sm:grid-cols-2 gap-4 min-w-0" :disabled="savingDetails" :aria-busy="savingDetails">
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
            <select v-model="details.status" class="select select-sm w-full"><option v-for="s in ['draft', 'active', 'on_hold', 'completed', 'archived']" :key="s" :value="s">{{ t(`projects.status.${s}`) }}</option></select>
          </label>
          <label class="form-control"><span class="label">{{ t('common.owner') }}</span>
            <select v-model="details.ownerId" class="select select-sm w-full"><option v-for="u in people" :key="u.id" :value="u.id">{{ u.name }}</option></select>
          </label>
          <label class="form-control"><span class="label">{{ t('common.startDate') }}</span><input v-model="details.startDate" type="date" class="input input-sm w-full"></label>
          <label class="form-control"><span class="label">{{ t('common.dueDate') }}</span><input v-model="details.dueDate" type="date" class="input input-sm w-full"></label>
          <label class="form-control"><span class="label">{{ t('projects.estimatedRemaining') }}</span><input v-model="details.remainingHours" type="number" min="0" step="0.25" class="input input-sm w-full"></label>
          <div class="sm:col-span-2"><button class="btn btn-primary btn-sm" :disabled="savingDetails">{{ t('common.save') }}</button></div>
        </fieldset>
      </form>
      <BudgetCard :project-id="id" :version="project.version" :currency="project.currency" :can-finance="!!me?.canViewFinance" @changed="reloadAll" />
      <HourlyBilling v-if="me?.canViewFinance" :project-id="id" :version="project.version" :currency="project.currency" :contract-type="project.contractType" :increment-minutes="project.billingIncrementMinutes" :personal="project.area.kind === 'personal'" @changed="reloadAll" />
      <DirectCosts v-if="me?.canViewFinance" :project-id="id" :currency="project.currency" />
      <section class="card bg-base-100">
        <div class="card-body">
          <h2 class="card-title">{{ t('projects.members') }}</h2>
          <p v-if="project.area.kind === 'personal'" class="text-sm muted">{{ t('projects.personalNoMembers') }}</p>
          <template v-else>
            <ul class="rows"><li v-for="m in project.members" :key="m.userId" class="flex items-center gap-2"><span class="flex-1 font-medium">{{ m.name }}</span><button class="btn btn-ghost btn-sm" @click="setMember(m.userId, false)">{{ t('common.remove') }}</button></li></ul>
            <form class="flex gap-2 mt-2" v-submit="() => newMember && setMember(newMember, true)">
              <select v-model="newMember" class="select select-sm flex-1" :aria-label="t('projects.addMember')"><option value="">—</option><option v-for="u in users" :key="u.id" :value="u.id">{{ who(u) }}</option></select>
              <button class="btn btn-sm">{{ t('projects.addMember') }}</button>
            </form>
          </template>
        </div>
      </section>
      <ExternalLinks resource="projects" :resource-id="id" :links="project.externalRefs" @changed="refresh" />
      <ProjectPortalCard v-if="me?.canPublish" :project-id="id" :version="project.version" :portal="project.portal" :eligible="!!project.client && project.area.kind === 'business'" @changed="reloadAll" />
    </div>
  </div>
</template>

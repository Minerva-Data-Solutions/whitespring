<script setup lang="ts">
const { t } = useI18n()
const route = useRoute()
const toasts = useToasts()
const me = useMe()
const timer = useTimer()
const id = String(route.params.id)
const { data: project, refresh, error } = await useFetch(`/api/v1/projects/${id}`)
const { data: tasks, refresh: refreshTasks } = await useFetch('/api/v1/tasks', { query: { projectId: id } })
const { data: summary, refresh: refreshSummary } = await useFetch(`/api/v1/projects/${id}/summary`)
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
watch(tab, (v) => { if (!tabs.value.includes(v)) tab.value = 'tasks' }, { immediate: true })
const { data: finance, refresh: refreshFinance } = await useFetch(`/api/v1/projects/${id}/finance-summary`, { immediate: !!me.value?.canViewFinance })
const statuses = ['pending', 'ready', 'in_progress', 'blocked', 'in_review', 'done', 'cancelled'] as const
const showClosed = usePersistedRef('project.showClosed', false)
const visibleTasks = computed(() => (tasks.value ?? []).filter(x => showClosed.value || (x.status !== 'done' && x.status !== 'cancelled')))
const nul = (s: string | number | null | undefined) => (s === '' || s == null ? null : s)

// ---- tasks
const newTask = reactive({ title: '', assigneeId: '', milestoneId: '', dueDate: '', estimate: '' })
async function createTask() {
  try {
    await $fetch(`/api/v1/projects/${id}/tasks`, {
      method: 'POST',
      body: { title: newTask.title, assigneeId: nul(newTask.assigneeId), milestoneId: nul(newTask.milestoneId), dueDate: nul(newTask.dueDate), estimateMinutes: newTask.estimate ? Number(newTask.estimate) : null },
    })
    Object.assign(newTask, { title: '', dueDate: '', estimate: '' })
    await refreshTasks()
  }
  catch (e) { toasts.error(e) }
}

async function patchTask(task: { id: string, version: number }, patch: Record<string, unknown>) {
  try { await $fetch(`/api/v1/tasks/${task.id}`, { method: 'PATCH', body: { version: task.version, ...patch } }) }
  catch (e) { toasts.error(e) }
  await refreshTasks()
}

async function setStatus(task: { id: string, version: number }, status: string) {
  await patchTask(task, { status })
  await timer.afterStatusChange(task.id, status)
}

const paste = ref('')
const pasteKey = ref(newKey())
const pasteLines = computed(() => taskTitlesFromLines(paste.value))
async function createFromPaste() {
  try {
    await $fetch(`/api/v1/projects/${id}/tasks/bulk`, { method: 'POST', body: { lines: paste.value.split('\n') }, headers: { 'Idempotency-Key': pasteKey.value } })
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
    await $fetch(`/api/v1/projects/${id}/milestones`, { method: 'POST', body: { title: ms.title, dueDate: nul(ms.dueDate) } })
    Object.assign(ms, { title: '', dueDate: '' })
    await refresh()
  }
  catch (e) { toasts.error(e) }
}
async function toggleMilestone(m: { id: string, title: string, dueDate: string | null, status: string }) {
  try { await $fetch(`/api/v1/projects/${id}/milestones/${m.id}`, { method: 'PUT', body: { title: m.title, dueDate: m.dueDate, status: m.status === 'done' ? 'open' : 'done' } }); await refresh() }
  catch (e) { toasts.error(e) }
}
async function removeMilestone(mid: string) {
  if (!confirm(t('common.confirmDelete'))) return
  try { await $fetch(`/api/v1/projects/${id}/milestones/${mid}`, { method: 'DELETE' }); await refresh() }
  catch (e) { toasts.error(e) }
}

// ---- details
const details = reactive({ name: '', description: '', status: 'active', ownerId: '', startDate: '', dueDate: '', remainingHours: '' })
watchEffect(() => {
  const p = project.value
  if (!p) return
  Object.assign(details, {
    name: p.name, description: p.description ?? '', status: p.status, ownerId: p.ownerId, startDate: p.startDate ?? '', dueDate: p.dueDate ?? '',
    remainingHours: p.estimatedRemainingMinutes == null ? '' : String(p.estimatedRemainingMinutes / 60),
  })
})
async function saveDetails() {
  try {
    await $fetch(`/api/v1/projects/${id}`, {
      method: 'PATCH',
      body: {
        version: project.value!.version, name: details.name, description: nul(details.description), status: details.status, ownerId: details.ownerId,
        startDate: nul(details.startDate), dueDate: nul(details.dueDate),
        estimatedRemainingMinutes: details.remainingHours === '' ? null : Math.round(Number(details.remainingHours) * 60),
      },
    })
    toasts.success(t('common.saved'))
  }
  catch (e) { toasts.error(e) }
  await Promise.all([refresh(), refreshSummary()])
}

async function shareMilestone(mid: string, shared: boolean) {
  try { await $fetch(`/api/v1/projects/${id}/milestones/${mid}/sharing`, { method: 'PUT', body: { shared } }) }
  catch (e) { toasts.error(e) }
  await refresh()
}
const reloadAll = () => Promise.all([refresh(), refreshSummary(), ...(me.value?.canViewFinance ? [refreshFinance()] : [])])

const newMember = ref('')
async function setMember(userId: string, member: boolean) {
  try { await $fetch(`/api/v1/projects/${id}/members/${userId}`, { method: member ? 'PUT' : 'DELETE' }); newMember.value = ''; await refresh() }
  catch (e) { toasts.error(e) }
}

const pct = (x: number | null | undefined) => (x == null ? '—' : `${Math.round(x * 100)} %`)
const amount = computed(() => (project.value?.budget.current as { agreedAmount?: string | null } | null)?.agreedAmount)
</script>

<template>
  <div v-if="error" role="alert" class="alert">{{ t('errors.not_found') }}</div>
  <div v-else-if="project" class="flex flex-col gap-4">
    <NuxtLink to="/projects" class="link text-sm">← {{ t('projects.title') }}</NuxtLink>
    <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <h1 class="text-2xl font-semibold">{{ project.name }}</h1>
      <span class="badge">{{ t(`projects.status.${project.status}`) }}</span>
      <span class="text-sm opacity-70">{{ project.area.kind === 'personal' ? t('settings.personal') : project.area.name }}</span>
      <NuxtLink v-if="project.client" :to="`/clients/${project.client.id}`" class="text-sm link">{{ project.client.name }}</NuxtLink>
      <span v-if="project.dueDate" class="text-sm opacity-70">{{ t('common.dueDate') }}: {{ project.dueDate }}</span>
      <TalkToAgent type="project" :id="project.id" :label="project.name" />
    </div>

    <div role="tablist" class="tabs tabs-border" @keydown="tabKeydown($event, tabs, tab, k => (tab = k))">
      <button v-for="k in tabs" :key="k" role="tab" class="tab" :class="{ 'tab-active': tab === k }" :aria-selected="tab === k" :tabindex="tab === k ? 0 : -1" @click="tab = k">
        {{ { tasks: t('projects.list'), board: t('projects.board'), milestones: t('projects.milestones'), updates: t('updates.tab'), deliverables: t('deliverables.tab'), requests: t('requests.tab'), clientDocs: t('clientDocs.tab'), summary: t('projects.summary'), finance: t('finance.tab'), automations: t('automations.tab'), details: t('common.edit') }[k] }}
      </button>
    </div>

    <!-- Tasks: list -->
    <template v-if="tab === 'tasks' || tab === 'board'">
      <form class="card bg-base-100 border border-base-300" @submit.prevent="createTask">
        <div class="card-body p-3 grid gap-2 sm:grid-cols-6 items-end">
          <label class="form-control sm:col-span-2"><span class="label text-xs">{{ t('tasks.new') }}</span><input v-model="newTask.title" required maxlength="300" class="input input-sm w-full"></label>
          <label class="form-control"><span class="label text-xs">{{ t('tasks.assignee') }}</span>
            <select v-model="newTask.assigneeId" class="select select-sm w-full"><option value="">—</option><option v-for="u in users" :key="u.id" :value="u.id">{{ who(u) }}</option></select>
          </label>
          <label class="form-control"><span class="label text-xs">{{ t('tasks.milestone') }}</span>
            <select v-model="newTask.milestoneId" class="select select-sm w-full"><option value="">—</option><option v-for="m in project.milestones" :key="m.id" :value="m.id">{{ m.title }}</option></select>
          </label>
          <label class="form-control"><span class="label text-xs">{{ t('common.dueDate') }}</span><input v-model="newTask.dueDate" type="date" class="input input-sm w-full"></label>
          <button class="btn btn-primary btn-sm">{{ t('common.add') }}</button>
        </div>
      </form>
      <details class="collapse collapse-arrow bg-base-100 border border-base-300">
        <summary class="collapse-title text-sm font-medium">{{ t('projects.paste') }}</summary>
        <div class="collapse-content flex flex-col gap-2">
          <label class="form-control"><span class="label text-xs">{{ t('projects.pasteHelp') }}</span><textarea v-model="paste" rows="5" class="textarea textarea-sm w-full font-mono" /></label>
          <div v-if="pasteLines.length" class="text-sm">
            <p>{{ t('projects.pastePreview', { n: pasteLines.length }) }}</p>
            <ul class="list-disc ml-5 max-h-40 overflow-auto"><li v-for="(l, i) in pasteLines" :key="i">{{ l }}</li></ul>
            <button class="btn btn-sm btn-primary mt-2" @click="createFromPaste">{{ t('projects.pasteCreate') }}</button>
          </div>
        </div>
      </details>
      <label class="label cursor-pointer gap-2 w-fit text-sm"><input v-model="showClosed" type="checkbox" class="checkbox checkbox-sm">{{ t('tasks.status.done') }} / {{ t('tasks.status.cancelled') }}</label>

      <div v-if="tab === 'tasks'" class="card bg-base-100 border border-base-300 overflow-x-auto">
        <table class="table table-sm">
          <thead><tr><th class="w-16"><span class="sr-only">{{ t('common.actions') }}</span></th><th>{{ t('common.task') }}</th><th>{{ t('common.status') }}</th><th>{{ t('tasks.assignee') }}</th><th>{{ t('common.dueDate') }}</th></tr></thead>
          <tbody>
            <tr v-if="!visibleTasks.length"><td colspan="5" class="opacity-70">{{ t('common.empty') }}</td></tr>
            <tr v-for="task in visibleTasks" :key="task.id">
              <td class="whitespace-nowrap"><StartButton :task-id="task.id" :label="task.title" /><PlanButton :task-id="task.id" :label="task.title" :assignee-id="task.assigneeId" /></td>
              <td class="min-w-48">{{ task.title }}</td>
              <td>
                <select class="select select-xs w-36" :value="task.status" :aria-label="`${t('common.status')}: ${task.title}`" @change="setStatus(task, ($event.target as HTMLSelectElement).value)">
                  <option v-for="s in statuses" :key="s" :value="s">{{ t(`tasks.status.${s}`) }}</option>
                </select>
              </td>
              <td>
                <select class="select select-xs w-36" :value="task.assigneeId ?? ''" :aria-label="`${t('tasks.assignee')}: ${task.title}`" @change="patchTask(task, { assigneeId: ($event.target as HTMLSelectElement).value || null })">
                  <option value="">—</option><option v-for="u in users" :key="u.id" :value="u.id">{{ who(u) }}</option>
                </select>
              </td>
              <td><input type="date" class="input input-xs w-36" :value="task.dueDate ?? ''" :aria-label="`${t('common.dueDate')}: ${task.title}`" @change="patchTask(task, { dueDate: ($event.target as HTMLInputElement).value || null })"></td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Board: simple columns; moving a card = choosing its status (keyboard friendly). -->
      <div v-else class="grid gap-3 grid-flow-col auto-cols-[minmax(14rem,1fr)] overflow-x-auto pb-2">
        <section v-for="s in statuses.filter(s => showClosed || (s !== 'done' && s !== 'cancelled'))" :key="s" class="bg-base-100 rounded-box p-2 border border-base-300" :aria-label="t(`tasks.status.${s}`)">
          <h2 class="text-sm font-semibold px-1 pb-2 flex justify-between"><span>{{ t(`tasks.status.${s}`) }}</span><span class="opacity-70">{{ visibleTasks.filter(x => x.status === s).length }}</span></h2>
          <ul class="flex flex-col gap-2">
            <li v-for="task in visibleTasks.filter(x => x.status === s)" :key="task.id" class="card card-border bg-base-100 p-2 text-sm gap-1">
              <div class="flex gap-1 items-start"><StartButton :task-id="task.id" :label="task.title" /><PlanButton :task-id="task.id" :label="task.title" :assignee-id="task.assigneeId" /><span class="flex-1">{{ task.title }}</span></div>
              <div class="text-xs opacity-70">{{ [task.assigneeName, task.dueDate].filter(Boolean).join(' · ') }}</div>
              <select class="select select-xs" :value="task.status" :aria-label="`${t('common.status')}: ${task.title}`" @change="setStatus(task, ($event.target as HTMLSelectElement).value)">
                <option v-for="x in statuses" :key="x" :value="x">{{ t(`tasks.status.${x}`) }}</option>
              </select>
            </li>
          </ul>
        </section>
      </div>
    </template>

    <!-- Milestones -->
    <section v-else-if="tab === 'milestones'" class="card bg-base-100 border border-base-300">
      <div class="card-body p-4">
        <ul class="divide-y divide-base-200">
          <li v-for="m in project.milestones" :key="m.id" class="py-2 flex items-center gap-2">
            <input type="checkbox" class="checkbox checkbox-sm" :checked="m.status === 'done'" :aria-label="m.title" @change="toggleMilestone(m)">
            <span class="flex-1" :class="{ 'line-through opacity-70': m.status === 'done' }">{{ m.title }}</span>
            <span class="font-mono text-xs">{{ m.dueDate ?? '—' }}</span>
            <label v-if="me?.canPublish" class="flex items-center gap-1 text-xs"><input type="checkbox" class="toggle toggle-xs" :checked="m.sharedWithClient" @change="shareMilestone(m.id, ($event.target as HTMLInputElement).checked)">{{ t('portalCard.shared') }}</label>
            <span v-else-if="m.sharedWithClient" class="badge badge-xs">{{ t('portalCard.shared') }}</span>
            <button class="btn btn-ghost btn-xs" @click="removeMilestone(m.id)">{{ t('common.delete') }}</button>
          </li>
        </ul>
        <form class="flex flex-wrap gap-2 mt-2" @submit.prevent="addMilestone">
          <input v-model="ms.title" required class="input input-sm flex-1" :placeholder="t('projects.newMilestone')" :aria-label="t('projects.newMilestone')">
          <input v-model="ms.dueDate" type="date" class="input input-sm" :aria-label="t('common.dueDate')">
          <button class="btn btn-sm">{{ t('common.add') }}</button>
        </form>
      </div>
    </section>

    <!-- Hours summary -->
    <section v-else-if="tab === 'summary' && summary" class="card bg-base-100 border border-base-300">
      <div class="card-body p-4">
        <div class="stats stats-vertical sm:stats-horizontal">
          <div class="stat"><div class="stat-title">{{ t('summary.closed') }}</div><div class="stat-value text-2xl">{{ formatDuration(summary.closedSeconds) }}</div></div>
          <div class="stat"><div class="stat-title">{{ t('summary.provisional') }}</div><div class="stat-value text-2xl opacity-70">{{ formatDuration(summary.provisional.seconds) }}</div></div>
          <div class="stat">
            <div class="stat-title">{{ t('summary.budget') }}</div>
            <div class="stat-value text-2xl">{{ summary.budgetMinutes == null ? t('summary.noBudget') : formatDuration(summary.budgetMinutes * 60) }}</div>
            <div v-if="summary.initialBudgetMinutes != null && summary.initialBudgetMinutes !== summary.budgetMinutes" class="stat-desc">{{ t('summary.initialBudget') }}: {{ formatDuration(summary.initialBudgetMinutes * 60) }}</div>
          </div>
        </div>
        <dl class="grid sm:grid-cols-2 gap-x-6 gap-y-1 text-sm mt-2">
          <dt class="opacity-70">{{ t('summary.consumption') }}</dt><dd>{{ pct(summary.consumption) }}</dd>
          <dt class="opacity-70">{{ t('summary.deviation') }}</dt><dd>{{ summary.deviationSeconds == null ? '—' : formatDuration(summary.deviationSeconds) }}</dd>
          <template v-if="summary.revisions > 1"><dt class="opacity-70">{{ t('summary.initialDeviation') }}</dt><dd>{{ summary.initialDeviationSeconds == null ? '—' : formatDuration(summary.initialDeviationSeconds) }}</dd></template>
          <dt class="opacity-70">{{ t('summary.remaining') }}</dt><dd>{{ summary.estimatedRemainingMinutes == null ? t('summary.noEstimate') : formatDuration(summary.estimatedRemainingMinutes * 60) }}</dd>
          <dt class="opacity-70">{{ t('summary.forecast') }}</dt><dd>{{ summary.forecastSeconds == null ? '—' : formatDuration(summary.forecastSeconds) }}</dd>
          <template v-if="me?.canViewFinance"><dt class="opacity-70">{{ t('projects.agreedAmount') }}</dt><dd>{{ amount ? `${amount} ${project.currency}` : t('common.unknown') }}</dd></template>
        </dl>
        <p class="text-xs opacity-70 mt-2">{{ t('summary.note') }}</p>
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

    <FinanceSummary v-else-if="tab === 'finance' && finance" :f="finance" />

    <AutomationRules v-else-if="tab === 'automations'" :project-id="id" :can-manage="canAutomate" />

    <div v-else-if="tab === 'details'" class="grid gap-4 lg:grid-cols-2">
      <form class="card bg-base-100 border border-base-300" @submit.prevent="saveDetails">
        <div class="card-body p-4 grid sm:grid-cols-2 gap-2">
          <label class="form-control sm:col-span-2"><span class="label text-sm">{{ t('common.name') }}</span><input v-model="details.name" required class="input input-sm w-full"></label>
          <label class="form-control sm:col-span-2"><span class="label text-sm">{{ t('common.description') }}</span><textarea v-model="details.description" rows="3" class="textarea textarea-sm w-full" /></label>
          <label class="form-control"><span class="label text-sm">{{ t('common.status') }}</span>
            <select v-model="details.status" class="select select-sm w-full"><option v-for="s in ['draft', 'active', 'on_hold', 'completed', 'archived']" :key="s" :value="s">{{ t(`projects.status.${s}`) }}</option></select>
          </label>
          <label class="form-control"><span class="label text-sm">{{ t('common.owner') }}</span>
            <select v-model="details.ownerId" class="select select-sm w-full"><option v-for="u in people" :key="u.id" :value="u.id">{{ u.name }}</option></select>
          </label>
          <label class="form-control"><span class="label text-sm">{{ t('common.startDate') }}</span><input v-model="details.startDate" type="date" class="input input-sm w-full"></label>
          <label class="form-control"><span class="label text-sm">{{ t('common.dueDate') }}</span><input v-model="details.dueDate" type="date" class="input input-sm w-full"></label>
          <label class="form-control"><span class="label text-sm">{{ t('projects.estimatedRemaining') }}</span><input v-model="details.remainingHours" type="number" min="0" step="0.25" class="input input-sm w-full"></label>
          <div class="sm:col-span-2"><button class="btn btn-primary btn-sm">{{ t('common.save') }}</button></div>
        </div>
      </form>
      <ProjectPortalCard v-if="me?.canPublish" :project-id="id" :version="project.version" :portal="project.portal" :eligible="!!project.client && project.area.kind === 'business'" @changed="reloadAll" />
      <HourlyBilling v-if="me?.canViewFinance" :project-id="id" :version="project.version" :currency="project.currency" :contract-type="project.contractType" :increment-minutes="project.billingIncrementMinutes" :personal="project.area.kind === 'personal'" @changed="reloadAll" />
      <DirectCosts v-if="me?.canViewFinance" :project-id="id" :currency="project.currency" />
      <BudgetCard :project-id="id" :version="project.version" :currency="project.currency" :can-finance="!!me?.canViewFinance" @changed="reloadAll" />
      <section class="card bg-base-100 border border-base-300">
        <div class="card-body p-4">
          <h2 class="card-title text-base">{{ t('projects.members') }}</h2>
          <p v-if="project.area.kind === 'personal'" class="text-sm opacity-70">{{ t('projects.personalNoMembers') }}</p>
          <template v-else>
            <ul><li v-for="m in project.members" :key="m.userId" class="py-1 flex items-center gap-2"><span class="flex-1">{{ m.name }}</span><button class="btn btn-ghost btn-xs" @click="setMember(m.userId, false)">{{ t('common.remove') }}</button></li></ul>
            <form class="flex gap-2 mt-2" @submit.prevent="newMember && setMember(newMember, true)">
              <select v-model="newMember" class="select select-sm flex-1" :aria-label="t('projects.addMember')"><option value="">—</option><option v-for="u in users" :key="u.id" :value="u.id">{{ who(u) }}</option></select>
              <button class="btn btn-sm">{{ t('projects.addMember') }}</button>
            </form>
          </template>
        </div>
      </section>
      <ExternalLinks resource="projects" :resource-id="id" :links="project.externalRefs" @changed="refresh" />
    </div>
  </div>
</template>

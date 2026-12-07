<script setup lang="ts">
// The task sheet (block-editor 05): a side panel (full screen on a phone) over the page you are on, opened by
// `?task=<id>`. Fields save as they change, with `version`; subtasks, logged time and the next planned blocks come
// computed from the API. Esc, the close button and the browser's «back» close it, and the focus goes back to the link
// that opened it.
// Keyboard (keyboard-first OR-5): the dialog is the `sheet` shortcut scope, so with the focus outside the fields the task
// letters (S A I D P E T L, `useTaskKeys`) act on this task, and J/K (↓/↑) go to the next or previous task of the list
// it was opened from (`useTaskOrigin`), replacing `?task=`. Closing after moving makes the last task seen that list's
// active row. While open, this task is «the current task» (`useCurrentTask`).
import type { TaskChange, TaskRef } from '~/composables/useTaskKeys'

interface Sheet {
  id: string, projectId: string, projectName: string, title: string, description: string | null, descriptionFormat: 'plain' | 'markdown', status: string, priority: string,
  assigneeId: string | null, estimateMinutes: number | null, dueDate: string | null, milestoneId: string | null, goalId: string | null, version: number,
  subtasks: { id: string, title: string, status: string }[], loggedMinutes: number,
  upcomingBlocks: { id: string, userId: string, userName: string, startsAt: string, endsAt: string }[], openSuggestions: number, openRequests: number
}
const { t } = useI18n()
const toasts = useToasts()
const timer = useTimer()
const { when } = useFormat()
const { taskId, sheetLink, close } = useTaskSheet()
const dialog = ref<HTMLDialogElement>()
const task = ref<Sheet | null>(null)
const failed = ref(false)
const description = ref<string | null>(null)
const loads = ref(0) // remounts the editor after a (re)load
type EditorApi = { startReview: (markdown: string) => void, reviewing: () => boolean, focus: () => void }
type AgentPanel = { open: (quote: string | null) => void, decide: (markdown: string | null) => void, postponed: () => void, agents: number }
const editorRef = ref<EditorApi | null>(null)
const agentPanel = ref<AgentPanel | null>(null)
/** After a suggestion was decided: the sheet (and the page under it) reload. */
async function afterAgent() {
  changed = true
  if (task.value) await load(task.value.id)
}
/** A request was sent: only the counts and the version move (the editor stays as it is, with the focus). */
async function afterSent() {
  const s = task.value
  if (!s) return
  try {
    const fresh = await $fetch<Sheet>(`/api/v1/tasks/${s.id}` as string)
    Object.assign(s, { openRequests: fresh.openRequests, openSuggestions: fresh.openSuggestions, version: fresh.version, description: fresh.description })
  }
  catch { /* the counts stay as they were */ }
}
const worked = ref<{ open: () => void } | null>(null)
/** Time added: the hours on the sheet (and the page under it) move. */
async function afterWorked() {
  changed = true
  if (task.value) await load(task.value.id)
}
const savedNote = ref('')
const milestones = ref<{ id: string, title: string }[]>([])
const goals = ref<{ id: string, title: string }[]>([])
const { data: users } = useLazyFetch<{ id: string, name: string, kind?: string }[]>('/api/v1/users', { query: { kind: 'all' }, default: () => [] })
const who = (u: { name: string, kind?: string }) => (u.kind === 'agent' ? `${u.name} (${t('api.agent')})` : u.name)
let opener: HTMLElement | null = null
let changed = false

async function load(id: string) {
  failed.value = false
  try {
    const s = await $fetch<Sheet>(`/api/v1/tasks/${id}` as string)
    if (taskId.value !== id) return // another task was opened meanwhile
    task.value = s
    description.value = s.description
    loads.value++
    savedNote.value = ''
    const [p, g] = await Promise.all([
      $fetch<{ milestones: { id: string, title: string }[] }>(`/api/v1/projects/${s.projectId}` as string).catch(() => ({ milestones: [] })),
      $fetch<{ id: string, title: string, state: string }[]>('/api/v1/goals', { query: { state: 'open' } }).catch(() => []),
    ])
    milestones.value = p.milestones
    goals.value = g
  }
  catch { failed.value = true }
}

async function follow(id: string | null, before: string | null) {
  if (id) {
    if (!before) {
      opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
      firstSeen = id
    }
    task.value = null
    await nextTick()
    if (!dialog.value?.open) dialog.value?.showModal()
    await load(id)
    await nextTick()
    document.getElementById('task-sheet-heading')?.focus()
    return
  }
  dialog.value?.close()
  task.value = null
  currentTask.clear()
  if (changed) { changed = false; await refreshNuxtData() }
  // Moved along the list with J/K: the list's active row becomes the last task seen (it takes the focus).
  const handedBack = !!before && before !== firstSeen && origin.returnTo(before)
  if (!handedBack && opener?.isConnected) opener.focus()
  opener = null
  firstSeen = null
}

// Keyboard (keyboard-first OR-5).
let firstSeen: string | null = null
const origin = useTaskOrigin()
const currentTask = useCurrentTask()
const sheetRef = computed<TaskRef | null>(() => {
  const s = task.value
  // Only once the task in the address is the one on screen: a letter never acts on the previous one while J/K loads.
  return s && s.id === taskId.value ? { id: s.id, version: s.version, title: s.title, status: s.status, assigneeId: s.assigneeId, priority: s.priority, dueDate: s.dueDate, estimateMinutes: s.estimateMinutes } : null
})
// While J/K loads the next task, the previous one is no longer «the current task»: ⌘K must not offer to change it.
watch(sheetRef, (r) => {
  if (r) currentTask.set(r)
  else if (taskId.value && currentTask.current.value?.id !== taskId.value) currentTask.clear()
})
/** New values (and `version`) of this task from a change made elsewhere — a letter, ⌘K — onto the sheet. */
function apply(tasks: readonly TaskRef[]) {
  const s = task.value
  const x = tasks.find(r => r.id === s?.id)
  if (!s || !x) return false
  // More than one write since what the sheet shows (someone else's, met as `stale` and read again): the rest of the task
  // — the description above all — may have changed too, so the whole task is read again before taking that version.
  if (x.version > s.version + 1) { void load(s.id); changed = true; return true }
  const { id: _id, ...rest } = x
  Object.assign(s, Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)))
  changed = true // the page under it shows it on close
  return true
}
const updates = useTaskUpdates()
updates.on(apply)
useTaskKeys({
  scope: 'sheet',
  current: () => (sheetRef.value ? [sheetRef.value] : []),
  // Also told to the list under the sheet, so its rows keep the new version.
  onUpdated: (tasks: TaskRef[], _change: TaskChange) => { if (apply(tasks)) updates.emit(tasks) },
  reload: async () => { if (task.value) await load(task.value.id) },
})
const route = useRoute()
const router = useRouter()
/** J/K: the next or previous task of the list the sheet was opened from, in the same sheet (the address follows). */
async function step(delta: 1 | -1) {
  const id = taskId.value
  const next = id && origin.neighbour(id, delta)
  if (!next) return
  await saveDescription()
  await router.replace({ query: { ...route.query, task: next } })
}
// One entry, with the `?` help's name and group (KeyboardShortcuts.vue lists it on every page).
const up = (e: KeyboardEvent) => e.key === 'ArrowUp' || e.key.toLowerCase() === 'k'
useShortcuts().register({
  name: 'sheet.nextPrevious', keys: ['j', 'k', 'arrowdown', 'arrowup'], scope: 'sheet', group: 'task', get label() { return t('shortcuts.sheetNext') },
  when: () => !!taskId.value && !!(origin.neighbour(taskId.value, 1) || origin.neighbour(taskId.value, -1)),
  run: e => step(up(e) ? -1 : 1),
})
watch(taskId, follow)
// Opened from a shared link or a notification: the dialog exists only once mounted.
onMounted(() => { if (taskId.value) follow(taskId.value, null) })

/** One field at a time, with `version`; on refusal, the sheet reloads to show what the server has. */
async function patch(fields: Record<string, unknown>) {
  const s = task.value
  if (!s) return
  try {
    const r = await $fetch<Partial<Sheet>>(`/api/v1/tasks/${s.id}` as string, { method: 'PATCH', body: { version: s.version, ...fields } })
    Object.assign(s, r)
    changed = true
    if (sheetRef.value) updates.emit([sheetRef.value]) // the list under it keeps the new version
    if (typeof fields.status === 'string') await timer.afterStatusChange(s.id, fields.status)
    return true
  }
  catch (e) {
    toasts.error(e)
    await load(s.id)
    return false
  }
}
const nul = (v: string) => (v === '' ? null : v)
function onField(name: 'title' | 'priority' | 'assigneeId' | 'dueDate' | 'milestoneId' | 'goalId' | 'estimateMinutes', ev: Event) {
  const v = (ev.target as HTMLInputElement | HTMLSelectElement).value
  if (name === 'title') { if (v.trim() && v !== task.value?.title) patch({ title: v.trim() }); return }
  if (name === 'estimateMinutes') { patch({ estimateMinutes: v === '' ? null : Math.max(0, Math.round(Number(v))) }); return }
  patch({ [name]: name === 'priority' ? v : nul(v) })
}
const tooLong = computed(() => (description.value?.length ?? 0) > 20000)
async function saveDescription() {
  if (!task.value || description.value === task.value.description || tooLong.value) return
  savedNote.value = t('common.saving')
  savedNote.value = await patch({ description: description.value }) ? t('common.saved') : ''
}
function onDescription(markdown: string | null) {
  description.value = markdown
  savedNote.value = ''
}
async function onCancel(ev: Event) {
  ev.preventDefault() // the route closes the dialog
  await saveDescription()
  close()
}
const closed = (s: string) => s === 'done' || s === 'cancelled'
const goalOptions = computed(() => {
  const s = task.value
  return s?.goalId && !goals.value.some(g => g.id === s.goalId) ? [...goals.value, { id: s.goalId, title: t('taskSheet.currentGoal') }] : goals.value
})
</script>

<template>
  <dialog
    ref="dialog" class="task-sheet bg-base-100 text-base-content p-0 m-0 ml-auto h-dvh max-h-none w-full max-w-none sm:w-[36rem] sm:border-l sm:border-base-300 shadow-xl backdrop:bg-black/40"
    aria-labelledby="task-sheet-heading" data-shortcut-scope="sheet" @cancel="onCancel"
  >
    <div class="flex flex-col h-full">
      <header class="flex items-center gap-2 px-4 sm:px-6 py-3 border-b border-[var(--line)]">
        <NuxtLink v-if="task" :to="`/projects/${task.projectId}`" class="link link-hover text-sm muted truncate inline-flex items-center min-h-6">{{ task.projectName }}</NuxtLink>
        <span v-else class="text-sm muted">{{ t('common.task') }}</span>
        <div class="ml-auto flex items-center gap-1">
          <template v-if="task">
            <StartButton :task-id="task.id" :label="task.title" />
            <PlanButton :task-id="task.id" :label="task.title" :assignee-id="task.assigneeId" />
          </template>
          <button type="button" class="btn btn-ghost btn-sm btn-circle" :aria-label="t('taskSheet.close')" :title="t('taskSheet.close')" @click="onCancel"><AppIcon name="close" :size="18" /></button>
        </div>
      </header>

      <div class="flex-1 overflow-y-auto px-4 sm:px-6 py-5 flex flex-col gap-6">
        <LoadError v-if="failed" @retry="taskId && load(taskId)" />
        <p v-else-if="!task" class="muted text-sm" role="status">{{ t('taskSheet.loading') }}</p>
        <template v-else>
          <h2 id="task-sheet-heading" tabindex="-1" class="text-xl font-semibold outline-none focus-visible:outline-2" :class="{ 'line-through muted': closed(task.status) }">{{ task.title }}</h2>

          <section class="grid gap-4 sm:grid-cols-2" :aria-label="t('taskSheet.fields')">
            <label class="form-control sm:col-span-2"><span class="label">{{ t('taskSheet.title') }}</span><input :value="task.title" required maxlength="300" class="input input-sm w-full" @change="onField('title', $event)"></label>
            <div class="form-control"><span class="label" aria-hidden="true">{{ t('common.status') }}</span><StatusSelect :status="task.status" :label="task.title" :change="status => patch({ status })" /></div>
            <label class="form-control"><span class="label">{{ t('tasks.priority') }}</span>
              <select :value="task.priority" class="select select-sm w-full" @change="onField('priority', $event)"><option v-for="p in ['low', 'normal', 'high', 'urgent']" :key="p" :value="p">{{ t(`tasks.priorities.${p}`) }}</option></select>
            </label>
            <label class="form-control"><span class="label">{{ t('tasks.assignee') }}</span>
              <select :value="task.assigneeId ?? ''" class="select select-sm w-full" @change="onField('assigneeId', $event)"><option value="">{{ t('tasks.unassigned') }}</option><option v-for="u in users" :key="u.id" :value="u.id">{{ who(u) }}</option></select>
            </label>
            <label class="form-control"><span class="label">{{ t('tasks.estimate') }}</span><input :value="task.estimateMinutes ?? ''" type="number" min="0" max="100000" step="15" class="input input-sm w-full" @change="onField('estimateMinutes', $event)"></label>
            <label class="form-control"><span class="label">{{ t('common.dueDate') }}</span><input :value="task.dueDate ?? ''" type="date" class="input input-sm w-full" @change="onField('dueDate', $event)"></label>
            <label class="form-control"><span class="label">{{ t('tasks.milestone') }}</span>
              <select :value="task.milestoneId ?? ''" class="select select-sm w-full" @change="onField('milestoneId', $event)"><option value="">—</option><option v-for="m in milestones" :key="m.id" :value="m.id">{{ m.title }}</option></select>
            </label>
            <label class="form-control sm:col-span-2"><span class="label">{{ t('taskSheet.goal') }}</span>
              <select :value="task.goalId ?? ''" class="select select-sm w-full" @change="onField('goalId', $event)"><option value="">—</option><option v-for="g in goalOptions" :key="g.id" :value="g.id">{{ g.title }}</option></select>
            </label>
          </section>

          <section class="flex flex-col gap-2">
            <span class="label" aria-hidden="true">{{ t('common.description') }}</span>
            <ClientOnly>
              <DescriptionAgent
                ref="agentPanel" :resource="{ type: 'task', id: task.id }" :label="task.title" :version="task.version"
                :open-requests="task.openRequests" :open-suggestions="task.openSuggestions" :editor="editorRef" @changed="afterAgent" @sent="afterSent"
              />
              <LazyBlockEditor
                ref="editorRef" :key="`${task.id}-${loads}`" :source="task.description" :format="task.descriptionFormat" :label="`${t('common.description')}: ${task.title}`"
                ask-agent :agents="agentPanel?.agents ?? 0" @change="onDescription" @commit="saveDescription"
                @ask="q => agentPanel?.open(q)" @reviewed="md => agentPanel?.decide(md)" @review-cancelled="agentPanel?.postponed()"
              />
            </ClientOnly>
            <p class="text-meta muted">{{ t('taskSheet.descriptionHelp') }} <span role="status">{{ savedNote }}</span></p>
            <p v-if="tooLong" class="text-meta text-error" role="alert">{{ t('taskSheet.tooLong') }}</p>
          </section>

          <section class="flex flex-col gap-2" aria-labelledby="task-sheet-time">
            <h3 id="task-sheet-time" class="section-title">{{ t('taskSheet.time') }}</h3>
            <p class="text-sm num">
              {{ task.estimateMinutes ? t('taskSheet.loggedOf', { logged: formatMinutes(task.loggedMinutes), estimate: formatMinutes(task.estimateMinutes) }) : t('taskSheet.logged', { logged: formatMinutes(task.loggedMinutes) }) }}
            </p>
            <p v-if="!task.estimateMinutes" class="text-meta muted">{{ t('taskSheet.noEstimate') }}</p>
            <div><button type="button" class="btn btn-sm gap-2" @click="worked?.open()"><AppIcon name="plus" :size="16" />{{ t('worked.open') }}</button></div>
            <AddWorkedTime ref="worked" :task-id="task.id" :task-title="task.title" @saved="afterWorked" />
          </section>

          <section class="flex flex-col gap-2" aria-labelledby="task-sheet-blocks">
            <h3 id="task-sheet-blocks" class="section-title">{{ t('taskSheet.blocks') }}</h3>
            <p v-if="!task.upcomingBlocks.length" class="text-sm muted">{{ t('taskSheet.noBlocks') }}</p>
            <ul v-else class="rows text-sm">
              <li v-for="b in task.upcomingBlocks" :key="b.id" class="flex flex-wrap gap-x-2"><span class="num">{{ when(b.startsAt) }}–{{ when(b.endsAt).split(', ').pop() }}</span><span class="muted">{{ b.userName }}</span></li>
            </ul>
          </section>

          <section class="flex flex-col gap-2" aria-labelledby="task-sheet-subtasks">
            <h3 id="task-sheet-subtasks" class="section-title">{{ t('taskSheet.subtasks') }}</h3>
            <p v-if="!task.subtasks.length" class="text-sm muted">{{ t('taskSheet.noSubtasks') }}</p>
            <ul v-else class="rows text-sm">
              <li v-for="s in task.subtasks" :key="s.id" class="flex items-center gap-2">
                <NuxtLink :to="sheetLink(s.id)" class="link link-hover flex-1 min-w-0 inline-flex items-center min-h-6" :class="{ 'line-through muted': closed(s.status) }">{{ s.title }}</NuxtLink>
                <span class="badge badge-sm status-pill" :class="`status-${s.status}`">{{ t(`tasks.status.${s.status}`) }}</span>
              </li>
            </ul>
          </section>
        </template>
      </div>
    </div>
  </dialog>
</template>

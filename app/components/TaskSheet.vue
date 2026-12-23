<script setup lang="ts">
// The task sheet (block-editor 05): a side panel (full screen on a phone) over the page you are on, opened by
// `?task=<id>`. A view of the work first (ui-review tasques ronda 1): one editable title, the main properties in a
// compact row (status, priority, assignee, due date), then the description and the subtasks, then time and blocks; the
// milestone, goal and estimate sit in «More properties». Fields save as they change, with `version`, one write at a time;
// subtasks, logged time and the next planned blocks come computed from the API. Esc, the close button and the browser's
// «back» close it, and the focus goes back to the link that opened it.
// Keyboard (keyboard-first OR-5): the dialog is the `sheet` shortcut scope, so with the focus outside the fields the task
// letters (S A I D P E T L, `useTaskKeys`) act on this task, and J/K (↓/↑) go to the next or previous task of the list
// it was opened from (`useTaskOrigin`), replacing `?task=`. Closing after moving makes the last task seen that list's
// active row. While open, this task is «the current task» (`useCurrentTask`).
// The description draft is never thrown away in silence: a failed save keeps it in the editor with «Try again» /
// «Discard changes», and leaving the task (close, J/K, «back», a link) saves it first and asks if that fails.
// A conflict (someone else changed the description while it was being edited: met as `stale`, or read again) is never
// solved by a save on its own (ui-review tasques ronda 3): nothing is saved — not on leaving the editor, not on leaving
// the task, not a save already queued — until the person chooses «Show their version» / «Save mine anyway» / «Discard
// mine»; leaving the task meanwhile asks.
import type { TaskRef } from '~/composables/useTaskKeys'

interface Sheet {
  id: string, projectId: string, projectName: string, title: string, description: string | null, descriptionHtml: string | null, descriptionFormat: 'plain' | 'markdown', status: string, priority: string,
  assigneeId: string | null, reviewerId?: string | null, estimateMinutes: number | null, dueDate: string | null, milestoneId: string | null, goalId: string | null, version: number,
  paymentId?: string | null, parallel?: boolean,
  subtasks: { id: string, title: string, status: string }[], loggedMinutes: number, overEstimate: boolean,
  upcomingBlocks: { id: string, userId: string, userName: string, startsAt: string, endsAt: string }[], openSuggestions: number, openRequests: number
}
const { t, locale } = useI18n()
const toasts = useToasts()
const errorMessage = useErrorMessage()
const { confirm } = useConfirm()
const timer = useTimer()
const { when } = useFormat()
const { taskId, sheetLink, close } = useTaskSheet()
const uid = useId()
const dialog = ref<HTMLDialogElement>()
const task = ref<Sheet | null>(null)
const failed = ref(false)
const description = ref<string | null>(null)
const loads = ref(0) // remounts the editor after a (re)load that brings another description
let reviewedEditor: EditorApi | null = null // the editor that finished a review with kept changes: read-only until remounted
function onReviewed(markdown: string | null) {
  if (markdown !== null) reviewedEditor = editorRef.value
  agentPanel.value?.decide(markdown)
}
type EditorApi = { startReview: (markdown: string) => void, reviewing: () => boolean, focus: () => void, flush: () => void }
type AgentPanel = { open: (quote: string | null) => void, decide: (markdown: string | null) => void, postponed: () => void, agents: number }
const editorRef = ref<EditorApi | null>(null)
const agentPanel = ref<AgentPanel | null>(null)
/** After a suggestion was decided: the sheet (and the page under it) reload. A review the editor applied (accepted on
 *  the server or refused) remounts the editor with the server's description; a rejection keeps what is being written. */
async function afterAgent(reviewed: boolean) {
  changed = true
  if (task.value) await load(task.value.id, reviewed ? { remountEditor: reviewedEditor } : {})
}
/** A request was sent: only the counts and the version move (the editor stays as it is, with the focus). */
function afterSent() {
  const s = task.value
  if (!s) return
  return serial(async () => { // a read, in the writes' queue like every read of the sheet
    if (task.value !== s) return
    try {
      const fresh = await $fetch<Sheet>(`/api/v1/tasks/${s.id}` as string)
      Object.assign(s, { openRequests: fresh.openRequests, openSuggestions: fresh.openSuggestions, version: fresh.version, description: fresh.description, descriptionHtml: fresh.descriptionHtml, descriptionFormat: fresh.descriptionFormat })
    }
    catch { /* the counts stay as they were */ }
  })
}
const worked = ref<{ open: () => void } | null>(null)
/** Time added: the hours on the sheet (and the page under it) move. */
async function afterWorked() {
  changed = true
  if (task.value) await load(task.value.id)
}
// One discreet line for every save of the sheet (fields and description): «Saving…», then «Saved» for a moment.
const savedNote = ref('')
let noteTimer: ReturnType<typeof setTimeout> | undefined
function note(state: 'saving' | 'saved' | '') {
  clearTimeout(noteTimer)
  savedNote.value = state === 'saving' ? t('common.saving') : state === 'saved' ? t('common.saved') : ''
  if (state === 'saved') noteTimer = setTimeout(() => { savedNote.value = '' }, 4000)
}
const milestones = ref<{ id: string, title: string }[]>([])
const goals = ref<{ id: string, title: string }[]>([])
const { data: users } = useRead<{ id: string, name: string, kind?: string }[]>('/api/v1/users', { lazy: true, query: { kind: 'all' }, default: () => [] })
const who = (u: { name: string, kind?: string }) => (u.kind === 'agent' ? `${u.name} (${t('api.agent')})` : u.name)
let opener: HTMLElement | null = null
let changed = false

/** The description typed and not yet saved (the server's is `task.description`). */
const descDirty = computed(() => !!task.value && description.value !== task.value.description)
/** The server's description the draft was written on: it follows the server whenever the draft equals it. */
const base = ref<string | null>(null)
watch(() => [task.value?.id, task.value?.description, description.value] as const, ([id, server, draft]) => {
  if (id && draft === server) base.value = server ?? null
}, { immediate: true })
/** The last description this sheet saved, as it was sent: the server may store it trimmed while the editor keeps
 *  sending what it shows, so that text needs no other save. */
let savedDraft: { id: string, text: string | null, stored: string | null } | null = null
const draftSaved = () => !!task.value && savedDraft?.id === task.value.id && savedDraft.stored === task.value.description
  && savedDraft.text === description.value
/** Someone else changed the description under a draft: pending until the person decides. */
const conflict = computed(() => descDirty.value && task.value?.description !== base.value)
const showTheirs = ref(false)
watch(conflict, (c) => { if (!c) showTheirs.value = false })

/**
 * Reads the task. The same task read again (a refused change, time added, someone else's write) keeps a description
 * being written: only another task, a description that changed on the server with no draft, or `remount` reset it.
 */
async function read(id: string, opts: { remountEditor?: EditorApi | null } = {}) {
  try {
    const s = await $fetch<Sheet>(`/api/v1/tasks/${id}` as string)
    if (taskId.value !== id) return // another task was opened meanwhile
    failed.value = false // only a read that worked clears the error (a «Retry» that fails again keeps it)
    // A decided suggestion remounts the editor that reviewed it, if it is still there (another read may have shown a
    // newer description in a new editor, where someone may be typing already).
    const remount = opts.remountEditor !== undefined && opts.remountEditor === editorRef.value
    const before = task.value
    const same = before?.id === id
    // An older read than what the sheet shows (two reads crossed) is dropped. A remount it was asked for (a decided
    // suggestion: the editor waits read-only) shows the description the sheet has, unless a draft is being written on it.
    if (same && s.version < before.version) {
      if (remount) { description.value = before.description; descError.value = null; loads.value++ }
      return
    }
    const keepDraft = same && !remount && descDirty.value
    task.value = s
    if (!keepDraft) {
      if (!same || remount || before?.description !== s.description) loads.value++
      description.value = s.description
      descError.value = null
    }
    if (!same) note('')
    void readOptions(s.id, s.projectId) // not in the queue: a slow one never holds a save, Esc or J/K
  }
  catch (e) {
    // The task on screen read again: it stays, with what is typed, and the toast says the read failed. Not after a
    // decided suggestion (its editor waits read-only): the error and its «Retry» read it whole again.
    if (task.value?.id === id && opts.remountEditor === undefined && !failed.value) toasts.error(e)
    else failed.value = true
  }
}
/** The milestones and goals the sheet offers, for the task still open (the last read asked wins). */
let optionReads = 0
async function readOptions(id: string, projectId: string) {
  const n = ++optionReads
  const [p, g] = await Promise.all([
    $fetch<{ milestones: { id: string, title: string }[] }>(`/api/v1/projects/${projectId}` as string).catch(() => ({ milestones: [] })),
    $fetch<{ id: string, title: string, state: string }[]>('/api/v1/goals', { query: { state: 'open' } }).catch(() => []),
  ])
  if (task.value?.id !== id || n !== optionReads) return
  milestones.value = p.milestones
  goals.value = g
}

/** Every read of the sheet goes through the writes' queue, so none lands between a write and its answer (a stale
 *  object, a base moved by a late answer); a read made inside a write calls `read` itself. */
const load = (id: string, opts: { remountEditor?: EditorApi | null } = {}) => serial(() => read(id, opts))

async function follow(id: string | null, before: string | null) {
  if (id) {
    if (!before) {
      opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
      firstSeen = id
    }
    task.value = null
    failed.value = false
    editingDue.value = false
    descOpen.value = false
    await nextTick()
    if (!dialog.value?.open) dialog.value?.showModal()
    await load(id)
    await nextTick()
    autosize()
    // The (visually hidden) heading takes the focus: a screen reader hears the task, the letters act on it, and no
    // ring is drawn around text that is not a control.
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
  return s && s.id === taskId.value ? toTaskRef(s) : null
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
  const { id: _id, version, ...rest } = x
  // The fields it brings show at once; the version is never taken from it. A change made elsewhere (a letter, ⌘K, undo)
  // may come after a `stale` that read someone else's write — the description above all — so the whole task is read
  // again (a draft is kept, and a changed description becomes the conflict to decide); hours and «per sobre» with it.
  Object.assign(s, Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)))
  if (version > s.version) {
    const p = load(s.id)
    applying = p
    void p.finally(() => { if (applying === p) applying = null })
  }
  changed = true // the page under it shows it on close
  return true
}
// The read `apply` started: a `stale` from a shortcut hands the task over (→ apply) and then asks for a reload, which
// waits for that read instead of making a second one.
let applying: Promise<void> | null = null
const updates = useTaskUpdates()
updates.on(apply)
useTaskKeys({
  scope: 'sheet',
  current: () => (sheetRef.value ? [sheetRef.value] : []),
  // Told to every listener — this sheet's `apply` among them — so the list under it keeps the new version too.
  onUpdated: (tasks: TaskRef[]) => updates.emit(tasks),
  reload: async () => { if (applying) await applying; else if (task.value) await load(task.value.id) },
})
const route = useRoute()
const router = useRouter()
/** J/K: the next or previous task of the list the sheet was opened from, in the same sheet (the address follows). */
async function step(delta: 1 | -1) {
  const id = taskId.value
  const next = id && origin.neighbour(id, delta)
  if (!next) return
  await router.replace({ query: { ...route.query, task: next } }) // the guard below saves the description first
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

// ---- Leaving the task with a description not saved (close, Esc, J/K, «back», a link, ⌘K): save it first; if that
// fails, ask. «Keep editing» stays on the task with the focus in the editor.
async function mayLeave() {
  // A field still being saved (a priority, then the title and Esc): it is sent before leaving; if one is refused, the
  // sheet stays, showing what the server has.
  // A refusal counts once the sheet shows the server's values again, so one being reread when leaving counts too.
  // The description is saved again while more was typed during its save: it leaves only with what is on screen sent.
  const refusedBefore = refused
  for (;;) {
    for (let q = queue; ; q = queue) {
      await q
      if (q === queue) break // nothing queued meanwhile
    }
    if (refused > refusedBefore) return false
    editorRef.value?.flush()
    if (!descDirty.value || draftSaved()) return true
    // With a conflict pending nothing is saved: the person decides (here, or on the sheet with «Keep editing»).
    if (conflict.value || !await saveDescription()) break
  }
  const text = conflict.value ? t('taskSheet.leaveConflict') : tooLong.value ? t('taskSheet.leaveTooLong') : t('taskSheet.leaveText')
  const go = await confirm({ title: t('taskSheet.leaveTitle'), text, confirmLabel: t('taskSheet.discard'), danger: true })
  if (go) { description.value = task.value?.description ?? null; descError.value = null; return true }
  await nextTick()
  editorRef.value?.focus()
  return false
}
function beforeUnload(e: BeforeUnloadEvent) {
  editorRef.value?.flush()
  if (!descDirty.value || draftSaved()) return
  e.preventDefault()
  e.returnValue = ''
}
let removeGuard = () => {}
onMounted(() => {
  removeGuard = router.beforeEach((to, from) => {
    const id = typeof from.query.task === 'string' ? from.query.task : null
    if (!id || task.value?.id !== id || (to.path === from.path && to.query.task === id)) return true
    return mayLeave()
  })
  window.addEventListener('beforeunload', beforeUnload)
})
onBeforeUnmount(() => { removeGuard(); window.removeEventListener('beforeunload', beforeUnload); clearTimeout(noteTimer) })

// ---- Saving. One write at a time, so each one carries the version the previous one returned.
let queue: Promise<unknown> = Promise.resolve()
let refused = 0 // writes refused and reread so far (the guard compares)
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn)
  queue = run.catch(() => {})
  return run
}
/** One field at a time, with `version`; on refusal, the toast says why and the sheet shows what the server has. */
async function patch(fields: Record<string, unknown>) {
  const id = task.value?.id
  if (!id) return false
  const ok = await serial(async () => {
    const s = task.value
    if (!s || s.id !== id) return false // another task is on screen now
    note('saving')
    try {
      const r = await $fetch<Partial<Sheet>>(`/api/v1/tasks/${s.id}` as string, { method: 'PATCH', body: { version: s.version, ...fields } })
      Object.assign(s, r)
      changed = true
      if (sheetRef.value) updates.emit([sheetRef.value]) // the list under it keeps the new version
      note('saved')
      return true
    }
    catch (e) {
      note('')
      toasts.error(e)
      await read(s.id) // already in the queue
      refused++
      return false
    }
  })
  if (ok && typeof fields.status === 'string') await timer.afterStatusChange(id, fields.status)
  return ok
}
const nul = (v: string) => (v === '' ? null : v)
/** A select of the sheet: on refusal it shows the server's value again (Vue would not, the value being the same). */
async function onSelect(name: 'priority' | 'assigneeId' | 'reviewerId' | 'milestoneId' | 'goalId', ev: Event) {
  const el = ev.target as HTMLSelectElement
  const ok = await patch({ [name]: name === 'priority' ? el.value : nul(el.value) })
  if (!ok) { await nextTick(); el.value = task.value?.[name] ?? '' }
}

// ---- Title: one, looking like a title; saved on Enter or on leaving it.
const titleEl = ref<HTMLTextAreaElement>()
function autosize() {
  const el = titleEl.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${el.scrollHeight}px`
}
watch(() => task.value?.title, () => nextTick(autosize))
let titleSaving: string | null = null // Enter, then leaving the field: one write
async function commitTitle() {
  const el = titleEl.value
  const s = task.value
  if (!el || !s) return
  const v = el.value.replace(/\s+/g, ' ').trim()
  if (v === titleSaving) return
  if (!v || v === s.title) { el.value = s.title; autosize(); return } // a title is never empty
  titleSaving = v
  const ok = await patch({ title: v })
  titleSaving = null
  if (!ok && titleEl.value) { titleEl.value.value = task.value?.title ?? ''; autosize() }
}

// ---- Due date: said the way people say it; a date field while changing it.
const editingDue = ref(false)
const dueInput = ref<HTMLInputElement>()
const dueButton = ref<HTMLButtonElement>()
async function editDue() {
  editingDue.value = true
  await nextTick()
  dueInput.value?.focus()
  try { if (window.matchMedia('(pointer: coarse)').matches) dueInput.value?.showPicker() }
  catch { /* the field is there to type in */ }
}
async function commitDue(back: boolean) {
  if (!editingDue.value) return
  const v = dueInput.value?.value ?? ''
  editingDue.value = false
  if (task.value && v !== (task.value.dueDate ?? '')) await patch({ dueDate: nul(v) })
  if (back) { await nextTick(); dueButton.value?.focus() }
}
async function cancelDue() {
  editingDue.value = false
  await nextTick()
  dueButton.value?.focus()
}
/** A picked date on a touch screen is the answer; typed with a keyboard, it waits for Enter or leaving the field. */
function onDueChange() {
  if (window.matchMedia('(pointer: coarse)').matches) void commitDue(true)
}

// ---- Estimate, in hours: «1,5», «1.5», «1,5 h», «90 min», «1:30»; ↑/↓ add or take 0,25 h. The API keeps minutes.
const moreOpen = ref(false)
const estInput = ref<HTMLInputElement>()
const estDraft = ref('')
const estInvalid = ref(false)
const hours = (m: number | null | undefined) => (m == null ? '' : (m / 60).toLocaleString(locale.value, { maximumFractionDigits: 2, useGrouping: false }))
const MAX_MINUTES = 10_000_000
function parseEstimate(text: string): number | null | undefined {
  if (!text.trim()) return null
  const m = parseDuration(text)
  return m === null || m > MAX_MINUTES ? undefined : m // undefined: not a duration
}
// While an estimate is being saved the field is read-only (it keeps the focus): one estimate at a time, no answer
// racing what is typed next.
const estSaving = ref(false)
watch(() => [task.value?.id, task.value?.estimateMinutes], () => { estDraft.value = hours(task.value?.estimateMinutes); estInvalid.value = false }, { immediate: true })
function onEstInput() {
  if (estInvalid.value) estInvalid.value = parseEstimate(estDraft.value) === undefined // once said, it follows the typing
}
async function commitEstimate() {
  const s = task.value
  if (!s || estDraft.value.trim() === hours(s.estimateMinutes)) { estInvalid.value = false; return }
  if (estSaving.value) return
  const m = parseEstimate(estDraft.value)
  estInvalid.value = m === undefined
  if (m === undefined) return
  estSaving.value = true
  try { if (m !== s.estimateMinutes && await patch({ estimateMinutes: m })) await rereadHours(s.id) }
  finally { estSaving.value = false }
  if (task.value === s) estDraft.value = hours(s.estimateMinutes) // written as the server has it
}
/** «Per sobre» is the server's (the PATCH answers the task, not the sheet): read it again, with the hours, at once. Only
 *  those two fields, so a description being written is never touched. */
async function rereadHours(id: string) {
  try {
    const r = await $fetch<Pick<Sheet, 'estimateMinutes' | 'loggedMinutes' | 'overEstimate'>>(`/api/v1/tasks/${id}` as string)
    // Only the reading of the estimate on screen: a newer change brings its own.
    if (task.value?.id === id && task.value.estimateMinutes === r.estimateMinutes) Object.assign(task.value, { loggedMinutes: r.loggedMinutes, overEstimate: r.overEstimate })
  }
  catch { /* the next read of the sheet brings it */ }
}
function stepEstimate(delta: 1 | -1) {
  if (estSaving.value) return
  const now = parseEstimate(estDraft.value)
  if (now === undefined) { estInvalid.value = true; return }
  estDraft.value = hours(Math.max(0, Math.round((now ?? 0) / 15) * 15 + delta * 15))
  estInvalid.value = false
}
async function addEstimate() {
  moreOpen.value = true
  await nextTick()
  estInput.value?.focus()
  estInput.value?.select()
}

// ---- Description.
const tooLong = computed(() => (description.value?.length ?? 0) > 20000)
const descError = ref<{ code: 'stale' | 'failed', text: string } | null>(null)
const problemText = computed(() => (tooLong.value ? t('taskSheet.tooLong') : descError.value?.text ?? ''))
const editorFocused = ref(false)
/**
 * Saves the draft; false when it could not (it stays in the editor, and the sheet says why). With a conflict pending
 * only `overwrite` («Save mine anyway») saves, on top of the version read last — checked when its turn in the queue
 * comes, so a save queued before the conflict does not go out either.
 */
async function saveDescription(opts: { overwrite?: boolean } = {}): Promise<boolean> {
  editorRef.value?.flush()
  const id = task.value?.id
  if (!id) return true
  const seen = task.value?.description // theirs, as shown when «Save mine anyway» was pressed
  return serial(async () => {
    const s = task.value
    if (!s || s.id !== id) return false
    if (description.value === s.description) { descError.value = null; return true }
    if (tooLong.value || (conflict.value && !opts.overwrite)) return false
    // Another version of theirs came in while it waited in the queue: the banner shows it, the person decides again.
    if (opts.overwrite && s.description !== seen) return false
    // A `stale` that only moved other fields (the description is still the one the draft was written on) saves on top
    // of the new version once; a changed description is a conflict.
    for (let attempt = 0; attempt < 2; attempt++) {
      note('saving')
      try {
        const sent = description.value
        const r = await $fetch<Partial<Sheet>>(`/api/v1/tasks/${s.id}` as string, { method: 'PATCH', body: { version: s.version, description: sent } })
        Object.assign(s, r)
        // Ours now: what is typed meanwhile builds on it (no conflict), and the text sent counts as saved even when the
        // server stored it trimmed — while the server still has that text. (No read lands meanwhile: they queue too.)
        if (task.value === s) {
          base.value = s.description ?? null
          savedDraft = { id: s.id, text: sent, stored: s.description ?? null }
        }
        changed = true
        descError.value = null
        if (sheetRef.value) updates.emit([sheetRef.value])
        note('saved')
        return true
      }
      catch (e) {
        note('')
        if (errorCode(e) !== 'stale') {
          // The server's reason when it gave one (too long, no permission…); a lost connection needs no more words.
          descError.value = { code: 'failed', text: errorCode(e) === 'generic' ? t('taskSheet.saveFailed') : `${t('taskSheet.saveFailed')} ${errorMessage(e)}` }
          return false
        }
        const shown = s.description // what the person saw last: theirs, when overwriting
        try {
          const fresh = await $fetch<Sheet>(`/api/v1/tasks/${id}` as string)
          if (task.value?.id !== id) return false
          Object.assign(s, fresh)
          changed = true
        }
        catch {
          descError.value = { code: 'failed', text: t('taskSheet.saveFailed') }
          return false
        }
        descError.value = null
        if (description.value === s.description) return true // they wrote the same
        // Overwriting goes on only if theirs is still the version that was shown; otherwise the new one is shown.
        if (opts.overwrite ? s.description !== shown : conflict.value) return false
      }
    }
    return false
  })
}
/** Everything typed saved (also what was typed during the save), as leaving does; false on a conflict or a failure. */
async function saveTyped() {
  for (;;) {
    if (!await saveDescription()) return false
    editorRef.value?.flush()
    if (!descDirty.value || draftSaved()) return true
  }
}
/** The focus stays in the editor when a save fails, unless it has gone on to another field to type in. */
function backToEditor() {
  const a = document.activeElement
  if (a instanceof HTMLElement && a.matches('input, select, textarea') && dialog.value?.contains(a)) return
  editorRef.value?.focus()
}
async function onCommit() {
  // A conflict waits for a decision: leaving the editor saves nothing and leaves the focus where it went.
  if (conflict.value) return
  if (!await saveDescription()) backToEditor()
}
async function retry() {
  if (!await saveDescription()) backToEditor()
}
/** «Save mine anyway»: the draft replaces their description, on top of the version just read (explicitly). */
async function overwrite() {
  await saveDescription({ overwrite: true })
  // Saved (or failed for another reason): the banner and its button are gone, the focus goes back to the text. Their
  // newer version met meanwhile keeps the banner, with that version.
  if (!conflict.value) backToEditor()
}
/** The editor loads apart: the focus goes into it once it is there. */
async function focusEditorSoon() {
  const id = task.value?.id
  for (let i = 0; i < 40 && id && task.value?.id === id; i++) {
    await new Promise(r => setTimeout(r, 50))
    if (dialog.value?.querySelector('.be-doc') && editorRef.value) { editorRef.value.focus(); return }
  }
}
async function discardDraft() {
  const s = task.value
  if (!s) return
  description.value = s.description
  descError.value = null
  loads.value++
  await focusEditorSoon() // the editor comes back with the server's text
}
// ---- An empty description is one line, «Add a description», until it is reached for (ui-review tasques ronda 3).
const descOpen = ref(false)
const descSection = ref<HTMLElement>()
const showEditor = computed(() => {
  const s = task.value
  return !!s && (descOpen.value || !!s.description || !!description.value || !!descError.value || s.openSuggestions > 0 || s.openRequests > 0)
})
async function openDescription() {
  descOpen.value = true
  await focusEditorSoon()
}
/** Left empty: back to the line, unless the focus went to one of the editor's own dialogs (link, shortcuts, agent). */
function onDescFocusOut(ev: FocusEvent) {
  const to = ev.relatedTarget as HTMLElement | null
  editorFocused.value = (ev.currentTarget as HTMLElement).contains(to)
  if (editorFocused.value || description.value || task.value?.description) return
  if (to) {
    if (!descSection.value?.contains(to) && !to.closest('dialog:not(.task-sheet)')) descOpen.value = false
    return
  }
  // Nowhere (a click on the page, or another window): only once the window still has the focus.
  setTimeout(() => { if (document.hasFocus() && !descSection.value?.contains(document.activeElement) && !description.value) descOpen.value = false })
}
function onDescription(markdown: string | null) {
  description.value = markdown
}
function onCancel(ev: Event) {
  ev.preventDefault() // the route closes the dialog (and the guard keeps the description)
  if (titleEl.value && task.value && titleEl.value.value.trim() && titleEl.value.value !== task.value.title) void commitTitle()
  close()
}
const closed = (s: string) => s === 'done' || s === 'cancelled'
const goalOptions = computed(() => {
  const s = task.value
  return s?.goalId && !goals.value.some(g => g.id === s.goalId) ? [...goals.value, { id: s.goalId, title: t('taskSheet.currentGoal') }] : goals.value
})
/** What «More properties» holds, said on its summary so nothing is hidden. */
const moreSummary = computed(() => {
  const s = task.value
  if (!s) return ''
  const parts = [
    s.milestoneId && `${t('tasks.milestone')}: ${milestones.value.find(m => m.id === s.milestoneId)?.title ?? '…'}`,
    s.goalId && `${t('taskSheet.goal')}: ${goalOptions.value.find(g => g.id === s.goalId)?.title ?? '…'}`,
    s.reviewerId && `${t('tasks.reviewer')}: ${users.value?.find(u => u.id === s.reviewerId)?.name ?? '…'}`,
    s.estimateMinutes != null && `${t('taskSheet.estimateShort')}: ${formatMinutes(s.estimateMinutes)}`,
    s.paymentId && t('taskSheet.paymentWait'),
  ].filter(Boolean)
  return parts.length ? parts.join(' · ') : t('taskSheet.moreEmpty')
})
</script>

<template>
  <dialog
    ref="dialog" class="task-sheet bg-(--surface-raised) text-base-content p-0 m-0 ml-auto h-dvh max-h-none w-full max-w-none sm:w-[36rem] sm:border-l sm:border-(--edge) shadow-xl"
    aria-labelledby="task-sheet-heading" data-shortcut-scope="sheet" @cancel="onCancel"
  >
    <div class="flex flex-col h-full">
      <header class="flex items-center gap-2 px-4 sm:px-6 py-3 border-b border-[var(--line)]">
        <NuxtLink v-if="task" :to="`/projects/${task.projectId}`" class="link link-hover text-sm muted truncate inline-flex items-center min-h-6 min-w-0">{{ task.projectName }}</NuxtLink>
        <span v-else class="text-sm muted">{{ t('common.task') }}</span>
        <span role="status" class="text-meta muted whitespace-nowrap shrink-0">{{ savedNote }}</span>
        <div class="ml-auto flex items-center gap-1 shrink-0">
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
          <h2 id="task-sheet-heading" tabindex="-1" class="sr-only">{{ task.title }}</h2>

          <div class="flex flex-col gap-3">
            <textarea
              ref="titleEl" :value="task.title" rows="1" required maxlength="300" :aria-label="t('taskSheet.title')" spellcheck="true"
              class="sheet-title textarea field-quiet w-full resize-none overflow-hidden -mx-2 px-2 py-1 text-xl sm:text-2xl font-bold leading-snug"
              :class="{ 'line-through muted': closed(task.status) }"
              @input="autosize" @keydown.enter.prevent="commitTitle" @blur="commitTitle"
            />

            <section class="sheet-props grid grid-cols-[max-content_minmax(0,1fr)] sm:grid-cols-[max-content_minmax(0,1fr)_max-content_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5" :aria-label="t('taskSheet.fields')">
              <span class="text-meta muted" aria-hidden="true">{{ t('common.status') }}</span>
              <div class="min-w-0"><StatusSelect class="max-sm:h-9" :status="task.status" :label="task.title" :change="status => patch({ status })" /></div>

              <label :for="`${uid}-prio`" class="text-meta muted">{{ t('tasks.priority') }}</label>
              <div class="min-w-0">
                <select :id="`${uid}-prio`" :value="task.priority" class="select select-sm status-pill w-auto max-sm:h-9" :class="`prio-${task.priority}`" @change="onSelect('priority', $event)">
                  <option v-for="p in ['low', 'normal', 'high', 'urgent']" :key="p" :value="p">{{ t(`tasks.priorities.${p}`) }}</option>
                </select>
              </div>

              <label :for="`${uid}-who`" class="text-meta muted">{{ t('tasks.assignee') }}</label>
              <div class="min-w-0">
                <select :id="`${uid}-who`" :value="task.assigneeId ?? ''" class="select select-sm field-quiet w-auto max-w-full max-sm:h-9" :class="{ muted: !task.assigneeId }" @change="onSelect('assigneeId', $event)">
                  <option value="">{{ t('tasks.unassigned') }}</option><option v-for="u in users" :key="u.id" :value="u.id">{{ who(u) }}</option>
                </select>
              </div>

              <span :id="`${uid}-due-l`" class="text-meta muted">{{ t('common.dueDate') }}</span>
              <div class="min-w-0">
                <input
                  v-if="editingDue" ref="dueInput" type="date" :value="task.dueDate ?? ''" class="input input-sm w-auto max-sm:h-9" :aria-labelledby="`${uid}-due-l`"
                  @change="onDueChange" @blur="commitDue(false)" @keydown.enter.prevent="commitDue(true)" @keydown.esc.prevent.stop="cancelDue"
                >
                <button
                  v-else :id="`${uid}-due-b`" ref="dueButton" type="button" class="btn btn-ghost btn-sm font-normal gap-1.5 px-3 max-sm:h-9"
                  :aria-labelledby="`${uid}-due-l ${uid}-due-b`" :title="t('taskSheet.changeDue')" @click="editDue"
                >
                  <DueDate v-if="task.dueDate" :date="task.dueDate" :closed="closed(task.status)" /><span v-else class="muted">{{ t('taskSheet.noDue') }}</span>
                  <AppIcon name="edit" :size="14" />
                </button>
              </div>
            </section>

            <details class="sheet-more" :open="moreOpen" @toggle="moreOpen = ($event.target as HTMLDetailsElement).open">
              <summary class="cursor-pointer inline-flex flex-wrap items-baseline gap-x-2 min-h-9 py-1.5 text-sm rounded-field">
                <span class="font-semibold">{{ t('taskSheet.more') }}</span><span class="text-meta muted">{{ moreSummary }}</span>
              </summary>
              <div class="grid gap-3 sm:grid-cols-2 pt-2">
                <label class="form-control min-w-0"><span class="label">{{ t('tasks.milestone') }}</span>
                  <select :value="task.milestoneId ?? ''" class="select select-sm w-full max-sm:h-9" @change="onSelect('milestoneId', $event)"><option value="">—</option><option v-for="m in milestones" :key="m.id" :value="m.id">{{ m.title }}</option></select>
                </label>
                <!-- Optional reviewer (visual-redesign 01): while «En revisió» the task is on their row in Tasques › Equip. -->
                <label class="form-control min-w-0"><span class="label">{{ t('tasks.reviewer') }}</span>
                  <select :value="task.reviewerId ?? ''" class="select select-sm w-full max-sm:h-9" @change="onSelect('reviewerId', $event)"><option value="">{{ t('tasks.noReviewer') }}</option><option v-for="u in users" :key="u.id" :value="u.id">{{ who(u) }}</option></select>
                </label>
                <label class="form-control min-w-0"><span class="label">{{ t('taskSheet.goal') }}</span>
                  <select :value="task.goalId ?? ''" class="select select-sm w-full max-sm:h-9" @change="onSelect('goalId', $event)"><option value="">—</option><option v-for="g in goalOptions" :key="g.id" :value="g.id">{{ g.title }}</option></select>
                </label>
                <div class="form-control min-w-0">
                  <label :for="`${uid}-est`" class="label">{{ t('taskSheet.estimateHours') }}</label>
                  <input
                    :id="`${uid}-est`" ref="estInput" v-model="estDraft" :readonly="estSaving" :aria-busy="estSaving" type="text" inputmode="decimal" autocomplete="off" :placeholder="t('taskSheet.estimatePlaceholder')"
                    class="input input-sm w-full num max-sm:h-9" :style="estInvalid ? { borderColor: 'var(--color-error)' } : undefined" :aria-invalid="estInvalid" :aria-describedby="estInvalid ? `${uid}-est-err` : undefined"
                    @input="onEstInput" @blur="commitEstimate" @keydown.enter.prevent="commitEstimate"
                    @keydown.up.prevent="stepEstimate(1)" @keydown.down.prevent="stepEstimate(-1)"
                  >
                  <p v-if="estInvalid" :id="`${uid}-est-err`" class="text-meta text-error mt-1 flex items-start gap-1"><AppIcon name="warn" :size="14" />{{ t('taskSheet.estimateInvalid') }}</p>
                </div>
              </div>
              <!-- v0.37.0: a task may wait for a payment of the project; it can start anyway, and lifting the wait is audited. -->
              <p v-if="task.paymentId" class="flex flex-wrap items-center gap-2 text-sm pt-2">
                <span class="badge badge-sm badge-warning">{{ t('taskSheet.paymentWait') }}</span>
                <span class="muted">{{ t('taskSheet.paymentWaitHelp') }}</span>
                <button type="button" class="btn btn-ghost btn-xs" @click="patch({ paymentId: null })">{{ t('taskSheet.liftWait') }}</button>
              </p>
            </details>
          </div>

          <section ref="descSection" class="flex flex-col gap-2" :aria-labelledby="`${uid}-desc`">
            <h3 :id="`${uid}-desc`" class="section-title">{{ t('common.description') }}</h3>
            <ClientOnly>
              <DescriptionAgent
                ref="agentPanel" :resource="{ type: 'task', id: task.id }" :label="task.title" :version="task.version"
                :open-requests="task.openRequests" :open-suggestions="task.openSuggestions" :editor="editorRef" :before-review="saveTyped" @changed="afterAgent" @sent="afterSent"
              />
              <button
                v-if="!showEditor" type="button" class="sheet-add-desc btn btn-ghost btn-sm min-h-9 h-auto w-full justify-start gap-2 px-3 font-normal muted rounded-field border-dashed! border-[var(--field-line)]!"
                @click="openDescription"
              >
                <AppIcon name="plus" :size="16" />{{ t('taskSheet.addDescription') }}
              </button>
              <div v-else @focusin="editorFocused = true" @focusout="onDescFocusOut">
                <LazyBlockEditor
                  ref="editorRef" :key="`${task.id}-${loads}`" :source="task.description" :format="task.descriptionFormat" :label="`${t('common.description')}: ${task.title}`"
                  ask-agent :agents="agentPanel?.agents ?? 0" @change="onDescription" @commit="onCommit"
                  @ask="q => agentPanel?.open(q)" @reviewed="onReviewed" @review-cancelled="agentPanel?.postponed()"
                />
              </div>
            </ClientOnly>
            <div v-if="conflict" class="rounded-field border-[1.5px] border-(--edge) bg-[var(--tone-rose)] px-3 py-2 flex flex-col gap-2 text-sm">
              <p role="alert" class="flex items-start gap-2"><AppIcon name="warn" :size="16" class="mt-0.5 shrink-0" /><span><span class="font-semibold">{{ t('taskSheet.conflictTitle') }}</span> {{ t('taskSheet.conflictText') }}</span></p>
              <details class="sheet-more" :open="showTheirs" @toggle="showTheirs = ($event.target as HTMLDetailsElement).open">
                <summary class="cursor-pointer inline-flex items-center min-h-9 font-semibold rounded-field">{{ t('taskSheet.conflictShowTheirs') }}</summary>
                <div role="region" :aria-label="t('taskSheet.conflictTheirs')" class="rounded-field border border-[var(--field-line)] bg-base-100 px-3 py-2 max-h-72 overflow-y-auto">
                  <!-- eslint-disable-next-line vue/no-v-html -- rendered and sanitised by the server (markdown-it, raw HTML off) -->
                  <div v-if="task.descriptionHtml" class="md-body" v-html="task.descriptionHtml" />
                  <p v-else class="muted">{{ t('taskSheet.conflictTheirsEmpty') }}</p>
                </div>
              </details>
              <div class="flex flex-wrap gap-2">
                <button type="button" class="btn btn-sm max-sm:h-9" :disabled="tooLong" @click="overwrite">{{ t('taskSheet.conflictKeepMine') }}</button>
                <button type="button" class="btn btn-sm btn-ghost max-sm:h-9" @click="discardDraft">{{ t('taskSheet.conflictDiscardMine') }}</button>
              </div>
            </div>
            <div v-if="problemText" role="alert" class="rounded-field border-[1.5px] border-(--edge) bg-[var(--tone-rose)] px-3 py-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
              <span class="flex items-start gap-2 flex-1 min-w-48"><AppIcon name="warn" :size="16" /><span>{{ problemText }}</span></span>
              <span class="flex gap-2">
                <button v-if="!tooLong" type="button" class="btn btn-sm" @click="retry">{{ t('common.retry') }}</button>
                <button type="button" class="btn btn-sm btn-ghost" @click="discardDraft">{{ t('taskSheet.discard') }}</button>
              </span>
            </div>
            <!-- The help goes below the conflict and the error: it disappears when the editor loses the focus, and nothing
                 above what is clicked may move (a click on «Mostra la seva versió» would land elsewhere). -->
            <p v-if="editorFocused && !problemText" class="text-meta muted">{{ t('taskSheet.descriptionHelp') }}</p>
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

          <section class="flex flex-col gap-2" aria-labelledby="task-sheet-time">
            <h3 id="task-sheet-time" class="section-title">{{ t('taskSheet.time') }}</h3>
            <p class="text-sm num flex flex-wrap items-center gap-x-1.5" :class="{ 'font-bold text-[var(--late)]': task.overEstimate }">
              <AppIcon v-if="task.overEstimate" name="warn" :size="14" />
              <span>{{ task.estimateMinutes != null ? t('taskSheet.loggedOf', { logged: formatMinutes(task.loggedMinutes), estimate: formatMinutes(task.estimateMinutes) }) : t('taskSheet.logged', { logged: formatMinutes(task.loggedMinutes) }) }}</span>
              <span v-if="task.overEstimate" class="whitespace-nowrap">· {{ t('taskSheet.overEstimate') }}</span>
            </p>
            <p v-if="task.estimateMinutes == null" class="text-meta muted">{{ t('taskSheet.noEstimate') }}</p>
            <div class="flex flex-wrap gap-2">
              <button type="button" class="btn btn-sm gap-2 max-sm:h-9" @click="worked?.open()"><AppIcon name="plus" :size="16" />{{ t('worked.open') }}</button>
              <button type="button" class="btn btn-sm btn-ghost gap-2 max-sm:h-9" @click="addEstimate">
                <AppIcon :name="task.estimateMinutes == null ? 'plus' : 'edit'" :size="14" />{{ task.estimateMinutes == null ? t('taskSheet.addEstimate') : t('taskSheet.editEstimate') }}
              </button>
            </div>
            <AddWorkedTime ref="worked" :task-id="task.id" :task-title="task.title" @saved="afterWorked" />
          </section>

          <section class="flex flex-col gap-2" aria-labelledby="task-sheet-blocks">
            <h3 id="task-sheet-blocks" class="section-title">{{ t('taskSheet.blocks') }}</h3>
            <p v-if="!task.upcomingBlocks.length" class="text-sm muted">{{ t('taskSheet.noBlocks') }}</p>
            <ul v-else class="rows text-sm">
              <li v-for="b in task.upcomingBlocks" :key="b.id" class="flex flex-wrap gap-x-2"><span class="num">{{ when(b.startsAt) }}–{{ when(b.endsAt).split(', ').pop() }}</span><span class="muted">{{ b.userName }}</span></li>
            </ul>
          </section>
        </template>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
/* Priority tinted like PriorityBadge: high and urgent stand out (the word is always there); low and normal stay neutral. */
.prio-high { --tone-fill: var(--tone-sand); }
.prio-urgent { --tone-fill: var(--tone-rose); }
/* The title reads as a title until you reach for it: no outline until hover or focus. */
.sheet-title { min-height: 0; height: auto; }
.sheet-title:focus { background-color: var(--color-base-100); }
.sheet-more > summary { list-style: none; }
.sheet-more > summary::-webkit-details-marker { display: none; }
.sheet-more > summary::before { content: '▸'; display: inline-block; width: 1em; color: var(--muted); }
.sheet-more[open] > summary::before { content: '▾'; }
</style>

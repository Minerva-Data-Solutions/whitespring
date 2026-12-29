<script setup lang="ts">
// Command palette (⌘K / Ctrl+K, /): search visible clients, projects and tasks, go anywhere, start or stop the
// timer and create a task — all with the keyboard. Results come from /api/v1/search (same visibility as the lists).
// keyboard-first OR-6 (decisions 03 and 05):
// - With a current task (`useCurrentTask`: the open sheet's, or a list's active row) its actions come first, each with
//   its letter; they run on it with `useTaskKeys` (picker, API, toast with «Desfés»). Until the sheet sets it, the
//   sheet's task (`?task=`) is read when the palette opens.
// - Tasks show their status, person and due date. With nothing typed: «Les meves obertes» and «Recents»
//   (GET /search/suggestions, computed by the server; a task in both shows once).
// - → (at the end of the text) or Tab on a task shows its actions without opening it; ←, Maj+Tab or Esc go back.
//   Enter on a task opens its sheet over this page (`?task=`), without navigating away.
// - An ARIA 1.2 combobox: the options in labelled groups, the active one by `aria-activedescendant`.
// fast-search (v0.36.6): tasks first, ordered by the server (in progress → pending/ready → blocked → the rest), with typo
// tolerance. While the next answer comes, the rows that still match the new text stay (no blinking); a newer text
// cancels the request on its way, and answers already received come back at once until the palette closes.
import type { TaskRef } from '~/composables/useTaskKeys'

interface SearchTask { id: string, title: string, projectId: string, projectName: string, status: string, assigneeName: string | null, dueDate: string | null, priority: string }
interface Results { clients: { id: string, name: string, status: 'active' | 'inactive', stage: string }[], projects: { id: string, name: string, clientName: string | null, status: string }[], tasks: SearchTask[] }
interface TaskRow { id: string, version: number, title: string, status: string, assigneeId: string | null, priority: string, dueDate: string | null, estimateMinutes: number | null }
interface Item { id: string, label: string, hint?: string, group: string, run: () => unknown, /** A shortcut binding: shown as a key and said by `aria-keyshortcuts`. */ keys?: string, task?: SearchTask }

const { t, locale } = useI18n()
const me = useMe()
const toasts = useToasts()
const timer = useTimer()
const tz = useTz()
const { open, mode, close } = usePalette()
const { plan } = usePlanTask()
const { current } = useCurrentTask()
const { taskId: sheetTaskId, sheetLink } = useTaskSheet()
const updates = useTaskUpdates()
const hint = useShortcutHint()
const dialog = ref<HTMLDialogElement>()
const input = ref<HTMLInputElement>()
const q = ref('')
const results = ref<Results>({ clients: [], projects: [], tasks: [] })
const active = ref(0)
const pickedProject = ref<{ id: string, name: string } | null>(null)

const readTask = (id: string) => $fetch<TaskRow>(`/api/v1/tasks/${id}` as string).then(toTaskRef)

// The task the actions on top act on: what the page set as current, else the open sheet's task read on opening.
const sheetTask = ref<TaskRef | null>(null)
const target = computed(() => current.value ?? sheetTask.value)
async function readSheetTask() {
  sheetTask.value = null
  const id = sheetTaskId.value
  if (current.value || !id) return
  try {
    const task = await readTask(id)
    if (sheetTaskId.value === id && open.value) sheetTask.value = task
  }
  catch { /* hidden or gone: no actions on top */ }
}

// Suggestions with nothing typed: mine first, then recent ones not already there.
const suggestions = ref<{ mine: SearchTask[], recent: SearchTask[] }>({ mine: [], recent: [] })
async function loadSuggestions() {
  try {
    const s = await $fetch<{ mine: SearchTask[], recent: SearchTask[] }>('/api/v1/search/suggestions' as string)
    const mine = new Set(s.mine.map(x => x.id))
    if (open.value) suggestions.value = { mine: s.mine, recent: s.recent.filter(x => !mine.has(x.id)) }
  }
  catch (e) { console.error('[palette] suggestions failed', errorCode(e)) }
}

// A task's actions shown in place of the results (→ or Tab on it); `index` is where it was, to go back to.
const sub = ref<{ task: SearchTask, index: number, ref: TaskRef | null, state: 'loading' | 'ready' | 'failed' } | null>(null)
async function showActions(task: SearchTask) {
  const entry = { task, index: active.value, ref: null, state: 'loading' as const }
  sub.value = entry
  active.value = 0
  try {
    const ref = await readTask(task.id)
    if (sub.value?.task.id === task.id) sub.value = { ...sub.value, ref, state: 'ready' }
  }
  catch (e) {
    console.error('[palette] task failed', errorCode(e))
    if (sub.value?.task.id === task.id) sub.value = { ...sub.value, state: 'failed' }
  }
}
function back() {
  const i = sub.value?.index ?? 0
  sub.value = null
  active.value = i
}

watch(open, async (v) => {
  if (v) {
    q.value = ''
    results.value = none()
    cache.clear()
    search.value = 'idle'
    pickedProject.value = null
    sub.value = null
    active.value = 0
    dialog.value?.showModal()
    if (mode.value === 'search') { void readSheetTask(); void loadSuggestions() }
    await nextTick()
    input.value?.focus()
  }
  else dialog.value?.close()
})

// What the list is showing: results for the current text, a search on its way, or a search that failed.
const search = ref<'idle' | 'searching' | 'failed'>('idle')
const none = (): Results => ({ clients: [], projects: [], tasks: [] })
// fast-search (v0.36.6): every word of the text, in any order, accents and case ignored — what the server's literal
// match does, so a row kept while the next answer comes still matches the text on screen.
const wordsOf = (v: string) => foldText(v).split(/\s+/u).filter(Boolean)
const hasWords = (label: string, words: string[]) => { const l = foldText(label); return words.every(w => l.includes(w)) }
/** Answers already received while the palette is open (backspacing or retyping shows them at once). */
const cache = new Map<string, Results>()
let seq = 0
let inflight: AbortController | null = null
async function runSearch(v: string) {
  active.value = 0
  const mine = ++seq
  inflight?.abort()
  inflight = null
  const text = v.trim().replace(/\s+/gu, ' ')
  if (text.length < 2 || pickedProject.value) { results.value = none(); search.value = 'idle'; return }
  const known = cache.get(foldText(text))
  if (known) { results.value = known; search.value = 'idle'; return }
  // Until the answer comes, keep only the rows that still match the new text: results never pass for the new ones, and
  // the list narrows as you type instead of blinking empty.
  const words = wordsOf(text)
  const r = results.value
  results.value = { clients: r.clients.filter(c => hasWords(c.name, words)), projects: r.projects.filter(p => hasWords(p.name, words)), tasks: r.tasks.filter(x => hasWords(x.title, words)) }
  search.value = 'searching'
  await new Promise(r => setTimeout(r, 60))
  if (mine !== seq) return
  const ctrl = new AbortController()
  inflight = ctrl
  try {
    const found = await $fetch<Results>('/api/v1/search', { query: { q: text }, signal: ctrl.signal })
    cache.set(foldText(text), found)
    if (mine === seq) { results.value = found; search.value = 'idle' }
  }
  catch (e) {
    if (ctrl.signal.aborted) return
    console.error('[palette] search failed', errorCode(e))
    // A failed search keeps nothing: the rows kept while waiting were never confirmed for this text.
    if (mine === seq) { results.value = none(); search.value = 'failed' }
  }
  finally { if (inflight === ctrl) inflight = null }
}
// Typing leaves a task's actions for the results of the new text.
watch(q, (v) => { sub.value = null; void runSearch(v) })

// A change made here: the page's lists and the sheet learn the new values (and versions).
function changed(tasks: TaskRef[]) {
  if (sheetTask.value) {
    const fresh = tasks.find(x => x.id === sheetTask.value!.id)
    if (fresh) sheetTask.value = fresh
  }
  updates.emit(tasks)
  void refreshNuxtData()
}
const openTask = async (id: string) => { close(); await navigateTo(sheetLink(id)) }
const keysOptions = { keys: false, open: (x: TaskRef) => void openTask(x.id), onUpdated: changed, reload: () => refreshNuxtData() }
const currentKeys = useTaskKeys({ ...keysOptions, current: () => (target.value ? [target.value] : []) })
const subKeys = useTaskKeys({ ...keysOptions, current: () => (sub.value?.ref ? [sub.value.ref] : []) })

/** An action runs once the palette is closed (its picker is a dialog of its own), on the task it was offered for. */
const act = (run: (on: readonly TaskRef[]) => unknown, on: TaskRef) => async () => { close(); await nextTick(); await run([on]) }
const taskActions = (keys: ReturnType<typeof useTaskKeys>, on: TaskRef | null, group: string, prefix: string, skipOpen = false): Item[] => (on
  ? keys.actions.value.filter(a => !(skipOpen && a.action === 'open')).map(a => ({
      id: `${prefix}-${a.action}`, label: a.label, keys: a.key, group,
      run: a.action === 'open' ? () => openTask(on.id) : act(list => keys.run(a.action, list), on),
    }))
  : [])
// The open sheet's own task: «Obre la tasca» would do nothing.
const currentActions = computed(() => taskActions(currentKeys, target.value, t('palette.taskActions', { task: target.value?.title ?? '' }), 'ta', target.value?.id === sheetTaskId.value))

const go = (path: string) => async () => { close(); await navigateTo(path) }
const pages = computed<Item[]>(() => [
  { id: 'p-today', label: t('nav.today'), keys: 'g a', group: t('palette.goTo'), run: go('/today') },
  { id: 'p-projects', label: t('nav.projects'), keys: 'g p', group: t('palette.goTo'), run: go('/projects') },
  { id: 'p-tasks', label: t('nav.tasks'), keys: 'g t', group: t('palette.goTo'), run: go('/tasks') },
  { id: 'p-planning', label: t('nav.planning'), keys: 'g l', group: t('palette.goTo'), run: go('/planning') },
  { id: 'p-goals', label: t('nav.goals'), keys: 'g o', group: t('palette.goTo'), run: go('/goals') },
  { id: 'p-time', label: t('nav.time'), keys: 'g h', group: t('palette.goTo'), run: go('/time') },
  { id: 'p-clients', label: t('nav.clients'), keys: 'g c', group: t('palette.goTo'), run: go('/clients') },
  { id: 'p-well-done', label: t('nav.wellDone'), keys: 'g b', group: t('palette.goTo'), run: go('/well-done') },
  ...(me.value?.canViewFinance ? [{ id: 'p-finance', label: t('nav.finance'), keys: 'g e', group: t('palette.goTo'), run: go('/finance') }] : []),
  // Comptabilitat's entries (accounting-treasury OR-1; «Personal i socis» since v0.41.0), each found by «comptabilitat» or by its own name.
  ...(me.value?.canManageAccounting
    ? [['home', '/accounting', t('nav.accountingHome')], ['sales', '/accounting/sales', t('nav.accountingSales')], ['expenses', '/accounting/expenses', t('nav.accountingExpenses')], ['people', '/accounting/people', t('nav.accountingPeople')], ['settings', '/accounting/settings', t('nav.accountingSettings')]].map(([k, path, name]) => ({
        id: `p-accounting-${k}`, label: `${t('nav.groupAccounting')} · ${name}`, group: t('palette.goTo'), run: go(path!),
      }))
    : []),
  { id: 'p-settings', label: t('nav.settings'), keys: 'g s', group: t('palette.goTo'), run: go('/settings') },
  { id: 'p-shortcuts', label: t('shortcuts.title'), group: t('palette.goTo'), run: go('/shortcuts') },
])
/** «Nova despesa» (accounting-expenses OR-10) and «Nou actiu» (accounting-assets OR-3): with the accounting flag; also found by typing their name. */
const accountingActions = computed<Item[]>(() => (me.value?.canManageAccounting ? [
  { id: 'a-expense', label: t('accounting.expenses.new'), group: t('palette.actions'), run: go('/accounting/expenses/new') },
  { id: 'a-asset', label: t('accounting.assets.new'), group: t('palette.actions'), run: go('/accounting/assets/new') },
] : []))
const actions = computed<Item[]>(() => [
  timer.state.value?.current
    ? { id: 'a-stop', label: t('palette.stopTimer', { task: timer.state.value.current.taskTitle ?? '' }), keys: 't', group: t('palette.actions'), run: async () => { close(); await timer.stop() } }
    : { id: 'a-start', label: t('palette.startTimer'), keys: 't', group: t('palette.actions'), run: () => { mode.value = 'startTimer'; q.value = ''; input.value?.focus() } },
  { id: 'a-plan', label: t('palette.planTask'), keys: 'l', group: t('palette.actions'), run: () => { mode.value = 'planTask'; q.value = ''; input.value?.focus() } },
  { id: 'a-new', label: t('palette.newTask'), keys: 'c', group: t('palette.actions'), run: () => { mode.value = 'newTask'; q.value = ''; input.value?.focus() } },
  ...accountingActions.value,
])

const creating = ref(false)
async function createTask() {
  const title = q.value.trim()
  // The project chosen now: closing or reopening the palette while this is on its way must not change where it goes.
  const project = pickedProject.value
  if (!title || !project || creating.value) return
  creating.value = true
  try {
    const created = await $fetch<{ id: string }>(`/api/v1/projects/${project.id}/tasks` as string, { method: 'POST', body: { title } })
    toasts.success(t('palette.taskCreated', { project: project.name }))
    close()
    // keyboard-first OR-5 (decision 05): the new task opens in its sheet over this page, focus outside the fields, ready
    // for the letters; the lists under it pick it up.
    await navigateTo(sheetLink(created.id))
    void refreshNuxtData()
  }
  catch (e) { toasts.error(e) }
  finally { creating.value = false }
}

/** A project's client, and its status when it is not active (fast-search: active ones come first). */
const projectHint = (p: Results['projects'][number]) => [p.clientName, p.status === 'active' ? null : t(`projects.status.${p.status}`)].filter(Boolean).join(' · ') || undefined
const taskItem = (x: SearchTask, prefix: string, group: string): Item => ({ id: `${prefix}-${x.id}`, label: x.title, group, task: x, run: () => openTask(x.id) })
const matches = (it: Item) => hasWords(it.label, wordsOf(q.value))

const items = computed<Item[]>(() => {
  const r = results.value
  if (sub.value) return sub.value.state === 'ready' ? taskActions(subKeys, sub.value.ref, t('palette.taskActions', { task: sub.value.task.title }), 'sa') : []
  if (mode.value === 'newTask' && pickedProject.value) return []
  if (mode.value === 'newTask') return r.projects.map(p => ({ id: `np-${p.id}`, label: p.name, hint: p.clientName ?? undefined, group: t('palette.pickProject'), run: () => { pickedProject.value = { id: p.id, name: p.name }; q.value = ''; input.value?.focus() } }))
  if (mode.value === 'planTask') return r.tasks.map(x => ({ id: `pl-${x.id}`, label: x.title, hint: x.projectName, group: t('palette.pickTask'), run: () => { close(); plan({ taskId: x.id, title: x.title }) } }))
  if (mode.value === 'startTimer') return r.tasks.map(x => ({ id: `st-${x.id}`, label: x.title, hint: x.projectName, group: t('palette.pickTask'), run: async () => { close(); await timer.start(x.id) } }))
  if (q.value.trim().length < 2) {
    return [
      ...currentActions.value,
      ...suggestions.value.mine.map(x => taskItem(x, 'm', t('palette.mine'))),
      ...suggestions.value.recent.map(x => taskItem(x, 'r', t('palette.recent'))),
      ...actions.value, ...pages.value,
    ]
  }
  return [
    ...currentActions.value.filter(matches),
    ...r.tasks.map(x => taskItem(x, 't', t('nav.tasks'))),
    ...r.projects.map(p => ({ id: `p-${p.id}`, label: p.name, hint: projectHint(p), group: t('nav.projects'), run: go(`/projects/${p.id}`) })),
    ...r.clients.map(c => ({ id: `c-${c.id}`, label: c.name, hint: c.status === 'inactive' ? t('clients.inactive') : t(`pipeline.stage.${c.stage}`), group: t('nav.clients'), run: go(`/clients/${c.id}`) })),
    ...[...accountingActions.value, ...pages.value].filter(matches),
  ]
})
/** The items in their groups (consecutive items with the same group), each with its index in `items`. */
const groups = computed(() => {
  const out: { id: string, label: string, items: { it: Item, i: number }[] }[] = []
  items.value.forEach((it, i) => {
    const last = out.at(-1)
    if (last && last.label === it.group) last.items.push({ it, i })
    else out.push({ id: `palette-group-${out.length}`, label: it.group, items: [{ it, i }] })
  })
  return out
})

const atEnd = (e: KeyboardEvent) => { const el = e.target as HTMLInputElement; return el.selectionStart === el.value.length && el.selectionEnd === el.value.length }
function onKey(e: KeyboardEvent) {
  const it = items.value[active.value]
  if (sub.value) {
    if (e.key === 'ArrowLeft' || e.key === 'Escape' || (e.key === 'Tab' && e.shiftKey)) { e.preventDefault(); back(); return }
    if (e.key === 'Tab') { e.preventDefault(); return }
  }
  else if (it?.task && ((e.key === 'ArrowRight' && !e.shiftKey && atEnd(e)) || (e.key === 'Tab' && !e.shiftKey))) {
    e.preventDefault()
    void showActions(it.task)
    return
  }
  if (e.key === 'ArrowDown') { e.preventDefault(); active.value = Math.min(active.value + 1, items.value.length - 1) }
  else if (e.key === 'ArrowUp') { e.preventDefault(); active.value = Math.max(active.value - 1, 0) }
  else if (e.key === 'Enter') {
    e.preventDefault()
    if (mode.value === 'newTask' && pickedProject.value) return createTask()
    void it?.run()
  }
}
const placeholder = computed(() => mode.value === 'startTimer' || mode.value === 'planTask' ? t('palette.pickTask') : mode.value === 'newTask' ? (pickedProject.value ? t('palette.taskTitle', { project: pickedProject.value.name }) : t('palette.pickProject')) : t('palette.placeholder'))
watch(active, () => nextTick(() => document.getElementById(`palette-${items.value[active.value]?.id}`)?.scrollIntoView({ block: 'nearest' })))

const today = computed(() => todayInTz(tz.value))
const overdue = (x: SearchTask) => !!x.dueDate && x.dueDate < today.value && x.status !== 'done' && x.status !== 'cancelled'
const dueText = (x: SearchTask) => t(overdue(x) ? 'palette.overdue' : 'palette.due', { day: formatDay(x.dueDate!, locale.value, today.value, false) })
const empty = computed(() => {
  if (sub.value?.state === 'loading') return t('palette.loadingActions')
  if (sub.value) return t('palette.noActions')
  return q.value.trim().length < 2 ? t('palette.typeMore') : t('palette.noResults')
})
</script>

<template>
  <dialog ref="dialog" class="modal items-start pt-[12vh]" :aria-label="t('palette.title')" data-shortcut-scope="palette" @close="close">
    <div class="modal-box p-0 max-w-xl">
      <input
        ref="input" v-model="q" type="text" role="combobox" aria-expanded="true" aria-controls="palette-list" aria-autocomplete="list"
        :aria-activedescendant="items[active] ? `palette-${items[active]!.id}` : undefined"
        class="input input-ghost w-full border-0 border-b border-(--edge) rounded-none focus:outline-none text-base"
        :placeholder="placeholder" :aria-label="placeholder" @keydown="onKey"
      >
      <div id="palette-list" role="listbox" :aria-label="t('palette.title')" :aria-busy="search === 'searching'" class="max-h-[50vh] overflow-y-auto p-2">
        <div v-for="g in groups" :key="g.id" role="group" :aria-labelledby="g.id">
          <div :id="g.id" class="px-2 pt-2 pb-1 text-meta muted truncate">{{ g.label }}</div>
          <div
            v-for="{ it, i } in g.items" :id="`palette-${it.id}`" :key="it.id" role="option" :aria-selected="i === active"
            :aria-keyshortcuts="it.keys ? hint.aria(it.keys) : undefined"
            class="px-2 py-2 rounded-box flex items-center gap-2 cursor-pointer" :class="{ 'bg-base-200': i === active }" @mouseenter="active = i" @click="it.run()"
          >
            <template v-if="it.task">
              <span class="flex-1 min-w-0">
                <span class="block truncate">{{ it.label }}</span>
                <span class="block text-meta muted truncate">{{ it.task.projectName }}<template v-if="it.task.assigneeName"> · {{ it.task.assigneeName }}</template><template v-if="it.task.dueDate"> · <span :class="{ 'text-error font-semibold': overdue(it.task) }">{{ dueText(it.task) }}</span></template></span>
              </span>
              <TaskStatusBadge :status="it.task.status" class="shrink-0" />
              <AppIcon v-if="i === active" name="right" :size="14" class="shrink-0 muted hidden sm:inline" />
            </template>
            <template v-else>
              <span class="flex-1 truncate">{{ it.label }}</span>
              <span v-if="it.hint" class="text-meta muted truncate max-w-[40%]">{{ it.hint }}</span>
              <kbd v-if="it.keys && hint.on(it.keys)" class="kbd kbd-xs shrink-0">{{ hint.label(it.keys) }}</kbd>
            </template>
          </div>
        </div>
        <div v-if="sub?.state === 'failed'" role="presentation" class="px-2 py-2"><LoadError compact @retry="showActions(sub.task)" /></div>
        <div v-else-if="search === 'failed' && !sub" role="presentation" class="px-2 py-2"><LoadError compact :text="t('palette.searchFailed')" @retry="runSearch(q)" /></div>
        <div v-else-if="search === 'searching' && !items.length" role="presentation" class="px-2 py-3 text-sm muted" aria-live="polite">{{ t('palette.searching') }}</div>
        <div v-else-if="!items.length && !(mode === 'newTask' && pickedProject)" role="presentation" class="px-2 py-3 text-sm muted">{{ empty }}</div>
        <div v-if="mode === 'newTask' && pickedProject" role="presentation" class="px-2 py-3 text-sm muted">{{ t('palette.enterToCreate') }}</div>
      </div>
      <p class="px-3 py-2 text-meta muted border-t border-(--edge)">{{ sub ? t('palette.footerActions') : t('palette.footer') }}</p>
    </div>
    <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
  </dialog>
</template>

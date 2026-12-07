<script setup lang="ts">
// Command palette (⌘K / Ctrl+K, /): search visible clients, projects and tasks, go anywhere, start or stop the
// timer and create a task — all with the keyboard. Results come from /api/v1/search (same visibility as the lists).
interface Results { clients: { id: string, name: string }[], projects: { id: string, name: string, clientName: string | null }[], tasks: { id: string, title: string, projectId: string, projectName: string, status: string }[] }
interface Item { id: string, label: string, hint?: string, group: string, run: () => unknown }

const { t } = useI18n()
const me = useMe()
const toasts = useToasts()
const timer = useTimer()
const { open, mode, close } = usePalette()
const { plan } = usePlanTask()
const dialog = ref<HTMLDialogElement>()
const input = ref<HTMLInputElement>()
const q = ref('')
const results = ref<Results>({ clients: [], projects: [], tasks: [] })
const active = ref(0)
const pickedProject = ref<{ id: string, name: string } | null>(null)

watch(open, async (v) => {
  if (v) {
    q.value = ''
    results.value = none()
    search.value = 'idle'
    pickedProject.value = null
    active.value = 0
    dialog.value?.showModal()
    await nextTick()
    input.value?.focus()
  }
  else dialog.value?.close()
})

// What the list is showing: results for the current text, a search on its way, or a search that failed.
const search = ref<'idle' | 'searching' | 'failed'>('idle')
const none = (): Results => ({ clients: [], projects: [], tasks: [] })
let seq = 0
async function runSearch(v: string) {
  active.value = 0
  const mine = ++seq
  // Results belong to the text they were found for: as soon as it changes they go, so they never pass for the new ones.
  results.value = none()
  if (v.trim().length < 2 || pickedProject.value) { search.value = 'idle'; return }
  search.value = 'searching'
  await new Promise(r => setTimeout(r, 150))
  if (mine !== seq) return
  try {
    const r = await $fetch<Results>('/api/v1/search', { query: { q: v.trim() } })
    if (mine === seq) { results.value = r; search.value = 'idle' }
  }
  catch (e) {
    console.error('[palette] search failed', errorCode(e))
    if (mine === seq) search.value = 'failed'
  }
}
watch(q, runSearch)

const go = (path: string) => async () => { close(); await navigateTo(path) }
const pages = computed<Item[]>(() => [
  { id: 'p-today', label: t('nav.today'), hint: 'g a', group: t('palette.goTo'), run: go('/today') },
  { id: 'p-projects', label: t('nav.projects'), hint: 'g p', group: t('palette.goTo'), run: go('/projects') },
  { id: 'p-tasks', label: t('nav.tasks'), hint: 'g t', group: t('palette.goTo'), run: go('/tasks') },
  { id: 'p-planning', label: t('nav.planning'), hint: 'g l', group: t('palette.goTo'), run: go('/planning') },
  { id: 'p-goals', label: t('nav.goals'), hint: 'g o', group: t('palette.goTo'), run: go('/goals') },
  { id: 'p-time', label: t('nav.time'), hint: 'g h', group: t('palette.goTo'), run: go('/time') },
  { id: 'p-clients', label: t('nav.clients'), hint: 'g c', group: t('palette.goTo'), run: go('/clients') },
  ...(me.value?.canViewFinance ? [{ id: 'p-finance', label: t('nav.finance'), hint: 'g e', group: t('palette.goTo'), run: go('/finance') }] : []),
  // Comptabilitat's four entries (accounting-treasury OR-1), each found by «comptabilitat» or by its own name.
  ...(me.value?.canManageAccounting
    ? [['home', '/accounting', t('nav.accountingHome')], ['sales', '/accounting/sales', t('nav.accountingSales')], ['expenses', '/accounting/expenses', t('nav.accountingExpenses')], ['settings', '/accounting/settings', t('nav.accountingSettings')]].map(([k, path, name]) => ({
        id: `p-accounting-${k}`, label: `${t('nav.groupAccounting')} · ${name}`, group: t('palette.goTo'), run: go(path!),
      }))
    : []),
  { id: 'p-settings', label: t('nav.settings'), hint: 'g s', group: t('palette.goTo'), run: go('/settings') },
])
/** «Nova despesa» (accounting-expenses OR-10) and «Nou actiu» (accounting-assets OR-3): with the accounting flag; also found by typing their name. */
const accountingActions = computed<Item[]>(() => (me.value?.canManageAccounting ? [
  { id: 'a-expense', label: t('accounting.expenses.new'), group: t('palette.actions'), run: go('/accounting/expenses/new') },
  { id: 'a-asset', label: t('accounting.assets.new'), group: t('palette.actions'), run: go('/accounting/assets/new') },
] : []))
const actions = computed<Item[]>(() => [
  timer.state.value?.current
    ? { id: 'a-stop', label: t('palette.stopTimer', { task: timer.state.value.current.taskTitle ?? '' }), hint: 't', group: t('palette.actions'), run: async () => { close(); await timer.stop() } }
    : { id: 'a-start', label: t('palette.startTimer'), hint: 't', group: t('palette.actions'), run: () => { mode.value = 'startTimer'; q.value = ''; input.value?.focus() } },
  { id: 'a-plan', label: t('palette.planTask'), hint: 'l', group: t('palette.actions'), run: () => { mode.value = 'planTask'; q.value = ''; input.value?.focus() } },
  { id: 'a-new', label: t('palette.newTask'), hint: 'c', group: t('palette.actions'), run: () => { mode.value = 'newTask'; q.value = ''; input.value?.focus() } },
  ...accountingActions.value,
])

const creating = ref(false)
const { sheetLink } = useTaskSheet()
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

const items = computed<Item[]>(() => {
  const r = results.value
  if (mode.value === 'newTask' && pickedProject.value) return []
  if (mode.value === 'newTask') return r.projects.map(p => ({ id: `np-${p.id}`, label: p.name, hint: p.clientName ?? undefined, group: t('palette.pickProject'), run: () => { pickedProject.value = { id: p.id, name: p.name }; q.value = ''; input.value?.focus() } }))
  if (mode.value === 'planTask') return r.tasks.map(x => ({ id: `pl-${x.id}`, label: x.title, hint: x.projectName, group: t('palette.pickTask'), run: () => { close(); plan({ taskId: x.id, title: x.title }) } }))
  if (mode.value === 'startTimer') return r.tasks.map(x => ({ id: `st-${x.id}`, label: x.title, hint: x.projectName, group: t('palette.pickTask'), run: async () => { close(); await timer.start(x.id) } }))
  if (q.value.trim().length < 2) return [...actions.value, ...pages.value]
  return [
    ...r.tasks.map(x => ({ id: `t-${x.id}`, label: x.title, hint: x.projectName, group: t('nav.tasks'), run: go(`/projects/${x.projectId}?task=${x.id}`) })),
    ...r.projects.map(p => ({ id: `p-${p.id}`, label: p.name, hint: p.clientName ?? undefined, group: t('nav.projects'), run: go(`/projects/${p.id}`) })),
    ...r.clients.map(c => ({ id: `c-${c.id}`, label: c.name, group: t('nav.clients'), run: go(`/clients/${c.id}`) })),
    ...[...accountingActions.value, ...pages.value].filter(p => p.label.toLowerCase().includes(q.value.trim().toLowerCase())),
  ]
})

function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') { e.preventDefault(); active.value = Math.min(active.value + 1, items.value.length - 1) }
  else if (e.key === 'ArrowUp') { e.preventDefault(); active.value = Math.max(active.value - 1, 0) }
  else if (e.key === 'Enter') {
    e.preventDefault()
    if (mode.value === 'newTask' && pickedProject.value) return createTask()
    void items.value[active.value]?.run()
  }
}
const placeholder = computed(() => mode.value === 'startTimer' || mode.value === 'planTask' ? t('palette.pickTask') : mode.value === 'newTask' ? (pickedProject.value ? t('palette.taskTitle', { project: pickedProject.value.name }) : t('palette.pickProject')) : t('palette.placeholder'))
watch(active, () => nextTick(() => document.getElementById(`palette-${items.value[active.value]?.id}`)?.scrollIntoView({ block: 'nearest' })))
</script>

<template>
  <dialog ref="dialog" class="modal items-start pt-[12vh]" :aria-label="t('palette.title')" @close="close">
    <div class="modal-box p-0 max-w-xl">
      <input
        ref="input" v-model="q" type="text" role="combobox" aria-expanded="true" aria-controls="palette-list" aria-autocomplete="list"
        :aria-activedescendant="items[active] ? `palette-${items[active]!.id}` : undefined"
        class="input input-ghost w-full border-0 border-b border-base-300 rounded-none focus:outline-none text-base"
        :placeholder="placeholder" :aria-label="placeholder" @keydown="onKey"
      >
      <ul id="palette-list" role="listbox" class="max-h-[50vh] overflow-y-auto p-2">
        <template v-for="(it, i) in items" :key="it.id">
          <li v-if="i === 0 || items[i - 1]!.group !== it.group" role="presentation" class="px-2 pt-2 pb-1 text-meta muted">{{ it.group }}</li>
          <li :id="`palette-${it.id}`" role="option" :aria-selected="i === active" class="px-2 py-2 rounded-box flex items-center gap-2 cursor-pointer" :class="{ 'bg-base-200': i === active }" @mouseenter="active = i" @click="it.run()">
            <span class="flex-1 truncate">{{ it.label }}</span>
            <span v-if="it.hint" class="text-meta muted truncate max-w-[40%]">{{ it.hint }}</span>
          </li>
        </template>
        <li v-if="search === 'failed'" role="presentation" class="px-2 py-2"><LoadError compact :text="t('palette.searchFailed')" @retry="runSearch(q)" /></li>
        <li v-else-if="search === 'searching' && !items.length" role="presentation" class="px-2 py-3 text-sm muted" aria-live="polite">{{ t('palette.searching') }}</li>
        <li v-else-if="!items.length && !(mode === 'newTask' && pickedProject)" class="px-2 py-3 text-sm muted">{{ q.trim().length < 2 ? t('palette.typeMore') : t('palette.noResults') }}</li>
        <li v-if="mode === 'newTask' && pickedProject" class="px-2 py-3 text-sm muted">{{ t('palette.enterToCreate') }}</li>
      </ul>
      <p class="px-3 py-2 text-meta muted border-t border-base-300">{{ t('palette.footer') }}</p>
    </div>
    <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
  </dialog>
</template>

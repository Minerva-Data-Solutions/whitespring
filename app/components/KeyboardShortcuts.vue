<script setup lang="ts">
import { SHORTCUT_GROUPS, isSingleKey, type Shortcut } from '~/utils/shortcuts'
import { TASK_ACTION_KEYS, type TaskAction } from '~/composables/useTaskKeys'

// Global keyboard shortcuts (us-diari 04, keyboard-first OR-3) and their help (?). They are entries of the shortcut
// registry (`useShortcuts`), which also installs the one listener: never while typing in a field, never with another
// dialog open (except ⌘K and ⌘J), letters whatever Caps Lock says, `/` with or without Shift, and no single-key
// shortcut when the person turned them off. Pages and lists add their own entries (a current task's letters).
// The help (keyboard-first OR-9, decision 07) is generated from the registry, in its groups (Anar a, Tasca, Llistes,
// Selecció, Paleta…) and with a field that filters by what a shortcut does or by its key. The keys of lists, the
// selection and the palette are listed here too (help-only entries, no `run`), so the help says them on every page.
const { t } = useI18n()
const me = useMe()
const timer = useTimer()
const { show, help } = usePalette()
const weekNav = useWeekNav()
const assistant = useAssistant()
const dialog = ref<HTMLDialogElement>()
const field = ref<HTMLInputElement>()
const { register, listed } = useShortcuts()
const { label: keyLabel } = useShortcutLabel()
useShortcutDispatcher()

const GO: [string, string, string][] = [
  ['a', '/today', 'nav.today'], ['o', '/goals', 'nav.goals'], ['p', '/projects', 'nav.projects'], ['t', '/tasks', 'nav.tasks'],
  ['l', '/planning', 'nav.planning'], ['h', '/time', 'nav.time'], ['c', '/clients', 'nav.clients'], ['e', '/finance', 'nav.finance'], ['s', '/settings', 'nav.settings'],
]
const week = (e: KeyboardEvent) => weekNav.value?.(e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0)
/** A help-only row: keys some component handles itself. */
const listedOnly = (name: string, keys: string[], scope: Shortcut['scope'], group: Shortcut['group'], key: string): Shortcut => ({ name, keys, scope, group, get label() { return t(key) } })

// The labels are translated when they are read by the help, so a change of language follows.
register([
  { name: 'palette', keys: ['mod+k', '/'], scope: 'global', group: 'general', get label() { return t('shortcuts.palette') }, inFields: true, anywhere: true, run: () => show('search') },
  { name: 'assistant', keys: ['mod+j'], scope: 'global', group: 'general', get label() { return t('shortcuts.assistant') }, inFields: true, anywhere: true, run: () => assistant.toggleQuick() },
  { name: 'newTask', keys: ['c'], scope: 'global', group: 'general', get label() { return t('shortcuts.newTask') }, run: () => show('newTask') },
  { name: 'timer', keys: ['t'], scope: 'global', group: 'general', get label() { return t('shortcuts.timer') }, run: () => (timer.state.value?.current ? timer.stop() : show('startTimer')) },
  { name: 'plan', keys: ['l'], scope: 'global', group: 'general', get label() { return t('shortcuts.plan') }, run: () => show('planTask') },
  { name: 'weeks', keys: ['arrowleft', 'arrowright', 'w'], scope: 'global', group: 'planning', get label() { return t('shortcuts.weeks') }, when: () => !!weekNav.value, run: week },
  // Listed only: the planning grid and the block editor handle these keys themselves.
  { name: 'moveBlock', keys: ['arrowup arrowdown arrowleft arrowright', 'shift+arrowup shift+arrowdown'], scope: 'global', group: 'planning', get label() { return t('shortcuts.moveBlock') } },
  { name: 'blockActions', keys: ['d', 'delete'], scope: 'global', group: 'planning', get label() { return t('shortcuts.blockActions') } },
  { name: 'editor', keys: ['/', 'alt+shift+arrowup alt+shift+arrowdown'], scope: 'global', group: 'editor', get label() { return t('shortcuts.editor') } },
  ...GO.map(([k, path, label]): Shortcut => ({
    name: `go.${k}`, keys: [`g ${k}`], scope: 'global', group: 'goTo', get label() { return t(label) },
    ...(path === '/finance' ? { available: () => !!me.value?.canViewFinance } : {}),
    run: () => navigateTo(path),
  })),
  { name: 'help', keys: ['?'], scope: 'global', group: 'general', get label() { return t('shortcuts.help') }, run: () => { help.value = true } },
  { name: 'close', keys: ['escape'], scope: 'global', group: 'general', get label() { return t('shortcuts.close') } },
  // The current task's letters (useTaskKeys registers them where there is one; the same names, so one row each).
  ...(Object.entries(TASK_ACTION_KEYS) as [TaskAction, string][]).map(([action, key]): Shortcut => ({
    name: `task.${action}`, keys: [key], scope: 'list', group: 'task', get label() { return t(`taskKeys.actions.${action}`, 1) },
  })),
  listedOnly('task.undo', ['mod+z'], 'list', 'task', 'taskKeys.actions.undo'),
  listedOnly('sheet.nextPrevious', ['j k', 'arrowdown arrowup'], 'sheet', 'task', 'shortcuts.sheetNext'),
  listedOnly('list.move', ['arrowdown arrowup', 'j k'], 'list', 'lists', 'shortcuts.listMove'),
  listedOnly('list.ends', ['home end'], 'list', 'lists', 'shortcuts.listEnds'),
  listedOnly('list.open', ['enter'], 'list', 'lists', 'shortcuts.listOpen'),
  listedOnly('board.move', ['arrowup arrowdown arrowleft arrowright'], 'list', 'lists', 'shortcuts.boardMove'),
  listedOnly('selection.toggle', ['x'], 'list', 'selection', 'shortcuts.selectToggle'),
  listedOnly('selection.extend', ['shift+arrowdown shift+arrowup'], 'list', 'selection', 'shortcuts.selectExtend'),
  listedOnly('selection.all', ['mod+a'], 'list', 'selection', 'shortcuts.selectAll'),
  listedOnly('selection.clear', ['escape'], 'list', 'selection', 'shortcuts.selectClear'),
  listedOnly('palette.taskActions', ['arrowright', 'tab'], 'palette', 'palette', 'shortcuts.paletteActions'),
  listedOnly('palette.back', ['arrowleft', 'shift+tab'], 'palette', 'palette', 'shortcuts.paletteBack'),
  listedOnly('palette.open', ['enter'], 'palette', 'palette', 'shortcuts.paletteOpen'),
])

// ---- the help
const query = ref('')
const singleKeyOff = computed(() => me.value?.singleKeyShortcuts === false)
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase().trim()
/** One row per shortcut: a help-only row gives way to a live entry of its group that shares a key with it. */
const rows = computed(() => {
  const all = listed.value
  const chords = (s: Shortcut) => s.keys.flatMap(k => k.split(/\s+/))
  return all.filter(s => s.run || !all.some(o => o !== s && o.run && o.group === s.group && chords(o).some(c => chords(s).includes(c))))
})
const keysOf = (s: Shortcut) => s.keys.map(k => ({ binding: k, text: keyLabel(k), off: singleKeyOff.value && isSingleKey(k) }))
const shown = computed(() => {
  const f = fold(query.value)
  // Typing a key finds it too: one character is a key («s», «?»); longer, a key as written («⌘k», «ctrl+k», «g a»).
  const forms = (k: string) => [k, keyLabel(k), k.replace(/mod/g, 'ctrl'), k.replace(/mod/g, 'cmd')].map(fold)
  const hit = (s: Shortcut) => !f || ([...f].length === 1
    ? s.keys.some(k => k.split(/\s+/).includes(f))
    : fold(s.label).includes(f) || s.keys.some(k => forms(k).some(x => x.includes(f))))
  return SHORTCUT_GROUPS
    .map(g => ({ group: g, rows: rows.value.filter(s => s.group === g && hit(s)) }))
    .filter(g => g.rows.length)
})
const count = computed(() => shown.value.reduce((n, g) => n + g.rows.length, 0))
watch(help, (v) => {
  if (v) { query.value = ''; dialog.value?.showModal(); void nextTick(() => field.value?.focus()) }
  else dialog.value?.close()
})
</script>

<template>
  <dialog ref="dialog" class="modal" aria-labelledby="shortcuts-help-title" @close="help = false">
    <div class="modal-box max-w-xl">
      <h2 id="shortcuts-help-title" class="section-title mb-3">{{ t('shortcuts.title') }}</h2>
      <label class="form-control">
        <span class="label">{{ t('shortcuts.search') }}</span>
        <input ref="field" v-model="query" type="search" class="input input-sm w-full" :placeholder="t('shortcuts.searchPlaceholder', { palette: keyLabel('mod+k') })" aria-describedby="shortcuts-help-count">
      </label>
      <p id="shortcuts-help-count" role="status" class="text-meta muted mt-1">{{ t('shortcuts.count', { n: count }, count) }}</p>
      <p v-if="singleKeyOff" class="text-sm mt-2">
        {{ t('shortcuts.singleKeyOff') }}
        <NuxtLink :to="{ path: '/settings', query: { tab: 'keyboard' } }" class="link" @click="help = false">{{ t('shortcuts.changeIt') }}</NuxtLink>
      </p>
      <div v-for="g in shown" :key="g.group" class="mt-4">
        <h3 :id="`shortcuts-group-${g.group}`" class="text-meta font-bold uppercase tracking-wide muted mb-1">{{ t(`shortcuts.groups.${g.group}`) }}</h3>
        <table class="table table-sm">
          <tbody>
            <tr v-for="s in g.rows" :key="s.name">
              <td class="w-44 align-top">
                <span class="flex flex-wrap items-center gap-1">
                  <template v-for="(k, i) in keysOf(s)" :key="k.binding">
                    <span v-if="i" class="muted" aria-hidden="true">·</span>
                    <kbd class="kbd kbd-sm" :class="{ 'line-through opacity-60': k.off }">{{ k.text }}</kbd>
                    <span v-if="k.off" class="sr-only">{{ t('shortcuts.off') }}</span>
                  </template>
                </span>
              </td>
              <td>{{ s.label }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="!count" class="text-sm muted mt-4">{{ t('shortcuts.none') }}</p>
      <div class="modal-action"><form method="dialog"><button class="btn btn-sm">{{ t('common.close') }}</button></form></div>
    </div>
    <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
  </dialog>
</template>

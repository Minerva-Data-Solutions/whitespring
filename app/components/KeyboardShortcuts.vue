<script setup lang="ts">
import type { Shortcut } from '~/utils/shortcuts'

// Global keyboard shortcuts (us-diari 04, keyboard-first OR-3) and their help (?). They are entries of the shortcut
// registry (`useShortcuts`), which also installs the one listener: never while typing in a field, never with another
// dialog open (except ⌘K and ⌘J), letters whatever Caps Lock says, `/` with or without Shift, and no single-key
// shortcut when the person turned them off. Pages and lists add their own entries (a current task's letters).
const { t } = useI18n()
const me = useMe()
const timer = useTimer()
const { show, help } = usePalette()
const weekNav = useWeekNav()
const assistant = useAssistant()
const dialog = ref<HTMLDialogElement>()
const { register, listed } = useShortcuts()
const { labels } = useShortcutLabel()
useShortcutDispatcher()

const GO: [string, string, string][] = [
  ['a', '/today', 'nav.today'], ['o', '/goals', 'nav.goals'], ['p', '/projects', 'nav.projects'], ['t', '/tasks', 'nav.tasks'],
  ['l', '/planning', 'nav.planning'], ['h', '/time', 'nav.time'], ['c', '/clients', 'nav.clients'], ['e', '/finance', 'nav.finance'], ['s', '/settings', 'nav.settings'],
]
const week = (e: KeyboardEvent) => weekNav.value?.(e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0)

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
])
watch(help, v => (v ? dialog.value?.showModal() : dialog.value?.close()))
</script>

<template>
  <dialog ref="dialog" class="modal" :aria-label="t('shortcuts.title')" @close="help = false">
    <div class="modal-box max-w-md">
      <h2 class="section-title mb-3">{{ t('shortcuts.title') }}</h2>
      <table class="table">
        <tbody><tr v-for="s in listed" :key="s.name"><td class="w-40"><kbd class="kbd kbd-sm">{{ labels(s.keys) }}</kbd></td><td>{{ s.label }}</td></tr></tbody>
      </table>
      <div class="modal-action"><form method="dialog"><button class="btn btn-sm">{{ t('common.close') }}</button></form></div>
    </div>
    <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
  </dialog>
</template>

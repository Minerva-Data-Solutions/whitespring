<script setup lang="ts">
// Global keyboard shortcuts (us-diari 04) and their help (?). Never active while typing in a field.
const { t } = useI18n()
const me = useMe()
const timer = useTimer()
const { show, help } = usePalette()
const weekNav = useWeekNav()
const assistant = useAssistant()
const dialog = ref<HTMLDialogElement>()
const GO: Record<string, string> = { a: '/today', o: '/goals', p: '/projects', t: '/tasks', l: '/planning', h: '/time', c: '/clients', e: '/finance', s: '/settings' }
let pendingG = 0

function onKey(e: KeyboardEvent) {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); show('search'); return }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') { e.preventDefault(); assistant.toggleQuick(); return }
  // The DOM is the source of truth: a dialog closing with Esc updates the state a tick later.
  if (document.querySelector('dialog[open]') || isTyping(e) || e.metaKey || e.ctrlKey || e.altKey) return
  if (pendingG && Date.now() - pendingG < 1200) {
    pendingG = 0
    const path = GO[e.key]
    if (path && (path !== '/finance' || me.value?.canViewFinance)) { e.preventDefault(); void navigateTo(path) }
    return
  }
  pendingG = 0
  if (e.key === 'g') { pendingG = Date.now(); return }
  if (e.key === '/' && !e.shiftKey) { e.preventDefault(); show('search') }
  else if (e.key === 'l') { e.preventDefault(); show('planTask') }
  else if (weekNav.value && (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'w')) { e.preventDefault(); weekNav.value(e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0) }
  else if (e.key === 'c') { e.preventDefault(); show('newTask') }
  else if (e.key === 't') { e.preventDefault(); if (timer.state.value?.current) void timer.stop(); else show('startTimer') }
  else if (e.key === '?' || (e.code === 'Slash' && e.shiftKey)) { e.preventDefault(); help.value = true }
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
watch(help, v => (v ? dialog.value?.showModal() : dialog.value?.close()))

const rows = computed(() => [
  ['⌘K / Ctrl+K, /', t('shortcuts.palette')],
  ['⌘J / Ctrl+J', t('shortcuts.assistant')],
  ['c', t('shortcuts.newTask')],
  ['t', t('shortcuts.timer')],
  ['l', t('shortcuts.plan')],
  ['← / → · w', t('shortcuts.weeks')],
  ['↑ ↓ ← → · Maj+↑ ↓', t('shortcuts.moveBlock')],
  ['d · Supr', t('shortcuts.blockActions')],
  ['/ · Alt+Maj+↑ ↓', t('shortcuts.editor')],
  ['g a', t('nav.today')], ['g p', t('nav.projects')], ['g t', t('nav.tasks')], ['g l', t('nav.planning')],
  ['g h', t('nav.time')], ['g c', t('nav.clients')], ...(me.value?.canViewFinance ? [['g e', t('nav.finance')]] : []), ['g s', t('nav.settings')],
  ['?', t('shortcuts.help')], ['Esc', t('shortcuts.close')],
])
</script>

<template>
  <dialog ref="dialog" class="modal" :aria-label="t('shortcuts.title')" @close="help = false">
    <div class="modal-box max-w-md">
      <h2 class="section-title mb-3">{{ t('shortcuts.title') }}</h2>
      <table class="table">
        <tbody><tr v-for="[k, label] in rows" :key="k"><td class="w-40"><kbd class="kbd kbd-sm">{{ k }}</kbd></td><td>{{ label }}</td></tr></tbody>
      </table>
      <div class="modal-action"><form method="dialog"><button class="btn btn-sm">{{ t('common.close') }}</button></form></div>
    </div>
    <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
  </dialog>
</template>

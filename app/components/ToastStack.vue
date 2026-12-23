<script setup lang="ts">
// Toasts and the «sending» announcement, in one live region.
// A modal <dialog> makes everything outside it inert — invisible to a screen reader and, for toasts, hidden behind the
// backdrop. So while a dialog is open the region moves inside the top-most one, and comes back when it closes.
// A toast with an action («Desfés», keyboard-first OR-3) stays while the focus or the pointer is on it.
const { toasts, hold, release, dismiss } = useToasts()
const { t } = useI18n()
const { aria } = useShortcutLabel()
function onBlur(id: number, e: FocusEvent) {
  if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) release(id)
}
function onPointerOut(id: number, e: MouseEvent) {
  if (!(e.currentTarget as HTMLElement).contains(document.activeElement)) release(id)
}
async function act(toast: Toast) {
  dismiss(toast.id)
  await toast.action?.run()
}
// Forms being sent (`v-submit`): said here because the form itself must not move the focus.
const sending = useState('forms-sending', () => 0)
const cls = { success: 'alert-success', error: 'alert-error', warning: 'alert-warning', info: 'alert-info' }

const host = ref<HTMLElement | null>(null)
let observer: MutationObserver | undefined
onMounted(() => {
  const update = () => { host.value = [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].filter(d => d.matches(':modal')).at(-1) ?? null }
  observer = new MutationObserver(update)
  observer.observe(document.body, { attributes: true, attributeFilter: ['open'], subtree: true, childList: true })
  update()
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <Teleport :to="host ?? 'body'" :disabled="!host">
    <!-- On a phone, above the tab bar (outside a dialog): it must not cover the navigation. -->
    <div class="toast toast-end z-50" :class="{ 'max-lg:bottom-[calc(4rem+env(safe-area-inset-bottom))]': !host }" aria-live="polite" role="status">
      <span v-if="sending > 0" class="sr-only">{{ t('common.sending') }}</span>
      <TransitionGroup name="toast"><div
        v-for="toast in toasts" :key="toast.id" class="alert text-sm max-w-sm" :class="cls[toast.kind]"
        @focusin="hold(toast.id)" @focusout="onBlur(toast.id, $event)" @mouseenter="hold(toast.id)" @mouseleave="onPointerOut(toast.id, $event)"
      >
        <span>{{ toast.text }}</span>
        <button v-if="toast.action" type="button" class="btn btn-sm" :aria-keyshortcuts="toast.action.keys ? aria(toast.action.keys) : undefined" @click="act(toast)">{{ toast.action.label }}</button>
      </div></TransitionGroup>
    </div>
  </Teleport>
</template>

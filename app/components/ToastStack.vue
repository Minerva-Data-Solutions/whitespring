<script setup lang="ts">
// Toasts and the «sending» announcement, in one live region.
// A modal <dialog> makes everything outside it inert — invisible to a screen reader and, for toasts, hidden behind the
// backdrop. So while a dialog is open the region moves inside the top-most one, and comes back when it closes.
const { toasts } = useToasts()
const { t } = useI18n()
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
    <div class="toast toast-end z-50" aria-live="polite" role="status">
      <span v-if="sending > 0" class="sr-only">{{ t('common.sending') }}</span>
      <div v-for="toast in toasts" :key="toast.id" class="alert text-sm max-w-sm" :class="cls[toast.kind]">
        <span>{{ toast.text }}</span>
      </div>
    </div>
  </Teleport>
</template>

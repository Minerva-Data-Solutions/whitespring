<script setup lang="ts">
// «Instal·la l'app» (installable-app OR-1): the slot is the entry (a menu row, a card) and gets `open`; the dialog
// offers the browser's own install where there is one and written steps where installing is done by hand.
// The entry carries `browser-only` (main.css) so it is absent when the app already runs installed.
import type { InstallHow } from '~/composables/useInstall'

const { t } = useI18n()
const { how, install, installed } = useInstall()
const toasts = useToasts()
const { data: pub } = useFetch('/api/v1/settings/public')
const brand = computed(() => pub.value?.brandName ?? 'Whitespring')
const dialog = ref<HTMLDialogElement>()
// Decided when the dialog opens, in the browser (it reads the device).
const mode = ref<InstallHow>('browser')
const steps = computed(() => (mode.value === 'ios' ? ['install.iosShare', 'install.iosAdd', 'install.iosConfirm'] : mode.value === 'safari' ? ['install.safariMenu', 'install.safariConfirm'] : []))

function open() {
  mode.value = how.value
  dialog.value?.showModal()
}
async function accept() {
  if (await install()) dialog.value?.close()
  else mode.value = how.value
}
watch(installed, (done) => {
  if (!done) return
  dialog.value?.close()
  toasts.success(t('install.done'))
})
</script>

<template>
  <slot v-if="!installed" :open="open" />
  <dialog ref="dialog" class="modal" aria-labelledby="install-title">
    <div class="modal-box max-w-md flex flex-col gap-3">
      <h2 id="install-title" class="section-title">{{ t('install.title') }}</h2>
      <p>{{ t('install.intro', { brand }) }}</p>
      <template v-if="mode === 'prompt'">
        <p class="muted text-sm">{{ t('install.promptHelp') }}</p>
      </template>
      <template v-else-if="steps.length">
        <p class="font-semibold">{{ t(mode === 'ios' ? 'install.iosTitle' : 'install.safariTitle') }}</p>
        <ol class="list-decimal pl-5 flex flex-col gap-1.5">
          <li v-for="s in steps" :key="s">{{ t(s) }}</li>
        </ol>
        <p v-if="mode === 'ios'" class="muted text-sm">{{ t('install.iosSession') }}</p>
      </template>
      <p v-else>{{ t('install.browserHelp') }}</p>
      <div class="modal-action mt-1">
        <form method="dialog"><button class="btn btn-sm">{{ t('common.close') }}</button></form>
        <button v-if="mode === 'prompt'" type="button" class="btn btn-sm btn-primary gap-2" @click="accept"><AppIcon name="download" :size="16" />{{ t('install.action') }}</button>
      </div>
    </div>
    <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
  </dialog>
</template>

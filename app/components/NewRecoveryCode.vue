<script setup lang="ts">
// Another recovery code for the private notes: asks for the password, and `PrivateNotesGate` then shows the code.
const { t } = useI18n()
const toasts = useToasts()
const { renewCode, withdrawCode, visit } = usePrivateNotes()
const dialog = ref<HTMLDialogElement>()
const password = ref('')
const wrong = ref('')
const busy = ref(false)

function open() {
  wrong.value = ''
  dialog.value?.showModal()
}
defineExpose({ open })
/** Left while the code was being made: nobody will see it. */
function closed() {
  password.value = ''
  if (busy.value) withdrawCode()
}
onBeforeUnmount(withdrawCode)
// Signed out in another tab.
watch(visit, () => dialog.value?.close())
async function create() {
  if (busy.value) return
  busy.value = true
  wrong.value = ''
  try {
    if (await renewCode(password.value)) dialog.value?.close()
    else wrong.value = t('wellDone.vault.notPassword')
  }
  catch (error) {
    console.error('[well-done] new recovery code failed', errorCode(error))
    if (errorCode(error) === 'wrong_password') wrong.value = t('errors.wrong_password')
    else toasts.error(error)
  }
  finally { busy.value = false }
}
</script>

<template>
  <dialog ref="dialog" class="modal" aria-labelledby="new-code-title" @close="closed">
    <form class="modal-box max-w-md flex flex-col gap-4" @submit.prevent="create">
      <h2 id="new-code-title" class="text-lg font-bold">{{ t('wellDone.vault.newCode') }}</h2>
      <p class="text-sm">{{ t('wellDone.vault.newCodeHelp') }}</p>
      <PasswordField v-model="password" :label="t('wellDone.vault.password')" :error="wrong" />
      <div class="modal-action mt-0">
        <button type="button" class="btn btn-sm" @click="dialog?.close()">{{ t('common.cancel') }}</button>
        <button class="btn btn-sm btn-primary" :disabled="busy">{{ t('wellDone.vault.newCodeCreate') }}</button>
      </div>
    </form>
    <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
  </dialog>
</template>

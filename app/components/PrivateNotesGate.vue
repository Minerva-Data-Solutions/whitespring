<script setup lang="ts">
// What stands between a person and their private notes (well-done 01): preparing them the first time, opening them in a
// browser that does not have the key, or after a new password. Its slot shows once they are open. Nothing is created
// until the person says they saved the recovery code, so a page loaded again in the middle starts over.
const { t } = useI18n()
const toasts = useToasts()
const { confirm } = useConfirm()
const privateNotes = usePrivateNotes()
const { state, unsavedCode, vault, visit } = privateNotes
onMounted(privateNotes.load)
// Whoever leaves before saying they saved the code has none: neither it nor the password stay in the page.
onBeforeUnmount(privateNotes.withdrawCode)

const password = ref('')
const recoveryOrOld = ref('')
const isRecovering = ref(false)
/** The code is long to copy blind, but what goes there may be a password: seen only if asked. */
const isShown = ref(false)
const wrong = ref('')
const busy = ref(false)
const hasSavedCode = ref(false)
const codeTitle = ref<HTMLElement>()
watch(unsavedCode, (code) => {
  hasSavedCode.value = false
  wrong.value = password.value = ''
  if (code) void nextTick(() => codeTitle.value?.focus())
})

/** `work` answers whether it opened them. */
async function attempt(work: () => Promise<boolean>, wrongText: string) {
  if (busy.value) return
  busy.value = true
  wrong.value = ''
  try {
    if (await work()) password.value = recoveryOrOld.value = ''
    else wrong.value = wrongText
  }
  catch (error) {
    console.error('[well-done] private notes gate failed', errorCode(error))
    if (errorCode(error) === 'wrong_password') wrong.value = t('errors.wrong_password')
    else toasts.error(error)
  }
  finally { busy.value = false }
}
const setUp = () => attempt(async () => { await privateNotes.create(password.value); return true }, '')
/** The server checks the password only now: with a wrong one, the code stays and it is asked again. */
const saveCode = () => attempt(async () => { await privateNotes.saveCode(password.value); return true }, '')
const unlock = () => attempt(() => privateNotes.unlock(password.value), t('wellDone.vault.wrong'))
const recover = () => attempt(() => privateNotes.recover(recoveryOrOld.value, password.value), t('wellDone.vault.wrongCode'))
async function startAgain() {
  const asked = vault.value!
  if (!password.value) { wrong.value = t('wellDone.vault.startAgainNeeds'); return }
  if (!await confirm({ title: t('wellDone.vault.startAgainTitle'), text: t('wellDone.vault.startAgainText'), confirmLabel: t('wellDone.vault.startAgainConfirm'), danger: true })) return
  await attempt(async () => { await privateNotes.startAgain(password.value, asked); isRecovering.value = false; return true }, '')
}
async function copyCode() {
  try { await navigator.clipboard.writeText(unsavedCode.value); toasts.success(t('common.copied')) }
  catch (error) {
    console.error('[well-done] could not copy the recovery code', errorCode(error))
    toasts.error(error)
  }
}
function switchTo(recovering: boolean) {
  isRecovering.value = recovering
  isShown.value = false
  wrong.value = password.value = recoveryOrOld.value = ''
}
// Signed out in another tab: nothing typed stays.
watch(visit, () => switchTo(false))
</script>

<template>
  <form v-if="unsavedCode" class="gate" @submit.prevent="saveCode">
    <h3 ref="codeTitle" tabindex="-1" class="font-bold">{{ t('wellDone.vault.codeTitle') }}</h3>
    <p class="text-sm">{{ t('wellDone.vault.codeHelp') }}</p>
    <div class="flex flex-wrap items-center gap-2">
      <code class="rounded-field border border-(--edge) bg-base-200 px-3 py-2 font-mono text-sm" data-recovery-code>{{ unsavedCode }}</code>
      <button type="button" class="btn btn-sm" @click="copyCode">{{ t('common.copy') }}</button>
    </div>
    <label class="label cursor-pointer justify-start gap-3 min-h-6 w-fit"><input v-model="hasSavedCode" type="checkbox" class="checkbox checkbox-sm"><span>{{ t('wellDone.vault.codeSaved') }}</span></label>
    <PasswordField v-if="wrong || password" v-model="password" :label="t('wellDone.vault.password')" :error="wrong" />
    <div class="flex flex-wrap gap-2">
      <button class="btn btn-primary btn-sm" :disabled="busy || !hasSavedCode">{{ t('wellDone.vault.continue') }}</button>
      <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="privateNotes.withdrawCode()">{{ t('common.cancel') }}</button>
    </div>
  </form>
  <slot v-else-if="state === 'open'" />
  <div v-else-if="state === 'loading'" class="skeleton h-24 w-full" />
  <LoadError v-else-if="state === 'failed'" compact :text="t('wellDone.vault.failed')" @retry="privateNotes.load()" />
  <div v-else-if="state === 'insecure'" class="gate">
    <h3 class="font-bold">{{ t('wellDone.vault.insecure') }}</h3>
    <p class="text-sm">{{ t('wellDone.vault.insecureHelp') }}</p>
  </div>

  <form v-else-if="state === 'new'" class="gate" @submit.prevent="setUp">
    <h3 class="font-bold">{{ t('wellDone.vault.setupTitle') }}</h3>
    <p class="text-sm">{{ t('wellDone.vault.setupHelp') }}</p>
    <PasswordField v-model="password" :label="t('wellDone.vault.password')" :error="wrong" />
    <button class="btn btn-primary btn-sm w-fit" :disabled="busy">{{ t('wellDone.vault.setup') }}</button>
    <p class="text-meta muted">{{ t('wellDone.vault.limit') }}</p>
  </form>

  <form v-else-if="!isRecovering" class="gate" @submit.prevent="unlock">
    <h3 class="font-bold flex items-center gap-2"><AppIcon name="lock" :size="16" />{{ t('wellDone.vault.locked') }}</h3>
    <p class="text-sm">{{ t('wellDone.vault.lockedHelp') }}</p>
    <PasswordField v-model="password" :label="t('wellDone.vault.password')" :error="wrong" />
    <div class="flex flex-wrap gap-2">
      <button class="btn btn-primary btn-sm" :disabled="busy">{{ t('wellDone.vault.open') }}</button>
      <button type="button" class="btn btn-ghost btn-sm" @click="switchTo(true)">{{ t('wellDone.vault.changed') }}</button>
    </div>
  </form>

  <form v-else class="gate" @submit.prevent="recover">
    <h3 class="font-bold">{{ t('wellDone.vault.recoverTitle') }}</h3>
    <p class="text-sm">{{ t('wellDone.vault.recoverHelp') }}</p>
    <label class="form-control"><span class="label">{{ t('wellDone.vault.code') }}</span>
      <input v-model="recoveryOrOld" :type="isShown ? 'text' : 'password'" required autocomplete="off" autocapitalize="off" spellcheck="false" class="input input-sm w-full font-mono">
    </label>
    <label class="label cursor-pointer justify-start gap-3 min-h-6 w-fit"><input v-model="isShown" type="checkbox" class="checkbox checkbox-sm"><span>{{ t('wellDone.vault.show') }}</span></label>
    <PasswordField v-model="password" :label="t('wellDone.vault.current')" :error="wrong" />
    <div class="flex flex-wrap gap-2">
      <button class="btn btn-primary btn-sm" :disabled="busy">{{ t('wellDone.vault.recover') }}</button>
      <button type="button" class="btn btn-ghost btn-sm" @click="switchTo(false)">{{ t('wellDone.vault.back') }}</button>
    </div>
    <button type="button" class="link text-sm w-fit min-h-6" :disabled="busy" @click="startAgain">{{ t('wellDone.vault.startAgain') }}</button>
  </form>
</template>

<style scoped>
.gate { display: flex; flex-direction: column; gap: .75rem; width: 100%; max-width: 32rem; }
</style>

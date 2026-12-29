<script setup lang="ts">
// Choose a new password with a one-use link (from email or shared by an admin). Closes every open session.
definePageMeta({ layout: 'auth' })
const { t } = useI18n()
useHead({ title: t('reset.title') })
const token = String(useRoute().params.token)
const { data: link, error: invalid } = await useFetch<{ email: string, isTeam: boolean }>('/api/v1/password-resets/peek', { method: 'POST', body: { token } })
const password = ref('')
const repeat = ref('')
const busy = ref(false)
const message = useErrorMessage()
const privateNotes = usePrivateNotes()
const error = ref('')
async function submit() {
  if (password.value !== repeat.value) { error.value = t('reset.mismatch'); return }
  busy.value = true
  error.value = ''
  try {
    const res = await $fetch<{ email: string }>('/api/v1/password-resets/complete', { method: 'POST', body: { token, password: password.value } })
    // Every session of that person ended: their notes close in this browser, and its other tabs load again.
    await privateNotes.forget()
    tellSessionChanged()
    await navigateTo({ path: '/login', query: { email: res.email } })
  }
  catch (e) { error.value = message(e) }
  finally { busy.value = false }
}
</script>

<template>
  <div v-if="invalid" role="alert" class="alert alert-warning">{{ t('errors.reset_invalid') }}</div>
  <form v-else-if="link" class="flex flex-col gap-4" v-submit="submit">
    <h1 class="text-2xl font-extrabold tracking-tight">{{ t('reset.title') }}</h1>
    <p class="text-sm">{{ t('reset.for', { email: link.email }) }}</p>
    <label class="floating-label">
      <span>{{ t('reset.newPassword') }}</span>
      <input v-model="password" type="password" autocomplete="new-password" minlength="10" maxlength="128" required class="input w-full" :placeholder="t('reset.newPassword')">
    </label>
    <label class="floating-label">
      <span>{{ t('reset.repeat') }}</span>
      <input v-model="repeat" type="password" autocomplete="new-password" minlength="10" maxlength="128" required class="input w-full" :placeholder="t('reset.repeat')">
    </label>
    <p v-if="link.isTeam" class="text-sm">{{ t('reset.privateNotes') }}</p>
    <p v-if="error" class="text-error text-sm" role="alert">{{ error }}</p>
    <button class="btn btn-primary" :disabled="busy">{{ t('reset.save') }}</button>
  </form>
</template>

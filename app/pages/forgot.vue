<script setup lang="ts">
// Forgotten password: by email when SMTP is configured; otherwise the admin shares a one-use link.
definePageMeta({ layout: 'auth' })
const { t } = useI18n()
useHead({ title: t('reset.forgotTitle') })
const { data: pub } = await useFetch('/api/v1/settings/public')
const email = ref('')
const sent = ref(false)
const busy = ref(false)
const message = useErrorMessage()
const error = ref('')
async function submit() {
  busy.value = true
  error.value = ''
  try { await $fetch('/api/v1/password-resets', { method: 'POST', body: { email: email.value } }); sent.value = true }
  catch (e) { error.value = message(e) }
  finally { busy.value = false }
}
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <h1 class="text-2xl font-extrabold tracking-tight">{{ t('reset.forgotTitle') }}</h1>
    <template v-if="pub?.emailEnabled">
      <div v-if="sent" role="status" class="alert alert-info text-sm">{{ t('reset.sent') }}</div>
      <form v-else class="flex flex-col gap-4" v-submit="submit">
        <p class="text-sm">{{ t('reset.forgotHelp') }}</p>
        <label class="floating-label">
          <span>{{ t('common.email') }}</span>
          <input v-model="email" type="email" autocomplete="username" required class="input w-full" :placeholder="t('common.email')">
        </label>
        <p v-if="error" class="text-error text-sm" role="alert">{{ error }}</p>
        <button class="btn btn-primary" :disabled="busy">{{ t('reset.send') }}</button>
      </form>
    </template>
    <p v-else class="text-sm">{{ t('reset.noEmail') }}</p>
    <NuxtLink to="/login" class="link link-hover text-sm font-medium w-fit inline-flex items-center gap-1"><AppIcon name="back" :size="16" />{{ t('auth.signIn') }}</NuxtLink>
  </div>
</template>

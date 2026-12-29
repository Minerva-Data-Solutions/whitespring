<script setup lang="ts">
definePageMeta({ layout: 'auth' })
const { t } = useI18n()
useHead({ title: t('auth.title') })
const route = useRoute()
const email = ref(typeof route.query.email === 'string' ? route.query.email : '')
const password = ref('')
const error = ref('')
const busy = ref(false)
const me = useMe()
const privateNotes = usePrivateNotes()

async function submit() {
  busy.value = true
  error.value = ''
  try {
    const signedIn = await $fetch<{ user: { id: string, role: string } }>('/api/auth/sign-in/email' as string, { method: 'POST', body: { email: email.value, password: password.value } })
    tellSessionChanged()
    me.value = null
    // Behind the page: nobody waits for it. A client has none, but may sign in where someone of the team did.
    void (signedIn.user.role === 'client' ? privateNotes.forget() : privateNotes.openAfterSignIn(signedIn.user.id, password.value))
    // Only a local path: never an open redirect.
    const next = typeof route.query.next === 'string' && /^\/(?![/\\])/.test(route.query.next) ? route.query.next : '/today'
    await navigateTo(next)
  }
  catch (e) {
    console.error('[login] sign-in failed', errorCode(e))
    error.value = (e as { statusCode?: number }).statusCode === 429 ? t('errors.rate_limited') : t('auth.invalid')
  }
  finally { busy.value = false }
}
</script>

<template>
  <form class="flex flex-col gap-4" v-submit="submit">
    <h1 class="text-2xl font-extrabold tracking-tight">{{ t('auth.title') }}</h1>
    <label class="floating-label">
      <span>{{ t('common.email') }}</span>
      <input v-model="email" type="email" autocomplete="username" required class="input w-full" :placeholder="t('common.email')">
    </label>
    <label class="floating-label">
      <span>{{ t('auth.password') }}</span>
      <input v-model="password" type="password" autocomplete="current-password" required class="input w-full" :placeholder="t('auth.password')">
    </label>
    <p v-if="error" class="text-error text-sm" role="alert">{{ error }}</p>
    <button class="btn btn-primary" :disabled="busy">{{ t('auth.signIn') }}</button>
    <NuxtLink to="/forgot" class="link text-sm">{{ t('reset.forgotTitle') }}</NuxtLink>
    <p class="text-meta muted">{{ t('auth.noSignup') }}</p>
  </form>
</template>

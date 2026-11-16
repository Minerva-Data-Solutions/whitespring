<script setup lang="ts">
definePageMeta({ layout: 'auth' })
const { t } = useI18n()
useHead({ title: t('auth.inviteTitle') })
const route = useRoute()
const token = String(route.params.token)
const { data: inv, error: invalid } = await useFetch<{ email: string | null, role: string, clientName?: string | null }>('/api/v1/invitations/peek', { method: 'POST', body: { token } })
const name = ref('')
const email = ref('')
const password = ref('')
const busy = ref(false)
const message = useErrorMessage()
const error = ref('')

async function submit() {
  busy.value = true
  error.value = ''
  try {
    const res = await $fetch<{ email: string }>('/api/v1/invitations/accept', {
      method: 'POST', body: { token, name: name.value, password: password.value, ...(inv.value?.email ? {} : { email: email.value }) },
    })
    await navigateTo({ path: '/login', query: { email: res.email } })
  }
  catch (e) { error.value = message(e) }
  finally { busy.value = false }
}
</script>

<template>
  <div v-if="invalid" role="alert" class="alert alert-warning">{{ t('auth.inviteInvalid') }}</div>
  <form v-else class="flex flex-col gap-4" @submit.prevent="submit">
    <h1 class="text-2xl font-extrabold tracking-tight">{{ t('auth.inviteTitle') }}</h1>
    <p v-if="inv?.role === 'admin'" class="text-sm">{{ t('auth.inviteAdmin') }}</p>
    <p v-else-if="inv?.role === 'client'" class="text-sm">{{ t('auth.inviteClient', { client: inv.clientName }) }}</p>
    <label class="floating-label">
      <span>{{ t('common.name') }}</span>
      <input v-model="name" required maxlength="120" autocomplete="name" class="input w-full" :placeholder="t('common.name')">
    </label>
    <label class="floating-label">
      <span>{{ t('common.email') }}</span>
      <input v-if="inv?.email" :value="inv.email" disabled class="input w-full">
      <input v-else v-model="email" type="email" required autocomplete="username" class="input w-full" :placeholder="t('common.email')">
    </label>
    <label class="floating-label">
      <span>{{ t('auth.password') }}</span>
      <input v-model="password" type="password" minlength="10" maxlength="128" required autocomplete="new-password" class="input w-full" :placeholder="t('auth.password')" aria-describedby="pw-hint">
    </label>
    <p id="pw-hint" class="text-meta muted">{{ t('auth.passwordHint') }}</p>
    <p v-if="error" class="text-error text-sm" role="alert">{{ error }}</p>
    <button class="btn btn-primary" :disabled="busy">{{ t('auth.inviteAccept') }}</button>
  </form>
</template>

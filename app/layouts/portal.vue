<script setup lang="ts">
// Client portal shell: brand, the client account and sign-out. No internal navigation.
const { t } = useI18n()
const me = useMe()
const { data: pub } = await useFetch('/api/v1/settings/public')
async function signOut() {
  try { await $fetch('/api/auth/sign-out', { method: 'POST', body: {} }) }
  catch (e) { console.error('[auth] sign-out failed', e) }
  me.value = null
  await navigateTo('/login')
}
</script>

<template>
  <div class="min-h-screen bg-base-200 flex flex-col">
    <a href="#main" class="sr-only focus:not-sr-only focus:absolute focus:p-2 focus:bg-base-100 focus:z-50">{{ t('app.skip') }}</a>
    <header class="navbar bg-base-100 border-b border-base-300 gap-3 px-4 min-h-14">
      <NuxtLink to="/portal" class="flex items-center gap-2 font-semibold mr-auto">
        <img v-if="pub?.logoUrl" :src="pub.logoUrl" alt="" class="h-7 w-auto">
        <span>{{ pub?.brandName ?? 'Whitespring' }}</span>
      </NuxtLink>
      <NuxtLink to="/portal/notifications" class="link text-sm">{{ t('notify.title') }}</NuxtLink>
      <NotificationBell base="/api/v1/portal" />
      <span class="text-sm opacity-70 hidden sm:inline">{{ me?.name }}</span>
      <button class="btn btn-ghost btn-sm" @click="signOut">{{ t('nav.signOut') }}</button>
    </header>
    <main id="main" class="flex-1 p-4 sm:p-6 max-w-5xl w-full mx-auto">
      <slot />
    </main>
    <footer v-if="pub?.hasLegal" class="p-4 text-center text-xs opacity-70"><NuxtLink to="/legal" class="link">{{ t('legal.link') }}</NuxtLink></footer>
    <ToastStack />
  </div>
</template>

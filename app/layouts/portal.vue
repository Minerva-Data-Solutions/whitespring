<script setup lang="ts">
// Client portal shell: brand, the client account and sign-out. No internal navigation.
const { t } = useI18n()
const me = useMe()
const { data: pub } = await usePublicSettings()
// A page that fills the window with its own header (the review of a file).
const route = useRoute()
const bare = computed(() => !!route.meta.bare)
async function signOut() {
  try { await $fetch('/api/auth/sign-out', { method: 'POST', body: {} }) }
  catch (e) { console.error('[auth] sign-out failed', e) }
  me.value = null
  await navigateTo('/login')
  forgetAllReads()
  clearNuxtState('review-drafts')
}
</script>

<template>
  <div class="min-h-screen bg-base-200 flex flex-col">
    <a href="#main" class="sr-only focus:not-sr-only focus:absolute focus:p-2 focus:bg-base-100 focus:z-50">{{ t('app.skip') }}</a>
    <!-- Always in view: no connection, or a new version (installable-app OR-3). -->
    <div class="sticky top-0 z-20"><ConnectionBanner /><NewVersionBanner /></div>
    <header v-if="!bare" class="navbar bg-base-100 border-b border-(--edge) gap-3 px-4 sm:px-8 min-h-16">
      <!-- The brand name gives way first on a phone (it truncates); the actions keep their size. -->
      <NuxtLink to="/portal" class="flex items-center gap-2.5 font-extrabold text-lg tracking-tight mr-auto min-w-0">
        <img v-if="pub?.logoUrl" :src="pub.logoUrl" alt="" class="h-7 w-auto shrink-0">
        <BrandMark v-else class="size-7 shrink-0" />
        <span class="truncate">{{ pub?.brandName ?? 'Whitespring' }}</span>
      </NuxtLink>
      <NuxtLink to="/portal/notifications" class="link text-sm shrink-0">{{ t('notify.title') }}</NuxtLink>
      <NotificationBell base="/api/v1/portal" :logo="pub?.logoUrl" />
      <span class="text-sm muted hidden sm:inline">{{ me?.name }}</span>
      <button type="button" class="btn btn-ghost btn-sm gap-2 max-sm:btn-circle shrink-0" :aria-label="t('nav.signOut')" :title="t('nav.signOut')" @click="signOut"><AppIcon name="logout" :size="16" /><span class="max-sm:hidden">{{ t('nav.signOut') }}</span></button>
    </header>
    <main id="main" class="flex-1 w-full" :class="bare ? 'flex flex-col' : 'px-4 py-6 sm:px-8 sm:py-10 max-w-5xl mx-auto'">
      <slot />
    </main>
    <footer v-if="pub?.hasLegal && !bare" class="p-4 text-center text-meta muted"><NuxtLink to="/legal" class="link">{{ t('legal.link') }}</NuxtLink></footer>
    <ToastStack />
    <ConfirmDialog />
  </div>
</template>

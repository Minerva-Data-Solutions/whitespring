<script setup lang="ts">
const { t } = useI18n()
const me = useMe()
const settings = useSettings()
const route = useRoute()
const drawer = ref(false)
const palette = usePalette()
watch(() => route.fullPath, () => (drawer.value = false))

const nav = computed(() => [
  { to: '/today', label: t('nav.today') },
  { to: '/clients', label: t('nav.clients') },
  { to: '/projects', label: t('nav.projects') },
  { to: '/tasks', label: t('nav.tasks') },
  { to: '/requests', label: t('nav.requests') },
  { to: '/proposals', label: t('nav.proposals') },
  { to: '/conversations', label: t('nav.conversations') },
  { to: '/planning', label: t('nav.planning') },
  { to: '/time', label: t('nav.time') },
  ...(me.value?.canViewFinance ? [{ to: '/finance', label: t('nav.finance') }] : []),
  { to: '/settings', label: t('nav.settings') },
])

async function signOut() {
  try { await $fetch('/api/auth/sign-out', { method: 'POST', body: {} }) }
  catch (e) { console.error('[auth] sign-out failed', e) }
  me.value = null
  await navigateTo('/login')
}
</script>

<template>
  <div class="drawer lg:drawer-open">
    <input id="nav-drawer" v-model="drawer" type="checkbox" class="drawer-toggle" tabindex="-1" aria-hidden="true">
    <div class="drawer-content flex flex-col min-h-screen bg-base-200">
      <a href="#main" class="sr-only focus:not-sr-only focus:absolute focus:p-2 focus:bg-base-100 focus:z-50">{{ t('app.skip') }}</a>
      <header class="navbar bg-base-100 border-b border-base-300 gap-2 sticky top-0 z-20 min-h-14 pr-3">
        <button type="button" class="btn btn-ghost btn-sm lg:hidden" :aria-label="t('app.menu')" aria-controls="nav-side" :aria-expanded="drawer" @click="drawer = !drawer"><span aria-hidden="true">☰</span></button>
        <TimerBar class="flex-1 min-w-0" />
        <button type="button" class="btn btn-ghost btn-sm hidden sm:inline-flex gap-1" :aria-label="`${t('palette.title')} ⌘K`" aria-keyshortcuts="Meta+K Control+K" @click="palette.show('search')">⌘K</button>
        <NotificationBell />
      </header>
      <main id="main" class="flex-1 p-3 sm:p-5 max-w-7xl w-full mx-auto">
        <slot />
      </main>
    </div>
    <div class="drawer-side z-30">
      <label for="nav-drawer" class="drawer-overlay" aria-hidden="true" />
      <aside id="nav-side" class="bg-base-100 border-r border-base-300 w-60 min-h-full flex flex-col">
        <div class="px-4 h-14 flex items-center gap-2 font-semibold tracking-tight">
          <img v-if="settings?.logoUrl" :src="settings.logoUrl" alt="" class="h-7 w-auto">
          <BrandMark v-else class="size-7" />
          <span class="truncate">{{ settings?.brandName ?? 'Whitespring' }}</span>
        </div>
        <nav :aria-label="t('app.menu')">
          <ul class="menu w-full gap-0.5">
            <li v-for="item in nav" :key="item.to">
              <NuxtLink :to="item.to" :class="{ 'menu-active': route.path.startsWith(item.to) }">
                {{ item.label }}
              </NuxtLink>
            </li>
          </ul>
        </nav>
        <div class="mt-auto p-3 border-t border-base-300 text-sm">
          <div class="truncate font-medium">{{ me?.name }}</div>
          <div class="truncate opacity-70 text-xs">{{ me?.email }}</div>
          <button class="btn btn-ghost btn-sm mt-2 w-full justify-start" @click="signOut">{{ t('nav.signOut') }}</button>
        </div>
      </aside>
    </div>
    <ToastStack />
    <CommandPalette />
    <PlanTaskDialog />
    <KeyboardShortcuts />
  </div>
</template>

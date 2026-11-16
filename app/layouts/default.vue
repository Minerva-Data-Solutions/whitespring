<script setup lang="ts">
import type { IconName as Icon } from '~/utils/icons'
const { t } = useI18n()
const me = useMe()
const settings = useSettings()
const route = useRoute()
const drawer = ref(false)
const palette = usePalette()
watch(() => route.fullPath, () => (drawer.value = false))

// Grouped: daily work, then the people and work around it, then administration.
const nav = computed(() => [
  { label: t('nav.groupDaily'), items: [
    { to: '/today', label: t('nav.today'), icon: 'today' as Icon },
    { to: '/tasks', label: t('nav.tasks'), icon: 'tasks' as Icon },
    { to: '/planning', label: t('nav.planning'), icon: 'week' as Icon },
    { to: '/time', label: t('nav.time'), icon: 'time' as Icon },
  ] },
  { label: t('nav.groupWork'), items: [
    { to: '/clients', label: t('nav.clients'), icon: 'clients' as Icon },
    { to: '/projects', label: t('nav.projects'), icon: 'projects' as Icon },
    { to: '/requests', label: t('nav.requests'), icon: 'inbox' as Icon },
    { to: '/proposals', label: t('nav.proposals'), icon: 'proposal' as Icon },
    { to: '/conversations', label: t('nav.conversations'), icon: 'chat' as Icon },
  ] },
  { label: t('nav.groupAdmin'), items: [
    ...(me.value?.canViewFinance ? [{ to: '/finance', label: t('nav.finance'), icon: 'money' as Icon }] : []),
    { to: '/settings', label: t('nav.settings'), icon: 'settings' as Icon },
  ] },
])
// Mobile: the four daily destinations at hand, the rest behind «Més» (the drawer).
const tabs = computed(() => nav.value[0]!.items)
const initial = computed(() => (me.value?.name ?? '').trim().charAt(0).toUpperCase())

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
      <header class="navbar bg-base-100 border-b border-base-300 gap-2 sticky top-0 z-20 min-h-16 px-4 sm:px-8 lg:px-10">
        <TimerBar class="flex-1 min-w-0" />
        <button type="button" class="btn btn-sm gap-2 hidden sm:inline-flex font-medium" :title="t('palette.title')" aria-keyshortcuts="Meta+K Control+K" @click="palette.show('search')"><AppIcon name="search" :size="16" /><span class="hidden md:inline">{{ t('palette.short') }}</span><span class="sr-only md:hidden">{{ t('palette.short') }}</span><kbd class="kbd kbd-xs">⌘K</kbd></button>
        <button type="button" class="btn btn-sm btn-square sm:hidden" :aria-label="t('palette.title')" @click="palette.show('search')"><AppIcon name="search" :size="16" /></button>
        <NotificationBell />
      </header>
      <main id="main" class="flex-1 px-4 pt-6 pb-[calc(7rem+env(safe-area-inset-bottom))] sm:px-8 sm:pt-8 lg:px-10 lg:pb-12 max-w-7xl w-full mx-auto">
        <slot />
      </main>
    </div>
    <div class="drawer-side z-30">
      <label for="nav-drawer" class="drawer-overlay" aria-hidden="true" />
      <aside id="nav-side" class="bg-base-100 border-r border-base-300 w-64 min-h-full flex flex-col">
        <div class="px-5 h-16 flex items-center gap-2.5 font-extrabold text-lg tracking-tight shrink-0">
          <img v-if="settings?.logoUrl" :src="settings.logoUrl" alt="" class="h-7 w-auto">
          <BrandMark v-else class="size-7" />
          <span class="truncate">{{ settings?.brandName ?? 'Whitespring' }}</span>
        </div>
        <nav :aria-label="t('app.menu')" class="flex flex-col gap-4 px-3 pt-2">
          <div v-for="(group, gi) in nav" :key="gi" role="group" :aria-labelledby="`nav-group-${gi}`">
            <p :id="`nav-group-${gi}`" class="px-3 pb-1 text-xs font-semibold muted">{{ group.label }}</p>
            <ul class="menu w-full p-0 gap-0.5">
              <li v-for="item in group.items" :key="item.to">
                <NuxtLink :to="item.to" :class="{ 'menu-active': route.path.startsWith(item.to) }" :aria-current="route.path.startsWith(item.to) ? 'page' : undefined">
                  <AppIcon :name="item.icon" />{{ item.label }}
                </NuxtLink>
              </li>
            </ul>
          </div>
        </nav>
        <div class="mt-auto p-3 pt-6">
          <div class="flex items-center gap-3 rounded-box border border-base-300 bg-base-200 p-2.5">
            <span class="grid place-items-center size-9 shrink-0 rounded-full border border-base-300 bg-[var(--tone-sand)] font-bold" aria-hidden="true">{{ initial }}</span>
            <div class="min-w-0 flex-1 leading-tight">
              <div class="truncate font-semibold text-sm">{{ me?.name }}</div>
              <div class="truncate muted text-xs">{{ me?.email }}</div>
            </div>
            <button type="button" class="btn btn-sm btn-circle btn-ghost" :aria-label="t('nav.signOut')" :title="t('nav.signOut')" @click="signOut"><AppIcon name="logout" :size="16" /></button>
          </div>
        </div>
      </aside>
    </div>
    <!-- Mobile tab bar: daily destinations, «Més» opens the full menu. -->
    <nav class="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-base-100 border-t border-base-300 grid grid-cols-5 h-[calc(4rem+env(safe-area-inset-bottom))] pb-[env(safe-area-inset-bottom)]" :aria-label="t('app.tabs')">
      <NuxtLink v-for="item in tabs" :key="item.to" :to="item.to" class="flex flex-col items-center justify-center gap-0.5 text-xs font-semibold" :class="route.path.startsWith(item.to) ? 'bg-base-content text-base-100' : ''" :aria-current="route.path.startsWith(item.to) ? 'page' : undefined">
        <AppIcon :name="item.icon" :size="22" />{{ item.label }}
      </NuxtLink>
      <button type="button" class="flex flex-col items-center justify-center gap-0.5 text-xs font-semibold" aria-controls="nav-side" :aria-expanded="drawer" @click="drawer = !drawer">
        <AppIcon name="more" :size="22" />{{ t('app.more') }}
      </button>
    </nav>
    <ToastStack />
    <CommandPalette />
    <PlanTaskDialog />
    <ConfirmDialog />
    <KeyboardShortcuts />
  </div>
</template>

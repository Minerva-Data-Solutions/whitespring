<script setup lang="ts">
// Client portal shell: brand, a project's sections (across the top on a computer, along the bottom on a phone), the
// notices and the person's own menu. No internal navigation.
const { t } = useI18n()
const me = useMe()
const { data: pub } = await usePublicSettings()
const route = useRoute()
// Inside the team's preview: the same shell, read-only.
const preview = usePreviewView()
if (preview) usePreviewFrame(preview)
const reader = usePortalReader()
// Framed beside the team's page, its landmarks need names of their own.
const framed = preview ? t('portalTeam.preview.title') : undefined
// A page that fills the window with its own header (the review of a file).
const bare = computed(() => !!route.meta.bare)
// The sections exist inside a project; which one is open is read from the address.
const tabs = computed(() => {
  const project = /^\/portal\/projects\/([^/]+)(?:\/(files|conversations))?/.exec(route.path)
  if (!project) return []
  const [, id, section] = project
  const base = `/portal/projects/${id}`
  return [
    { to: base, label: t('portal.nav.home'), icon: 'home' as const, current: !section },
    { to: `${base}/files`, label: t('portal.nav.files'), icon: 'projects' as const, current: section === 'files' },
    { to: `${base}/conversations`, label: t('portal.nav.chat'), icon: 'chat' as const, current: section === 'conversations', unreadOf: id },
  ]
})
const account = computed(() => [{ key: 'preferences', label: t('portal.nav.preferences') }, { key: 'out', label: t('nav.signOut') }])
const pick = (key: string) => (key === 'out' ? signOut() : navigateTo('/portal/notifications'))
const privateNotes = usePrivateNotes()
async function signOut() {
  await privateNotes.forget()
  try { await $fetch('/api/auth/sign-out', { method: 'POST', body: {} }) }
  catch (e) { console.error('[auth] sign-out failed', e) }
  tellSessionChanged()
  me.value = null
  await navigateTo('/login')
  forgetAllReads()
  clearNuxtState('review-drafts')
}
</script>

<template>
  <div class="min-h-screen bg-base-200 flex flex-col" :data-portal-preview="preview">
    <a href="#main" class="sr-only focus:not-sr-only focus:absolute focus:p-2 focus:bg-base-100 focus:z-50">{{ t('app.skip') }}</a>
    <!-- Always in view: no connection, or a new version (installable-app OR-3). -->
    <div v-if="!preview" class="sticky top-0 z-20"><ConnectionBanner /><NewVersionBanner /></div>
    <header v-if="!bare" :aria-label="framed" class="bg-base-100 border-b border-(--edge) flex items-center gap-2 sm:gap-5 px-4 sm:px-7 min-h-14 sm:min-h-16">
      <!-- The brand name gives way first on a phone (it truncates); the actions keep their size. -->
      <NuxtLink to="/portal" class="flex items-center gap-2.5 font-extrabold text-lg tracking-tight mr-auto sm:mr-0 min-w-0">
        <img v-if="pub?.logoUrl" :src="pub.logoUrl" alt="" class="h-7 w-auto shrink-0">
        <BrandMark v-else class="size-7 shrink-0" />
        <span class="truncate">{{ pub?.brandName ?? 'Whitespring' }}</span>
      </NuxtLink>
      <nav v-if="tabs.length" class="hidden sm:flex self-stretch gap-1 ml-3" :aria-label="t('portal.nav.label')">
        <NuxtLink v-for="tab in tabs" :key="tab.to" :to="tab.to" class="relative inline-flex items-center px-3.5" :class="tab.current ? 'font-bold' : 'muted font-medium hover:text-base-content'" :aria-current="tab.current ? 'page' : undefined">
          {{ tab.label }}<PortalUnread v-if="tab.unreadOf" :key="tab.unreadOf" :project-id="tab.unreadOf" class="ml-1.5" /><span v-if="tab.current" class="absolute left-3.5 right-3.5 -bottom-px h-[3px] rounded-t-sm bg-(--ink)" aria-hidden="true" />
        </NuxtLink>
      </nav>
      <span class="hidden sm:block mr-auto" />
      <span v-if="preview" class="grid place-items-center size-11" aria-hidden="true"><AppIcon name="bell" /></span>
      <NotificationBell v-else base="/api/v1/portal" :logo="pub?.logoUrl" />
      <MenuButton id="portal-account" from-content :label="t('portal.nav.account')" :items="account" button-class="btn btn-ghost gap-2 px-1.5 pointer-coarse:min-h-11 pointer-coarse:min-w-11" @pick="pick">
        <!-- In the preview of a portal nobody can come into, there is nobody to show. -->
        <span v-if="reader === null" class="badge badge-ghost">{{ t('portalTeam.preview.sampleShort') }}</span>
        <template v-else><AvatarDot :name="reader" size="md" /><span class="max-sm:sr-only text-sm font-bold max-w-40 truncate">{{ reader?.split(' ')[0] }}</span></template>
        <span class="sr-only">, {{ t('portal.nav.account') }}</span>
      </MenuButton>
    </header>
    <main id="main" :aria-label="framed" class="flex-1 w-full" :class="bare ? 'flex flex-col' : 'px-4 py-5 sm:px-7 sm:py-8 max-w-[71rem] mx-auto'">
      <slot />
    </main>
    <footer v-if="pub?.hasLegal && !bare" class="p-4 text-center text-meta muted"><NuxtLink to="/legal" class="link">{{ t('legal.link') }}</NuxtLink></footer>
    <nav v-if="tabs.length && !bare" class="sm:hidden sticky bottom-0 z-10 grid grid-cols-3 bg-(--chrome) border-t border-(--edge) px-2 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))]" :aria-label="t('portal.nav.label')">
      <NuxtLink v-for="tab in tabs" :key="tab.to" :to="tab.to" class="flex flex-col items-center gap-0.5 min-h-11 py-1.5 rounded-field border text-meta font-semibold" :class="tab.current ? 'border-(--edge) bg-base-200' : 'border-transparent muted'" :aria-current="tab.current ? 'page' : undefined">
        <span class="relative"><AppIcon :name="tab.icon" :size="21" /><PortalUnread v-if="tab.unreadOf" :key="tab.unreadOf" :project-id="tab.unreadOf" class="absolute -top-1.5 left-3.5" /></span>{{ tab.label }}
      </NuxtLink>
    </nav>
    <ToastStack />
    <ConfirmDialog />
  </div>
</template>

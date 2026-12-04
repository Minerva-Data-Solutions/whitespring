<script setup lang="ts">
import { APP_SURFACE } from '#shared/utils/installed-app'

const settings = useSettings()
const { data: pub } = await usePublicSettings()
// The product's own site shows Whitespring's landing, not this installation: its name, its icon, nothing to install.
const product = useSite().value === 'product'
// Where the service worker is registered (`PWA_WORKER`): read once here, used by plugins/sw.client.ts after load. On
// the product's site there is none (`off` also removes one left there from when it was the installation's address).
usePwaWorker().mode.value = product ? 'off' : pub.value?.pwaWorker ?? 'off'
const brand = computed(() => (product ? 'Whitespring' : settings.value?.brandName ?? pub.value?.brandName ?? 'Whitespring'))
const color = computed(() => (product ? '#4d5575' : settings.value?.primaryColor ?? pub.value?.primaryColor ?? '#4d5575'))
useHead({
  titleTemplate: (t?: string) => (t ? `${t} · ${brand.value}` : brand.value),
  // Button text on the brand colour is chosen for contrast: an orange or yellow brand gets dark text (A19).
  style: [{ key: 'brand', textContent: () => { const c = /^#[0-9a-fA-F]{6}$/.test(color.value) ? color.value : '#4d5575'; return `:root{--brand:${c};--brand-content:${readableOn(c)}}` } }],
  // The installed app (installable-app OR-1): one manifest for everyone; the same icon is the tab's favicon and the
  // iOS home-screen icon; the window takes the surface tone of each theme.
  link: () => (product
    ? [{ key: 'icon', rel: 'icon', type: 'image/png', sizes: '192x192', href: '/icons/icon-192.png' }]
    : [
        { key: 'manifest', rel: 'manifest', href: '/manifest.webmanifest' },
        { key: 'icon', rel: 'icon', type: 'image/png', sizes: '192x192', href: pub.value?.appIcons.png192 ?? '/icons/icon-192.png' },
        { key: 'apple-touch-icon', rel: 'apple-touch-icon', href: pub.value?.appIcons.png180 ?? '/icons/apple-touch-icon.png' },
      ]),
  meta: () => [
    // No `key` here: the head manager tells the two apart by `media`, and a key would duplicate them on hydration.
    { name: 'theme-color', media: '(prefers-color-scheme: light)', content: APP_SURFACE.light },
    { name: 'theme-color', media: '(prefers-color-scheme: dark)', content: APP_SURFACE.dark },
    { name: 'apple-mobile-web-app-title', content: settings.value ? settings.value.appShortName || brand.value : pub.value?.appShortName ?? brand.value },
  ],
})
</script>

<template>
  <NuxtLoadingIndicator color="var(--color-primary)" :height="3" />
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>

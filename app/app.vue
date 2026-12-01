<script setup lang="ts">
const settings = useSettings()
const { data: pub } = await useFetch('/api/v1/settings/public')
// Where the service worker is registered (`PWA_WORKER`): read once here, used by plugins/sw.client.ts after load.
usePwaWorker().mode.value = pub.value?.pwaWorker ?? 'off'
const brand = computed(() => settings.value?.brandName ?? pub.value?.brandName ?? 'Whitespring')
const color = computed(() => settings.value?.primaryColor ?? pub.value?.primaryColor ?? '#4d5575')
useHead({
  titleTemplate: (t?: string) => (t ? `${t} · ${brand.value}` : brand.value),
  // Button text on the brand colour is chosen for contrast: an orange or yellow brand gets dark text (A19).
  style: [{ key: 'brand', textContent: () => { const c = /^#[0-9a-fA-F]{6}$/.test(color.value) ? color.value : '#4d5575'; return `:root{--brand:${c};--brand-content:${readableOn(c)}}` } }],
})
</script>

<template>
  <NuxtLoadingIndicator color="var(--color-primary)" :height="3" />
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>

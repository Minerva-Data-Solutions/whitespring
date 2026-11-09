<script setup lang="ts">
const settings = useSettings()
const { data: pub } = await useFetch('/api/v1/settings/public')
const brand = computed(() => settings.value?.brandName ?? pub.value?.brandName ?? 'Whitespring')
const color = computed(() => settings.value?.primaryColor ?? pub.value?.primaryColor ?? '#4d5575')
useHead({
  titleTemplate: (t?: string) => (t ? `${t} · ${brand.value}` : brand.value),
  style: [{ key: 'brand', textContent: () => `:root{--brand:${/^#[0-9a-fA-F]{6}$/.test(color.value) ? color.value : '#4d5575'}}` }],
})
</script>

<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>

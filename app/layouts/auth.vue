<script setup lang="ts">
const { data: pub } = await useFetch('/api/v1/settings/public')
</script>

<template>
  <main class="min-h-screen bg-base-200 flex items-center justify-center p-4">
    <div class="card bg-base-100 w-full max-w-md border border-base-300">
      <div class="card-body gap-4">
        <div class="flex items-center gap-3">
          <img v-if="pub?.logoUrl" :src="pub.logoUrl" alt="" class="h-8 w-auto">
          <span class="text-xl font-semibold">{{ pub?.brandName ?? 'Whitespring' }}</span>
        </div>
        <slot />
        <NuxtLink v-if="pub?.hasLegal" to="/legal" class="link text-xs opacity-70 self-start">{{ $t('legal.link') }}</NuxtLink>
      </div>
    </div>
  </main>
</template>

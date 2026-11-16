<script setup lang="ts">
const { data: pub } = await useFetch('/api/v1/settings/public')
</script>

<template>
  <main class="min-h-screen bg-base-200 flex items-center justify-center p-4">
    <div class="card raised bg-base-100 w-full max-w-md">
      <div class="card-body gap-5 sm:!p-8">
        <div class="flex items-center gap-2.5 font-extrabold text-lg tracking-tight">
          <img v-if="pub?.logoUrl" :src="pub.logoUrl" alt="" class="h-8 w-auto">
          <BrandMark v-else class="size-8" />
          <span>{{ pub?.brandName ?? 'Whitespring' }}</span>
        </div>
        <slot />
        <NuxtLink v-if="pub?.hasLegal" to="/legal" class="link text-meta muted self-start">{{ $t('legal.link') }}</NuxtLink>
      </div>
    </div>
  </main>
</template>

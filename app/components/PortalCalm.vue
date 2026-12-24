<script setup lang="ts">
// Nothing waits for the client, said plainly (client-portal B36): and, on a project, what the team is doing instead.
defineProps<{ preparing?: { title: string, number: number } }>()
const { t } = useI18n()
</script>

<template>
  <section class="flex items-center gap-4 rounded-box border-[1.5px] border-(--edge) bg-[color-mix(in_oklab,var(--tone-sage)_45%,var(--color-base-100))] px-4 py-4 sm:px-6" aria-labelledby="h-calm">
    <span class="size-10 shrink-0 grid place-items-center rounded-full border border-(--edge) bg-(--tone-sage)" aria-hidden="true"><AppIcon name="check" :size="22" /></span>
    <div class="min-w-0 [overflow-wrap:anywhere]">
      <h2 id="h-calm" class="section-title">{{ t('portal.home.calm') }}</h2>
      <p>{{ preparing ? t('portal.home.calmPreparing', { n: preparing.number, title: preparing.title }) : t('portal.home.calmText') }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
// The first thing a sent or issued document says, before its detail: the total, then what to know to act on it (what
// is pending, the due date, whether and how it was sent). On a phone it comes right after the header, so the total is
// on the first screen. States carry words (and an icon when they call for attention), never colour alone.
export interface SummaryItem { label: string, value: string, note?: string, attention?: boolean, to?: string }
defineProps<{ total: string, items: SummaryItem[], footnote?: string }>()
const { t } = useI18n()
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="h-doc-summary">
    <div class="card-body gap-3 py-4 sm:py-5">
      <h2 id="h-doc-summary" class="sr-only">{{ t('accounting.document.summary') }}</h2>
      <dl class="flex flex-wrap gap-x-8 gap-y-3">
        <div class="min-w-32">
          <dt class="text-meta muted">{{ t('accounting.document.total') }}</dt>
          <dd class="text-2xl font-bold num leading-tight mt-0.5">{{ total }}</dd>
        </div>
        <div v-for="it in items" :key="it.label" class="min-w-28 max-w-full">
          <dt class="text-meta muted">{{ it.label }}</dt>
          <dd class="font-semibold mt-1 inline-flex items-center gap-1.5">
            <AppIcon v-if="it.attention" name="warn" :size="16" />
            <NuxtLink v-if="it.to" :to="it.to" class="link">{{ it.value }}</NuxtLink>
            <template v-else>{{ it.value }}</template>
          </dd>
          <dd v-if="it.note" class="text-meta muted max-w-64">{{ it.note }}</dd>
        </div>
      </dl>
      <p v-if="footnote" class="text-meta muted">{{ footnote }}</p>
    </div>
  </section>
</template>

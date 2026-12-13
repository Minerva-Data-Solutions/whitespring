<script setup lang="ts">
import type { RecurringPreview } from '~/utils/recurring-invoices'

defineProps<{ preview: RecurringPreview }>()
const { t, locale } = useI18n()
const { day, money } = useFormat()
</script>

<template>
  <ol class="flex flex-col gap-3 text-sm">
    <li v-for="(p, i) in preview.upcoming" :key="p.startOn" class="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3">
      <span class="task-step-n mt-0.5" :class="!i && 'bg-[var(--tone-sage)]'" aria-hidden="true">{{ i + 1 }}</span>
      <div>
        <div class="flex flex-wrap justify-between gap-x-3 gap-y-1 font-semibold">
          <span><span class="sr-only">{{ t('recurringInvoices.planned') }} </span>{{ day(p.issueOn) }}</span>
          <span class="num">{{ money(p.amount, preview.currency) }}</span>
        </div>
        <span class="text-meta muted">{{ formatDayRange(p.startOn, p.endOn, locale) }}</span>
      </div>
    </li>
  </ol>
</template>

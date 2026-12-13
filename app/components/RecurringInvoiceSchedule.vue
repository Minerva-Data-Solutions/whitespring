<script setup lang="ts">
import type { RecurringInvoice, RecurringPreview } from '~/utils/recurring-invoices'

const props = defineProps<{ preview: RecurringPreview | RecurringInvoice, current?: boolean, compact?: boolean }>()
const r = computed(() => 'nextMode' in props.preview ? props.preview : null)
const effect = computed(() => r.value ? r.value.nextMode ?? 'paused' : 'draft')
const taxLabel = useRecurringTaxLabel(() => props.preview)
const { t, locale } = useI18n()
const { day, money } = useFormat()
</script>

<template>
  <ol class="flex flex-col text-sm">
    <li v-for="(p, i) in preview.upcoming" :key="p.startOn" class="relative px-3" :class="!i ? 'rounded-field bg-base-100 py-2.5' : compact ? 'py-1.5' : 'py-2.5'">
      <div v-if="!i" class="mb-2 flex flex-wrap items-center gap-1.5 text-meta font-semibold">
        <span v-if="current">{{ t('recurringInvoices.currentEffect') }}</span>
        <span class="rounded-full border border-(--edge) px-2 py-0.5" :class="effect === 'paused' ? 'bg-[var(--tone-sand)]' : 'bg-[var(--tone-sage)]'">
          {{ t(`recurringInvoices.effect.${effect}`) }}
        </span>
      </div>
      <div class="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5" :class="i ? 'font-semibold' : 'font-bold text-base'">
        <time :datetime="p.issueOn"><span class="sr-only">{{ t('recurringInvoices.planned') }} </span>{{ day(p.issueOn) }}</time>
        <span class="num">{{ money(p.amount, preview.currency) }}</span>
      </div>
      <div class="text-meta muted flex items-start gap-1.5 mt-0.5" :class="compact && i > 0 && 'sr-only'">
        <AppIcon name="week" :size="14" class="shrink-0 mt-0.5" />
        <span><span class="sr-only">{{ t('recurringInvoices.servicePeriod') }} </span>{{ formatDayRange(p.startOn, p.endOn, locale) }}</span>
      </div>
      <template v-if="!i && r">
        <div v-if="r.extra" class="flex flex-col gap-1 mt-3 pt-2 border-t border-(--line)">
          <div class="flex flex-wrap items-baseline justify-between gap-x-2">
            <span class="[overflow-wrap:anywhere]">{{ t('recurringInvoices.extraAmountLabel') }} · {{ r.extra.description }}</span>
            <span class="num font-semibold">+{{ money(r.extra.amount, r.currency) }}</span>
          </div>
          <div v-if="r.nextNetTotal" class="flex flex-wrap items-baseline justify-between gap-x-2 font-bold">
            <span>{{ t('recurringInvoices.nextNetTotal') }}</span>
            <span class="num text-base">{{ money(r.nextNetTotal, r.currency) }}</span>
          </div>
        </div>
        <p v-if="r.nextReview" class="text-meta muted mt-1">{{ t(r.extra ? 'recurringInvoices.extraReason' : 'recurringInvoices.lateReason') }}</p>
      </template>
      <p v-else-if="!i" class="text-meta mt-1 font-medium break-words">
        {{ t('accounting.document.tax') }} · {{ taxLabel }}
      </p>
      <span v-if="i && i + 1 < preview.upcoming.length" class="absolute bottom-0 inset-x-3 border-b border-(--line)" aria-hidden="true" />
    </li>
  </ol>
</template>

<script setup lang="ts">
// Today's status on the accounting home, right under the result (UI review round 2): one compact line per side —
// «Pendent de cobrar 11.353,65 € · Vençut 6.569,00 €» and «Pendent de pagar … · Vençut …» —, each part a link to the
// list it adds up (the same filters as the cards of «Situació d'avui», where the detail is). Overdue is said with the
// word and an icon, never only the colour; nothing overdue is said too («Cap import vençut»). Payables carry their
// currency when it is not the page's (expenses are always in the company's). Every amount is the server's.
import type { Outstanding } from '~/utils/dashboard'

const props = defineProps<{
  receivables: Outstanding
  payables: Outstanding
  currency: string
  links: { pendingCollect: string, overdueCollect: string, pendingPay: string, overduePay: string }
}>()
const { t } = useI18n()
const { money } = useFormat()
const sides = computed(() => [
  { key: 'collect', data: props.receivables, pending: props.links.pendingCollect, overdue: props.links.overdueCollect },
  { key: 'pay', data: props.payables, pending: props.links.pendingPay, overdue: props.links.overduePay },
] as const)
const label = (key: 'collect' | 'pay', data: Outstanding) => `${t(`accounting.dashboard.status.${key}`)}${data.currency !== props.currency ? ` · ${data.currency}` : ''}`
</script>

<template>
  <div class="flex flex-col gap-1.5 lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-8 text-sm">
    <p class="text-meta font-semibold muted">{{ t('accounting.dashboard.status.today') }}</p>
    <p v-for="s in sides" :key="s.key" class="flex flex-wrap items-center gap-x-2 gap-y-0.5">
      <template v-if="s.data.count">
        <NuxtLink :to="s.pending" class="slink">{{ label(s.key, s.data) }} <span class="num font-bold">{{ money(s.data.total, s.data.currency) }}</span></NuxtLink>
        <span aria-hidden="true" class="muted hidden sm:inline">·</span>
        <NuxtLink v-if="s.data.overdueCount" :to="s.overdue" class="slink text-[var(--late)] inline-flex items-center gap-1">
          <AppIcon name="warn" :size="14" class="shrink-0" />{{ t('accounting.dashboard.status.overdue') }} <span class="num font-bold">{{ money(s.data.overdue, s.data.currency) }}</span>
        </NuxtLink>
        <span v-else class="muted inline-flex items-center gap-1"><AppIcon name="check" :size="14" class="shrink-0" />{{ t('accounting.dashboard.status.noneOverdue') }}</span>
      </template>
      <span v-else class="muted inline-flex items-center gap-1"><AppIcon name="check" :size="14" class="shrink-0" />{{ t(`accounting.dashboard.status.${s.key}None`) }}</span>
    </p>
  </div>
</template>

<style scoped>
.slink { border-radius: var(--radius-field); text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 3px; text-decoration-color: color-mix(in oklab, currentColor 40%, transparent); }
.slink:hover { text-decoration-color: currentColor; }
.slink:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
</style>

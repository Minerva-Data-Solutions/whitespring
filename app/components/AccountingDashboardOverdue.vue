<script setup lang="ts">
// «Vençut» on the accounting home (UI review round 1): what is past its due date today, to collect and to pay — the
// first thing to act on, right after the result. Each side says the amount, how many documents and opens the list
// filtered the same way (the lists' «overdue» filters give the same documents); nothing overdue is said in words with a
// check, never as an empty space. Hatched rose marks overdue everywhere on the page, always with the word and the icon.
import type { Dashboard, Outstanding } from '~/utils/dashboard'

defineProps<{ receivables: Outstanding, payables: Dashboard['payables'], collectTo: string, payTo: string }>()
const { t } = useI18n()
const { money } = useFormat()
const uid = useId()
</script>

<template>
  <section class="card bg-base-100" :aria-labelledby="`${uid}-h`">
    <div class="card-body gap-3 [&_p]:grow-0">
      <h3 :id="`${uid}-h`" class="text-sm font-semibold flex items-center gap-2"><span class="chart-key-bar owed-late" aria-hidden="true" />{{ t('accounting.dashboard.overdue.title') }}</h3>
      <div class="grid gap-4 sm:grid-cols-2 sm:gap-6">
        <div v-for="side in ([
          { key: 'collect', data: receivables, to: collectTo },
          { key: 'pay', data: payables, to: payTo },
        ] as const)" :key="side.key" class="flex flex-col gap-1 min-w-0"
        >
          <template v-if="side.data.overdueCount">
            <AccountingDashboardFigureLink :to="side.to" :value="money(side.data.overdue, side.data.currency)" :cue="t(`accounting.dashboard.overdue.${side.key}.see`)" class="text-[var(--late)]" />
            <p class="text-sm flex items-start gap-1.5">
              <AppIcon name="warn" :size="14" class="mt-0.5 shrink-0 text-[var(--late)]" />
              <span>{{ t(`accounting.dashboard.overdue.${side.key}.text`, { n: side.data.overdueCount }, side.data.overdueCount) }}</span>
            </p>
          </template>
          <p v-else class="flex items-center gap-2 text-sm py-1">
            <span class="grid place-items-center size-6 shrink-0 rounded-full border-[1.5px] border-base-content bg-[var(--tone-sage)]" aria-hidden="true"><AppIcon name="check" :size="12" /></span>
            {{ t(`accounting.dashboard.overdue.${side.key}.none`) }}
          </p>
        </div>
      </div>
    </div>
  </section>
</template>

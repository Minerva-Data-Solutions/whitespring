<script setup lang="ts">
// A service at a glance (v0.37.0, offer-to-project 06): its phases as a strip in their tones, always with their names,
// and the payment plan in words («50 % en guanyar · 50 % en acabar Impartició»). Colour is never the only signal.
export interface StripPhase { key: string, title: string, tone: string | null }
export interface StripPayment { label: string, percent: string, moment: string, milestoneKey: string | null }
const props = defineProps<{ phases: StripPhase[], payments?: StripPayment[], small?: boolean }>()
const { t } = useI18n()
const titleOf = (key: string | null) => props.phases.find(p => p.key === key)?.title ?? ''
const pct = (p: string) => `${Number(p).toLocaleString('ca', { maximumFractionDigits: 2 })} %`
const when = (p: StripPayment) => (p.moment === 'phase_end' ? t('offer.moment.phase_end', { phase: titleOf(p.milestoneKey) }) : t(`offer.moment.${p.moment}`))
const plan = computed(() => (props.payments ?? []).map(p => `${pct(p.percent)} ${when(p)}`).join(' · '))
</script>

<template>
  <div class="flex flex-col gap-1.5 min-w-0">
    <ol v-if="phases.length" class="flex gap-1 min-w-0" :aria-label="t('offer.phases')">
      <li v-for="(ph, i) in phases" :key="ph.key" class="flex-1 min-w-0 rounded-[var(--r-sel,0.375rem)] border-[1.5px] border-(--edge) px-1.5 truncate font-semibold" :class="small ? 'text-[0.6875rem] leading-5' : 'text-xs leading-6'" :style="{ background: `var(--tone-${toneAt(ph.tone, i)})` }" :title="ph.title">{{ ph.title }}</li>
    </ol>
    <p v-else class="text-meta muted">{{ t('offer.noPhases') }}</p>
    <p v-if="plan" class="text-meta muted flex items-center gap-1.5"><AppIcon name="invoice" :size="14" /><span class="sr-only">{{ t('offer.paymentPlan') }}:</span>{{ plan }}</p>
  </div>
</template>

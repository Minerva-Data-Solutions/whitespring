<script setup lang="ts">
// A project's payment plan (v0.37.0, offer-to-project 05): the team sees each share, when it is due (on winning, at the
// end of a phase, at the end, on a date) and whether it was received; with the accounting flag also its state («A punt
// per facturar»), the amount of the quote milestone and its invoice. A 100 % bar split by share, tinted by its phase.
export interface ProjectPayment {
  id: string, label: string, percent: string, moment: string, milestoneId: string | null, dueDate: string | null, received: boolean
  status?: 'pending' | 'ready', amount?: string | null, currency?: string | null, quoteId?: string | null
  invoice?: { id: string, number: string | null, status: string, paid: boolean } | null
}
const props = defineProps<{ payments: ProjectPayment[], phases: { id: string, title: string, tone: string | null }[] }>()
const { t, locale } = useI18n()
const phaseOf = (p: ProjectPayment) => props.phases.findIndex(ph => ph.id === p.milestoneId)
const tone = (p: ProjectPayment) => { const i = phaseOf(p); return i < 0 ? null : toneAt(props.phases[i]!.tone, i) }
const pct = (p: string) => `${Number(p).toLocaleString('ca', { maximumFractionDigits: 2 })} %`
const when = (p: ProjectPayment) => (p.moment === 'phase_end' ? t('offer.moment.phase_end', { phase: props.phases[phaseOf(p)]?.title ?? '' }) : p.moment === 'date' && p.dueDate ? t('projectChain.onDate', { date: p.dueDate }) : t(`offer.moment.${p.moment}`))
const state = (p: ProjectPayment) => (p.received ? 'received' : p.status ?? null)
</script>

<template>
  <section class="flex flex-col gap-3" aria-labelledby="h-payments">
    <h2 id="h-payments" class="font-bold">{{ t('projectChain.payments') }}</h2>
    <div class="flex gap-[3px] min-h-10" aria-hidden="true">
      <span v-for="p in payments" :key="p.id" class="rounded-[var(--r-sel,0.375rem)] border-[1.5px] border-(--edge) px-2 py-1 text-xs leading-tight overflow-hidden" :style="{ flex: `${Number(p.percent)} 1 0`, background: p.received ? 'var(--tone-sage)' : tone(p) ? `var(--tone-${tone(p)})` : 'var(--color-base-100)' }">
        <b class="block text-sm">{{ pct(p.percent) }}</b>{{ p.label }}
      </span>
    </div>
    <ul class="rows text-sm">
      <li v-for="p in payments" :id="`payment-${p.id}`" :key="p.id" class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span class="font-semibold">{{ p.label }}</span>
        <span class="num">{{ pct(p.percent) }}</span>
        <span class="muted">{{ when(p) }}</span>
        <span v-if="state(p)" class="badge badge-sm" :class="state(p) === 'received' ? 'badge-success' : state(p) === 'ready' ? 'badge-warning' : 'badge-ghost'">{{ t(`projectChain.paymentState.${state(p)}`) }}</span>
        <span v-if="p.amount && p.currency" class="num">{{ formatMoney(p.amount, p.currency, locale) }}</span>
        <NuxtLink v-if="p.invoice" :to="`/accounting/invoices/${p.invoice.id}`" class="link">{{ p.invoice.number ?? t('projectChain.invoiceDraft') }}</NuxtLink>
        <NuxtLink v-else-if="p.status === 'ready' && p.quoteId" :to="`/accounting/quotes/${p.quoteId}`" class="link">{{ t('projectChain.invoiceFromQuote') }}</NuxtLink>
      </li>
    </ul>
    <p v-if="!payments.length" class="text-sm muted">{{ t('projectChain.noPayments') }}</p>
  </section>
</template>

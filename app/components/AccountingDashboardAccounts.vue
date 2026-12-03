<script setup lang="ts">
// «Comptes» on the accounting home (treasury OR-5b): today's balance of every active account of the company, each in its
// own currency (nothing converted, so nothing is added up across them), with its kind in words and a link to its page.
// A balance below zero says so in words too. Without accounts it points to Configuració › Comptes; payments and paid
// expenses of the period with no account (they move no balance) are said under the list.
import type { Dashboard } from '~/utils/dashboard'
import type { IconName } from '~/utils/icons'

const props = defineProps<{ accounts: Dashboard['accounts'], unassigned: Dashboard['unassigned'] }>()
const { t } = useI18n()
const { money } = useFormat()
const uid = useId()
const icon: Record<Dashboard['accounts'][number]['kind'], IconName> = { bank: 'building', cash: 'wallet', card: 'money' }
const tone = { bank: 'var(--tone-sky)', cash: 'var(--tone-sage)', card: 'var(--tone-lilac)' } as const
const negative = (a: string) => a.trim().startsWith('-') && /[1-9]/.test(a)
const unassignedText = computed(() => {
  const parts = [
    props.unassigned.payments ? t('accounting.dashboard.accounts.unassignedPayments', { n: props.unassigned.payments }, props.unassigned.payments) : '',
    props.unassigned.expenses ? t('accounting.dashboard.accounts.unassignedExpenses', { n: props.unassigned.expenses }, props.unassigned.expenses) : '',
  ].filter(Boolean)
  if (!parts.length) return ''
  const list = parts.length === 2 ? t('accounting.dashboard.accounts.and', { a: parts[0], b: parts[1] }) : parts[0]!
  return t('accounting.dashboard.accounts.unassigned', { list })
})
</script>

<template>
  <section class="card bg-base-100 h-full" :aria-labelledby="`${uid}-h`">
    <div class="card-body gap-3 [&_p]:grow-0">
      <div class="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h2 :id="`${uid}-h`" class="section-title mr-auto">{{ t('accounting.dashboard.accounts.title') }}</h2>
        <NuxtLink v-if="accounts.length" to="/accounting/settings#cfg-banks" class="link link-hover text-sm">{{ t('accounting.dashboard.accounts.manage') }}</NuxtLink>
      </div>
      <template v-if="accounts.length">
        <p class="text-sm muted -mt-1">{{ t('accounting.dashboard.accounts.help') }}</p>
        <ul class="rows">
          <li v-for="a in accounts" :key="a.id" class="flex items-center gap-3 !py-2.5">
            <span class="grid place-items-center size-9 shrink-0 rounded-full border-[1.5px] border-base-content" :style="{ background: tone[a.kind] }" aria-hidden="true"><AppIcon :name="icon[a.kind]" :size="16" /></span>
            <div class="min-w-0 flex-1">
              <NuxtLink :to="`/accounting/accounts/${a.id}`" class="link link-hover font-semibold break-words">{{ a.name }}</NuxtLink>
              <p class="text-meta muted">{{ t(`accounting.accountKinds.${a.kind}`) }} · {{ a.currency }}</p>
            </div>
            <div class="text-right shrink-0">
              <p class="num font-semibold" :class="negative(a.balance) ? 'text-[var(--late)]' : ''">{{ money(a.balance, a.currency) }}</p>
              <p v-if="negative(a.balance)" class="text-meta text-[var(--late)]">{{ t('accounting.dashboard.accounts.negative') }}</p>
            </div>
          </li>
        </ul>
      </template>
      <div v-else class="flex flex-col items-start gap-2 py-2">
        <p class="font-semibold">{{ t('accounting.dashboard.accounts.none') }}</p>
        <p class="text-sm muted">{{ t('accounting.dashboard.accounts.noneText') }}</p>
        <NuxtLink to="/accounting/settings#cfg-banks" class="btn btn-sm mt-1">{{ t('accounting.dashboard.accounts.add') }}</NuxtLink>
      </div>
      <p v-if="unassignedText" class="text-meta muted flex items-start gap-1.5 mt-auto"><AppIcon name="help" :size="14" class="mt-0.5 shrink-0" />{{ unassignedText }}</p>
    </div>
  </section>
</template>

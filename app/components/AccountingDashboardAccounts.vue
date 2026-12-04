<script setup lang="ts">
// «Comptes» on the accounting home (treasury OR-5b, UI review round 1): today's balance of every active account of the
// company, each in its own currency (nothing converted, so nothing is added up across them; the title says «totes les
// monedes» when they are not all the page's), as tiles that open the account's page. A balance below zero says so in
// words too. «Gestiona els comptes» (Configuració › Comptes) is a visible button. Without accounts it points there;
// payments and paid expenses of the period with no account (they move no balance) are said under the tiles.
import type { Dashboard } from '~/utils/dashboard'
import type { IconName } from '~/utils/icons'

const props = defineProps<{ accounts: Dashboard['accounts'], unassigned: Dashboard['unassigned'], currency: string }>()
const { t } = useI18n()
const { money } = useFormat()
const uid = useId()
const icon: Record<Dashboard['accounts'][number]['kind'], IconName> = { bank: 'building', cash: 'wallet', card: 'money' }
const tone = { bank: 'var(--tone-sky)', cash: 'var(--tone-sage)', card: 'var(--tone-lilac)' } as const
const negative = (a: string) => a.trim().startsWith('-') && /[1-9]/.test(a)
const mixed = computed(() => props.accounts.some(a => a.currency !== props.currency))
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
  <section class="card bg-base-100" :aria-labelledby="`${uid}-h`">
    <div class="card-body gap-3 [&_p]:grow-0">
      <div class="flex flex-wrap items-start gap-x-3 gap-y-2">
        <div class="mr-auto">
          <h3 :id="`${uid}-h`" class="section-title">{{ t('accounting.dashboard.accounts.title') }}<span v-if="mixed" class="muted font-semibold"> · {{ t('accounting.dashboard.accounts.allCurrencies') }}</span></h3>
          <p v-if="accounts.length" class="text-sm muted mt-0.5">{{ t('accounting.dashboard.accounts.help') }}</p>
        </div>
        <NuxtLink v-if="accounts.length" to="/accounting/settings#cfg-banks" class="btn btn-sm gap-2"><AppIcon name="settings" :size="16" />{{ t('accounting.dashboard.accounts.manage') }}</NuxtLink>
      </div>
      <ul v-if="accounts.length" class="grid gap-2 sm:gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        <li v-for="a in accounts" :key="a.id">
          <NuxtLink :to="`/accounting/accounts/${a.id}`" class="acct group">
            <span class="flex items-center gap-2.5 min-w-0">
              <span class="grid place-items-center size-8 shrink-0 rounded-full border-[1.5px] border-base-content" :style="{ background: tone[a.kind] }" aria-hidden="true"><AppIcon :name="icon[a.kind]" :size="14" /></span>
              <span class="min-w-0">
                <span class="block font-semibold break-words group-hover:underline underline-offset-2">{{ a.name }}</span>
                <span class="block text-meta muted">{{ t(`accounting.accountKinds.${a.kind}`) }} · {{ a.currency }}</span>
              </span>
            </span>
            <span class="flex flex-col items-end sm:flex-row sm:flex-wrap sm:items-baseline sm:justify-between gap-x-2 sm:mt-2 shrink-0">
              <span class="num text-base sm:text-lg font-bold whitespace-nowrap" :class="negative(a.balance) ? 'text-[var(--late)]' : ''">{{ money(a.balance, a.currency) }}</span>
              <span v-if="negative(a.balance)" class="text-meta font-semibold text-[var(--late)] inline-flex items-center gap-1 whitespace-nowrap"><AppIcon name="warn" :size="12" />{{ t('accounting.dashboard.accounts.negative') }}</span>
            </span>
          </NuxtLink>
        </li>
      </ul>
      <div v-else class="flex flex-col items-start gap-2">
        <p class="font-semibold">{{ t('accounting.dashboard.accounts.none') }}</p>
        <p class="text-sm muted">{{ t('accounting.dashboard.accounts.noneText') }}</p>
        <NuxtLink to="/accounting/settings#cfg-banks" class="btn btn-sm mt-1">{{ t('accounting.dashboard.accounts.add') }}</NuxtLink>
      </div>
      <p v-if="unassignedText" class="text-meta muted flex items-start gap-1.5"><AppIcon name="help" :size="14" class="mt-0.5 shrink-0" />{{ unassignedText }}</p>
    </div>
  </section>
</template>

<style scoped>
/* On a phone each account is one row (name left, balance right); from `sm` a tile with the balance under the name. */
.acct { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; height: 100%; padding: 0.625rem 0.75rem; border: 1px solid var(--line); border-radius: var(--radius-box); }
@media (min-width: 640px) { .acct { flex-direction: column; align-items: stretch; justify-content: flex-start; gap: 0; padding: 0.75rem 0.875rem; } }
.acct:hover { background: var(--hover); border-color: var(--color-base-300); }
.acct:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
</style>

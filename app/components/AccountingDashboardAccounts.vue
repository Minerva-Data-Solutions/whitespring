<script setup lang="ts">
// «Comptes» on the accounting home (treasury OR-5b, UI review rounds 1 to 4): today's balance of every active account
// of the company, each in its own currency (nothing converted, so nothing is added up across them; the title says
// «totes les monedes» when they are not all the page's), as compact rows — name, kind · currency, the balance on the
// right and a chevron — each one link to the account's movements (its accessible name says so). No cards inside the
// card (round 4). In the server's order (round 5: the default account first, then those below zero, then the largest
// balances); the first three show, and «Mostra'n 6 més» (a disclosure button) the rest; an account below zero always
// shows, also folded, and says so in words. «Configura els comptes» (Configuració › Comptes) is a visible button.
// Without accounts it points there; payments and paid expenses of the period with no account (they move no balance)
// are said under the list. A cell of a bigger card (`bare`) or a card of its own.
import type { Dashboard } from '~/utils/dashboard'
import type { IconName } from '~/utils/icons'

const props = defineProps<{ accounts: Dashboard['accounts'], unassigned: Dashboard['unassigned'], currency: string, bare?: boolean, headingLevel?: 2 | 3 }>()
const { t } = useI18n()
const { money } = useFormat()
const uid = useId()
const FIRST = 3
const all = ref(false)
const icon: Record<Dashboard['accounts'][number]['kind'], IconName> = { bank: 'building', cash: 'wallet', card: 'money' }
const tone = { bank: 'var(--tone-sky)', cash: 'var(--tone-sage)', card: 'var(--tone-lilac)' } as const
const negative = (a: string) => a.trim().startsWith('-') && /[1-9]/.test(a)
const mixed = computed(() => props.accounts.some(a => a.currency !== props.currency))
/** Folded: the first three and any account below zero. */
const shown = computed(() => (all.value ? props.accounts : props.accounts.filter((a, i) => i < FIRST || negative(a.balance))))
const folded = computed(() => props.accounts.length - props.accounts.filter((a, i) => i < FIRST || negative(a.balance)).length)
const unassignedText = computed(() => {
  const parts = [
    props.unassigned.payments ? t('accounting.dashboard.accounts.unassignedPayments', { n: props.unassigned.payments }, props.unassigned.payments) : '',
    props.unassigned.expenses ? t('accounting.dashboard.accounts.unassignedExpenses', { n: props.unassigned.expenses }, props.unassigned.expenses) : '',
  ].filter(Boolean)
  if (!parts.length) return ''
  const list = parts.length === 2 ? t('accounting.dashboard.accounts.and', { a: parts[0], b: parts[1] }) : parts[0]!
  // Its scope: the one currency they are in, or all of them (UI review round 6).
  const [only, ...more] = props.unassigned.currencies
  return only && !more.length ? t('accounting.dashboard.accounts.unassigned', { list, currency: only }) : t('accounting.dashboard.accounts.unassignedMixed', { list })
})
</script>

<template>
  <section :class="bare ? '' : 'card bg-base-100'" :aria-labelledby="`${uid}-h`">
    <div class="card-body gap-3 [&_p]:grow-0">
      <div class="flex flex-wrap items-start gap-x-3 gap-y-2">
        <div class="mr-auto">
          <component :is="`h${headingLevel ?? 3}`" :id="`${uid}-h`" class="section-title">{{ t('accounting.dashboard.accounts.title') }}<span v-if="mixed" class="muted font-semibold"> · {{ t('accounting.dashboard.accounts.allCurrencies') }}</span></component>
          <p v-if="accounts.length" class="text-sm muted mt-0.5 max-md:hidden">{{ t('accounting.dashboard.accounts.help') }}</p>
        </div>
        <NuxtLink v-if="accounts.length" to="/accounting/settings#cfg-banks" class="btn btn-sm gap-2 max-w-full h-auto min-h-8 whitespace-normal"><AppIcon name="settings" :size="16" />{{ t('accounting.dashboard.accounts.configure') }}</NuxtLink>
      </div>
      <ul v-if="accounts.length" :id="`${uid}-list`" class="acct-list">
        <li v-for="a in shown" :key="a.id">
          <NuxtLink :to="`/accounting/accounts/${a.id}`" class="acct group">
            <span class="grid place-items-center size-7 shrink-0 rounded-full border-[1.5px] border-base-content" :style="{ background: tone[a.kind] }" aria-hidden="true"><AppIcon :name="icon[a.kind]" :size="13" /></span>
            <span class="min-w-0 flex-1">
              <span class="block font-semibold break-words">{{ a.name }}</span>
              <span class="block text-meta muted">{{ t(`accounting.accountKinds.${a.kind}`) }} · {{ a.currency }}<span class="sr-only">. {{ t('accounting.dashboard.accounts.seeMovements') }}</span></span>
            </span>
            <span class="flex flex-col items-end shrink-0">
              <span class="num font-bold whitespace-nowrap" :class="negative(a.balance) ? 'text-[var(--late)]' : ''">{{ money(a.balance, a.currency) }}</span>
              <span v-if="negative(a.balance)" class="text-meta font-semibold text-[var(--late)] inline-flex items-center gap-1 whitespace-nowrap"><AppIcon name="warn" :size="12" />{{ t('accounting.dashboard.accounts.negative') }}</span>
            </span>
            <AppIcon name="right" :size="16" class="shrink-0 muted transition-transform motion-reduce:transition-none group-hover:translate-x-0.5" />
          </NuxtLink>
        </li>
      </ul>
      <button v-if="folded > 0 || all" type="button" class="btn btn-ghost btn-sm -ml-3 self-start" :aria-expanded="all" :aria-controls="`${uid}-list`" @click="all = !all">
        <AppIcon name="right" :size="14" class="transition-transform motion-reduce:transition-none" :class="{ 'rotate-90': all }" />
        {{ all ? t('accounting.dashboard.accounts.less') : t('accounting.dashboard.accounts.more', { n: folded }, folded) }}
      </button>
      <div v-if="!accounts.length" class="flex flex-col items-start gap-2">
        <p class="font-semibold">{{ t('accounting.dashboard.accounts.none') }}</p>
        <p class="text-sm muted">{{ t('accounting.dashboard.accounts.noneText') }}</p>
        <NuxtLink to="/accounting/settings#cfg-banks" class="btn btn-sm mt-1">{{ t('accounting.dashboard.accounts.configure') }}</NuxtLink>
      </div>
      <p v-if="unassignedText" class="text-meta muted flex items-start gap-1.5"><AppIcon name="help" :size="14" class="mt-0.5 shrink-0" />{{ unassignedText }}</p>
    </div>
  </section>
</template>

<style scoped>
/* Rows with a hairline between them (one column; two side by side on a wide screen). */
.acct-list { display: grid; grid-template-columns: minmax(0, 1fr); column-gap: 2.5rem; }
@media (min-width: 1024px) { .acct-list { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.acct-list > li { border-top: 1px solid var(--line); }
.acct { display: flex; align-items: center; gap: 0.625rem; padding: 0.625rem 0.375rem; margin-inline: -0.375rem; border-radius: var(--radius-field); }
.acct:hover { background: var(--hover); }
.acct:focus-visible { outline: 3px solid var(--focus); outline-offset: 0; }
</style>

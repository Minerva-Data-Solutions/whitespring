<script setup lang="ts">
// A treasury account (accounting-treasury OR-3): its name, kind and currency, today's balance and the opening balance
// with its date, and what does not count (before the opening date, another currency) said in words. Then its movements
// for a period (the last 90 days by default, or this month, a quarter, a year or any range of at most 366 days): date,
// what it was (a payment with its invoice, a paid expense, a transfer with the other account, an adjustment), the amount
// as an entry or an exit (in words and with its sign, not only by colour) and the balance after it, between the balance
// before the period and at its end. On a phone a list instead of the table (UI review round 3): the date, the description
// and its document full width, then one line «Import −268,50 € · Saldo 21.436,88 €», and the delete button apart at the
// end of the row. Everything is the server's: the page only shows it. «Transferència» and «Ajust»
// open TreasuryMovementDialog (not for an archived account); a transfer or an adjustment is deleted with a
// confirmation. «Exporta» downloads the same period as CSV. Only with the accounting flag.
import { groupedIban } from '~/utils/documents'
import { dayPeriod, type DayPreset } from '~/utils/periods'

interface Detail {
  id: string, legalEntityId: string, name: string, kind: 'bank' | 'cash' | 'card', iban: string | null, currency: string,
  openingBalance: string, openingDate: string, active: boolean, balance: string, beforeOpening: number, currencyMismatch: number
}
type MovementType = 'payment' | 'expense' | 'payroll' | 'distribution' | 'transfer_out' | 'transfer_in' | 'adjustment'
interface Movement {
  type: MovementType, id: string, date: string, amount: string, balance: string, concept: string | null,
  document: { kind: 'invoice' | 'expense' | 'payroll' | 'distribution', id: string, number: string | null } | null, counterAccount: { id: string, name: string } | null
}
interface Movements { from: string, to: string, balanceBefore: string, balanceAfter: string, movements: Movement[] }

const { t, locale } = useI18n()
const route = useRoute()
const me = useMe()
const toasts = useToasts()
const { day, money } = useFormat()
const { confirm } = useConfirm()
const tz = useTz()
if (!me.value?.canManageAccounting) throw createError({ statusCode: 404, statusMessage: 'not_found' })
const id = computed(() => String(route.params.id))
const moveDialog = ref<{ open: (kind: 'transfer' | 'adjustment', from?: HTMLElement) => Promise<void> }>()

// ---- the period (the same presets as the other exports, plus the last 90 days)
const PRESETS = ['last90', 'thisMonth', 'thisQuarter', 'lastQuarter', 'thisYear', 'lastYear', 'custom'] as const satisfies readonly DayPreset[]
const preset = ref<DayPreset>('last90')
const range = ref(dayPeriod('last90', todayInTz(tz.value)))
const rangeOk = computed(() => dayRangeOk(range.value.from, range.value.to))
const query = computed(() => (rangeOk.value ? { ...range.value } : null))

const [{ data: account, error, refresh }, { data: list, error: listError, refresh: refreshList, status: listStatus }] = await Promise.all([
  useRead<Detail>(() => `/api/v1/bank-accounts/${id.value}` as string),
  useRead<Movements>(() => `/api/v1/bank-accounts/${id.value}/movements` as string, {
    query: computed(() => query.value ?? {}), immediate: rangeOk.value, watch: false,
  }),
])
watch(query, (q) => { if (q) void refreshList() })
const exportHref = computed(() => (query.value ? `/api/v1/bank-accounts/${id.value}/movements/export?${new URLSearchParams(query.value)}` : ''))
const title = computed(() => account.value?.name ?? t('accounting.account.fallbackTitle'))
useHead({ title: () => title.value })

const m = (amount: string) => money(amount, account.value?.currency ?? 'EUR')
const unsigned = (amount: string) => m(amount.replace(/^-/, ''))
const manual = (mv: Movement) => mv.type === 'transfer_in' || mv.type === 'transfer_out' || mv.type === 'adjustment'
function typeLabel(mv: Movement) {
  return t(`accounting.account.types.${mv.type}`, { account: mv.counterAccount?.name ?? '' })
}
function documentLabel(d: NonNullable<Movement['document']>) {
  if (d.kind === 'invoice') return t('accounting.account.invoice', { number: d.number ?? '' })
  if (d.kind === 'payroll') return t('accounting.account.payroll', { month: d.number ? formatMonth(d.number, locale.value) : '' })
  if (d.kind === 'distribution') return t('accounting.account.distribution')
  return d.number ? t('accounting.account.expense', { number: d.number }) : t('accounting.account.expenseNoNumber')
}
/** «Esborra l'ajust del 4 de des.: Comissió» / «Esborra la transferència a Caixa de l'oficina del 15 d'oct.» (rounds 5
 *  and 6: a transfer names the other account). */
const other = (mv: Movement) => mv.counterAccount?.name ?? t('accounting.account.otherAccount')
const deleteLabel = (mv: Movement) => {
  const label = mv.type === 'adjustment'
    ? t('accounting.account.deleteAdjustmentLabel', { date: day(mv.date) })
    : t(mv.type === 'transfer_out' ? 'accounting.account.deleteTransferOutLabel' : 'accounting.account.deleteTransferInLabel', { account: other(mv), date: day(mv.date) })
  return mv.concept ? t('accounting.account.deleteLabelConcept', { label, concept: mv.concept }) : label
}
const DOCUMENT_PATHS = {
  invoice: (id: string) => `/accounting/invoices/${id}`,
  expense: (id: string) => `/accounting/expenses/${id}`,
  payroll: () => '/accounting/people?tab=payrolls',
  distribution: () => '/accounting/people?tab=distributions',
}
const documentPath = (d: NonNullable<Movement['document']>) => DOCUMENT_PATHS[d.kind](d.id)

async function reload() {
  await Promise.all([refresh(), query.value ? refreshList() : Promise.resolve()])
}

/** A transfer: from which account to which (this one is one of them). */
const flow = (mv: Movement) => {
  const here = account.value?.name ?? ''
  return mv.type === 'transfer_out' ? { from: here, to: other(mv) } : { from: other(mv), to: here }
}
/** What deleting it changes: a transfer, both accounts' balances (named); an adjustment, this account's (round 6). */
const confirmText = (mv: Movement) => (mv.type === 'adjustment'
  ? t('accounting.account.deleteAdjustment', { account: account.value?.name ?? '' })
  : t('accounting.account.deleteTransfer', flow(mv)))

const heading = ref<HTMLElement>()
async function remove(mv: Movement) {
  const ok = await confirm({
    title: t('accounting.account.deleteTitle'), danger: true, confirmLabel: t('accounting.account.delete'),
    text: confirmText(mv),
    rows: [
      { label: t('accounting.account.date'), value: day(mv.date) },
      ...(mv.type === 'adjustment' ? [] : [{ label: t('accounting.account.accounts'), value: t('accounting.account.accountsFlow', flow(mv)) }]),
      { label: t('accounting.account.movement'), value: [typeLabel(mv), mv.concept].filter(Boolean).join(' · ') },
      { label: t('accounting.account.amount'), value: `${t(mv.amount.startsWith('-') ? 'accounting.account.out' : 'accounting.account.in')} ${unsigned(mv.amount)}`, strong: true },
    ],
  })
  if (!ok) return
  try {
    await $fetch<unknown>(`/api/v1/treasury-movements/${mv.id}` as string, { method: 'DELETE' })
    toasts.success(t('accounting.account.deleted'))
    await reload()
    void nextTick(() => heading.value?.focus())
  }
  catch (e) { toasts.error(e) }
}

</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageError v-if="error" :error="error" :back="{ to: '/accounting', label: t('accounting.account.back') }" @retry="refresh()" />
    <template v-else-if="account">
      <PageHeader :title="account.name" :back="{ to: '/accounting', label: t('accounting.account.back') }">
        <span class="flex flex-wrap items-center gap-2">
          <span class="badge badge-sm badge-ghost">{{ t(`accounting.accountKinds.${account.kind}`) }}</span>
          <span>{{ account.currency }}</span>
          <span v-if="account.iban" class="font-mono text-meta break-all">{{ groupedIban(account.iban) }}</span>
          <span v-if="!account.active" class="badge badge-sm status-pill pstatus-archived">{{ t('accounting.archived') }}</span>
        </span>
        <template v-if="account.active" #actions>
          <button type="button" class="btn btn-sm gap-2" @click="moveDialog?.open('transfer', $event.currentTarget as HTMLElement)"><AppIcon name="swap" :size="16" />{{ t('accounting.account.transfer') }}</button>
          <button type="button" class="btn btn-sm gap-2" @click="moveDialog?.open('adjustment', $event.currentTarget as HTMLElement)"><AppIcon name="plus" :size="16" />{{ t('accounting.account.adjustment') }}</button>
        </template>
      </PageHeader>

      <div v-if="!account.active" role="status" class="alert">
        <AppIcon name="lock" :size="18" />
        <span>{{ t('accounting.account.archivedHelp') }}</span>
      </div>

      <section class="card bg-base-100" aria-labelledby="h-account-summary">
        <div class="card-body gap-3">
          <h2 id="h-account-summary" class="section-title">{{ t('accounting.account.summary') }}</h2>
          <dl class="grid grid-cols-2 gap-x-4 gap-y-2 text-sm max-w-xl">
            <div><dt class="text-meta muted">{{ t('accounting.account.balance') }}</dt><dd class="num text-lg font-semibold">{{ m(account.balance) }}</dd></div>
            <div><dt class="text-meta muted">{{ t('accounting.account.opening') }}</dt><dd class="num">{{ m(account.openingBalance) }} <span class="muted">{{ t('accounting.account.openingOn', { date: day(account.openingDate) }) }}</span></dd></div>
          </dl>
          <ul v-if="account.beforeOpening || account.currencyMismatch" class="text-sm flex flex-col gap-1">
            <li v-if="account.beforeOpening" class="flex items-start gap-2"><AppIcon name="warn" :size="16" class="mt-0.5 shrink-0" />{{ t('accounting.account.beforeOpening', account.beforeOpening) }}</li>
            <li v-if="account.currencyMismatch" class="flex items-start gap-2"><AppIcon name="warn" :size="16" class="mt-0.5 shrink-0" />{{ t('accounting.account.currencyMismatch', account.currencyMismatch) }}</li>
          </ul>
        </div>
      </section>

      <section class="card bg-base-100" aria-labelledby="h-account-movements">
        <div class="card-body gap-3">
          <div class="flex flex-wrap items-end gap-x-4 gap-y-2">
            <h2 id="h-account-movements" ref="heading" class="section-title flex-1 min-w-40" tabindex="-1">{{ t('accounting.account.movements') }}</h2>
            <ExportMenu v-if="exportHref" :label="t('accounting.account.export')" panel-class="sm:w-64">
              <a :href="exportHref" download class="btn btn-ghost btn-sm justify-start gap-2"><AppIcon name="download" :size="16" />{{ t('accounting.account.exportCsv') }}</a>
            </ExportMenu>
          </div>
          <DayRangeFields v-model:preset="preset" v-model:range="range" :presets="PRESETS" inline described-by="account-range" />
          <p v-if="!rangeOk" id="account-range" class="text-sm" role="status">{{ t('errors.invalid_date_range') }}</p>
          <LoadError v-else-if="listError" compact :text="t('accounting.account.loadFailed')" @retry="refreshList()" />
          <div v-else-if="list" class="relative overflow-x-auto" role="region" tabindex="0" :aria-label="t('accounting.account.caption', { name: account.name, from: day(list.from), to: day(list.to) })" :aria-busy="listStatus === 'pending' || undefined">
            <!-- a phone: one movement per row, its description full width, then «Import · Saldo» on one line; delete apart -->
            <ul class="sm:hidden flex flex-col text-sm">
              <li class="mv-edge muted"><span>{{ t('accounting.account.balanceBefore') }}</span><span class="num">{{ m(list.balanceBefore) }}</span></li>
              <li v-if="!list.movements.length" class="py-2.5 muted border-b border-[var(--line)]">{{ t('accounting.account.none') }}</li>
              <li v-for="mv in list.movements" :key="`${mv.type}:${mv.id}`" class="flex items-start gap-2 py-2.5 border-b border-[var(--line)]">
                <div class="flex-1 min-w-0 flex flex-col gap-0.5">
                  <span class="text-meta muted">{{ day(mv.date) }}</span>
                  <span class="font-medium break-words">{{ typeLabel(mv) }}</span>
                  <span v-if="mv.concept || mv.document" class="text-meta muted break-words">
                    <template v-if="mv.concept">{{ mv.concept }}</template>
                    <template v-if="mv.concept && mv.document"> · </template>
                    <NuxtLink v-if="mv.document" :to="documentPath(mv.document)" class="link">{{ documentLabel(mv.document) }}</NuxtLink>
                  </span>
                  <span class="text-meta mt-0.5 flex flex-wrap items-baseline gap-x-1">
                    <span class="muted">{{ t('accounting.account.amount') }}</span>
                    <span class="num font-semibold"><span class="sr-only">{{ t(mv.amount.startsWith('-') ? 'accounting.account.out' : 'accounting.account.in') }}&nbsp;</span><span aria-hidden="true">{{ mv.amount.startsWith('-') ? '−' : '+' }}</span>{{ unsigned(mv.amount) }}</span>
                    <span class="muted" aria-hidden="true">·</span>
                    <span class="muted">{{ t('accounting.account.balanceAfter') }}</span>
                    <span class="num">{{ m(mv.balance) }}</span>
                  </span>
                </div>
                <!-- a bounded 44 px button at the end of the row, beside the amount (UI review round 5) -->
                <button v-if="manual(mv)" type="button" class="btn btn-sm btn-square size-11 self-end shrink-0" :aria-label="deleteLabel(mv)" :title="t('accounting.account.delete')" @click="remove(mv)"><AppIcon name="trash" :size="16" /></button>
              </li>
              <li class="mv-edge font-semibold"><span>{{ t('accounting.account.balanceEnd') }}</span><span class="num">{{ m(list.balanceAfter) }}</span></li>
            </ul>
            <table class="max-sm:hidden w-full text-sm [&_td]:py-1.5 [&_th]:py-1.5 [&_td:not(:first-child)]:pl-3">
              <caption class="sr-only">{{ t('accounting.account.caption', { name: account.name, from: day(list.from), to: day(list.to) }) }}</caption>
              <thead>
                <tr class="text-meta muted border-b border-[var(--line)]">
                  <th scope="col" class="font-normal text-left whitespace-nowrap">{{ t('accounting.account.date') }}</th>
                  <th scope="col" class="font-normal text-left pl-3">{{ t('accounting.account.movement') }}</th>
                  <th scope="col" class="font-normal text-right pl-3">{{ t('accounting.account.amount') }}</th>
                  <th scope="col" class="font-normal text-right pl-3">{{ t('accounting.account.balanceAfter') }}</th>
                  <th scope="col" class="pl-3"><span class="sr-only">{{ t('accounting.account.actions') }}</span></th>
                </tr>
              </thead>
              <tbody>
                <tr class="border-b border-[var(--line)]">
                  <td />
                  <th scope="row" class="font-normal text-left muted pl-3">{{ t('accounting.account.balanceBefore') }}</th>
                  <td />
                  <td class="num text-right whitespace-nowrap">{{ m(list.balanceBefore) }}</td>
                  <td />
                </tr>
                <tr v-if="!list.movements.length">
                  <td colspan="5" class="muted">{{ t('accounting.account.none') }}</td>
                </tr>
                <tr v-for="mv in list.movements" :key="`${mv.type}:${mv.id}`" class="border-b border-[var(--line)] align-top">
                  <td class="whitespace-nowrap">{{ day(mv.date) }}</td>
                  <td class="min-w-40">
                    <div class="font-medium break-words">{{ typeLabel(mv) }}</div>
                    <div v-if="mv.concept || mv.document" class="text-meta muted break-words">
                      <template v-if="mv.concept">{{ mv.concept }}</template>
                      <template v-if="mv.concept && mv.document"> · </template>
                      <NuxtLink v-if="mv.document" :to="documentPath(mv.document)" class="link">{{ documentLabel(mv.document) }}</NuxtLink>
                    </div>
                  </td>
                  <td class="num text-right whitespace-nowrap">
                    <span class="sr-only">{{ t(mv.amount.startsWith('-') ? 'accounting.account.out' : 'accounting.account.in') }}</span>
                    <span aria-hidden="true">{{ mv.amount.startsWith('-') ? '−' : '+' }}</span>{{ unsigned(mv.amount) }}
                  </td>
                  <td class="num text-right whitespace-nowrap">{{ m(mv.balance) }}</td>
                  <td class="text-right">
                    <button v-if="manual(mv)" type="button" class="btn btn-sm gap-1.5" :aria-label="deleteLabel(mv)" @click="remove(mv)"><AppIcon name="trash" :size="14" />{{ t('accounting.account.delete') }}</button>
                  </td>
                </tr>
              </tbody>
              <tfoot>
                <tr>
                  <td />
                  <th scope="row" class="text-left pl-3">{{ t('accounting.account.balanceEnd') }}</th>
                  <td />
                  <td class="num text-right whitespace-nowrap font-semibold">{{ m(list.balanceAfter) }}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </section>

      <TreasuryMovementDialog ref="moveDialog" :account="account" @saved="reload" />
    </template>
  </div>
</template>

<style scoped>
/* The balances before and at the end of the period, on a phone: the words left, the amount right. */
.mv-edge { display: flex; justify-content: space-between; gap: 0.75rem; padding-block: 0.625rem; border-bottom: 1px solid var(--line); }
.mv-edge:last-child { border-bottom: 0; }
</style>

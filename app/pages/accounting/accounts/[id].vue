<script setup lang="ts">
// A treasury account (accounting-treasury OR-3): its name, kind and currency, today's balance and the opening balance
// with its date, and what does not count (before the opening date, another currency) said in words. Then its movements
// for a period (the last 90 days by default, or this month, a quarter, a year or any range of at most 366 days): date,
// what it was (a payment with its invoice, a paid expense, a transfer with the other account, an adjustment), the amount
// as an entry or an exit (in words and with its sign, not only by colour) and the balance after it, between the balance
// before the period and at its end. Everything is the server's: the page only shows it. «Transferència» and «Ajust»
// open TreasuryMovementDialog (not for an archived account); a transfer or an adjustment is deleted with a
// confirmation. «Exporta» downloads the same period as CSV. Only with the accounting flag.
import { groupedIban } from '~/utils/documents'

interface Detail {
  id: string, legalEntityId: string, name: string, kind: 'bank' | 'cash' | 'card', iban: string | null, currency: string,
  openingBalance: string, openingDate: string, active: boolean, balance: string, beforeOpening: number, currencyMismatch: number
}
type MovementType = 'payment' | 'expense' | 'transfer_out' | 'transfer_in' | 'adjustment'
interface Movement {
  type: MovementType, id: string, date: string, amount: string, balance: string, concept: string | null,
  document: { kind: 'invoice' | 'expense', id: string, number: string | null } | null, counterAccount: { id: string, name: string } | null
}
interface Movements { from: string, to: string, balanceBefore: string, balanceAfter: string, movements: Movement[] }

const { t } = useI18n()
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
const PRESETS = ['last90', 'thisMonth', 'thisQuarter', 'lastQuarter', 'thisYear', 'lastYear', 'custom'] as const
type Preset = typeof PRESETS[number]
const preset = ref<Preset>('last90')
const range = ref({ from: '', to: '' })
const pad = (n: number) => String(n).padStart(2, '0')
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
function presetRange(p: Exclude<Preset, 'custom'>, today: string) {
  const year = Number(today.slice(0, 4))
  const month = Number(today.slice(5, 7))
  if (p === 'last90') return { from: addDays(today, -89), to: today }
  if (p === 'thisMonth') return { from: `${year}-${pad(month)}-01`, to: `${year}-${pad(month)}-${lastDay(year, month)}` }
  if (p === 'thisYear' || p === 'lastYear') {
    const y = p === 'thisYear' ? year : year - 1
    return { from: `${y}-01-01`, to: `${y}-12-31` }
  }
  let q = Math.floor((month - 1) / 3) + (p === 'lastQuarter' ? 0 : 1)
  const y = q === 0 ? year - 1 : year
  if (q === 0) q = 4
  return { from: `${y}-${pad(q * 3 - 2)}-01`, to: `${y}-${pad(q * 3)}-${lastDay(y, q * 3)}` }
}
range.value = presetRange('last90', todayInTz(tz.value))
watch(preset, (p) => { if (p !== 'custom') range.value = presetRange(p, todayInTz(tz.value)) })
const dayIndex = (d: string) => Date.parse(`${d}T00:00:00Z`) / 86_400_000
const rangeOk = computed(() => {
  const { from, to } = range.value
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return false
  const days = dayIndex(to) - dayIndex(from) + 1
  return days >= 1 && days <= 366
})
const query = computed(() => (rangeOk.value ? { ...range.value } : null))

const { data: account, error, refresh } = await useFetch<Detail>(() => `/api/v1/bank-accounts/${id.value}` as string)
const { data: list, error: listError, refresh: refreshList, status: listStatus } = await useFetch<Movements>(() => `/api/v1/bank-accounts/${id.value}/movements` as string, {
  query: computed(() => query.value ?? {}), immediate: rangeOk.value, watch: false,
})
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
  return d.number ? t('accounting.account.expense', { number: d.number }) : t('accounting.account.expenseNoNumber')
}
const documentPath = (d: NonNullable<Movement['document']>) => (d.kind === 'invoice' ? `/accounting/invoices/${d.id}` : `/accounting/expenses/${d.id}`)

async function reload() {
  await Promise.all([refresh(), query.value ? refreshList() : Promise.resolve()])
}

const heading = ref<HTMLElement>()
async function remove(mv: Movement) {
  const ok = await confirm({
    title: t('accounting.account.deleteTitle'), danger: true, confirmLabel: t('accounting.account.delete'),
    text: t(mv.type === 'adjustment' ? 'accounting.account.deleteAdjustment' : 'accounting.account.deleteTransfer'),
    rows: [
      { label: t('accounting.account.date'), value: day(mv.date) },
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

/** Esc closes «Exporta» and gives the focus back to its button. */
function closeExport(e: KeyboardEvent) {
  const menu = e.currentTarget as HTMLDetailsElement
  if (!menu.open) return
  menu.open = false
  menu.querySelector('summary')?.focus()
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
            <details v-if="exportHref" class="relative" @keydown.esc="closeExport">
              <summary class="btn btn-sm gap-2 list-none [&::-webkit-details-marker]:hidden"><AppIcon name="download" :size="16" />{{ t('accounting.account.export') }}</summary>
              <div class="absolute right-0 z-10 mt-1 w-64 max-w-[calc(100vw-2rem)] rounded-box border border-[var(--line)] bg-base-100 p-2 shadow">
                <a :href="exportHref" download class="btn btn-ghost btn-sm justify-start gap-2 w-full"><AppIcon name="download" :size="16" />{{ t('accounting.account.exportCsv') }}</a>
              </div>
            </details>
          </div>
          <div class="flex flex-wrap gap-3">
            <label class="form-control w-full sm:w-48"><span class="label">{{ t('accounting.account.period') }}</span>
              <select v-model="preset" class="select select-sm w-full">
                <option v-for="p in PRESETS" :key="p" :value="p">{{ t(`accounting.account.presets.${p}`) }}</option>
              </select>
            </label>
            <label class="form-control flex-1 min-w-36 sm:flex-none sm:w-40"><span class="label">{{ t('accounting.account.from') }}</span>
              <input v-model="range.from" type="date" class="input input-sm w-full" :aria-invalid="rangeOk ? undefined : 'true'" @change="preset = 'custom'">
            </label>
            <label class="form-control flex-1 min-w-36 sm:flex-none sm:w-40"><span class="label">{{ t('accounting.account.to') }}</span>
              <input v-model="range.to" type="date" class="input input-sm w-full" :aria-invalid="rangeOk ? undefined : 'true'" @change="preset = 'custom'">
            </label>
          </div>
          <p v-if="!rangeOk" class="text-sm" role="status">{{ t('errors.invalid_date_range') }}</p>
          <LoadError v-else-if="listError" compact :text="t('accounting.account.loadFailed')" @retry="refreshList()" />
          <div v-else-if="list" class="relative overflow-x-auto" role="region" tabindex="0" :aria-label="t('accounting.account.caption', { name: account.name, from: day(list.from), to: day(list.to) })" :aria-busy="listStatus === 'pending' || undefined">
            <table class="w-full text-[0.8125rem] sm:text-sm [&_td]:py-1.5 [&_th]:py-1.5 [&_td:not(:first-child)]:pl-3">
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
                  <th scope="row" colspan="3" class="font-normal text-left muted">{{ t('accounting.account.balanceBefore') }}</th>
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
                    <button v-if="manual(mv)" type="button" class="btn btn-ghost btn-xs" :aria-label="t('accounting.account.deleteLabel', { date: day(mv.date), movement: [typeLabel(mv), mv.concept].filter(Boolean).join(' · ') })" :title="t('accounting.account.delete')" @click="remove(mv)"><AppIcon name="trash" :size="14" /></button>
                  </td>
                </tr>
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colspan="3" class="text-left">{{ t('accounting.account.balanceEnd') }}</th>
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

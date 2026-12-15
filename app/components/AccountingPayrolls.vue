<script setup lang="ts">
// Accounting → Personal i socis → Nòmines (payroll-dividends 4–10): the company's payrolls of a year, the newest month
// first, with the year's totals (gross, CASS, IRPF, net, cost for the company) from the server. Each row says whether
// the net was paid and from which account; editing opens the same form as «Nova nòmina», and deleting asks first (the
// account gets the net back). A payroll's cost goes to the accounting home as personnel expense, never to the tax
// registers.
import type { Choice, PeopleEntity, Payroll } from '~/utils/payroll'

interface List {
  items: Payroll[]
  totals: { count: number, gross: string, workerCass: string, employerCass: string, irpfWithholding: string, otherDeductions: string, net: string, employerCost: string, unpaidCount: number }
}
const props = defineProps<{ entity: PeopleEntity }>()
const { t, locale } = useI18n()
const { day, money } = useFormat()
const toasts = useToasts()
const { confirm } = useConfirm()
const tz = useTz()
const thisYear = Number(todayInTz(tz.value).slice(0, 4))

const year = ref(thisYear)
const years = computed(() => Array.from({ length: 6 }, (_, i) => thisYear + 1 - i))
const query = computed(() => ({ legalEntityId: props.entity.id, from: `${year.value}-01`, to: `${year.value}-12` }))
const { data: list, refresh, error, status } = await useFetch<List>('/api/v1/payrolls', { query })
const { data: employees } = await useFetch<Choice[]>(() => `/api/v1/legal-entities/${props.entity.id}/employees`, { default: () => [] })
const { data: settings } = await useFetch<{ workerCassPercent: string, employerCassPercent: string }>(() => `/api/v1/legal-entities/${props.entity.id}/payroll-settings`)
const { options: accounts } = usePaymentAccounts(() => props.entity)

const { open: formOpen, editing, opener: newButton, openNew, edit, close } = useInlineForm<Payroll>({ resetOn: () => props.entity.id })
async function saved(p: Payroll) {
  toasts.success(t(p.paidOn ? 'accounting.payrolls.savedPaid' : 'accounting.payrolls.saved'))
  close()
  if (p.period.slice(0, 4) !== String(year.value)) year.value = Number(p.period.slice(0, 4))
  else await refresh()
}

const m = (v: string) => money(v, props.entity.currency)
const month = (p: Payroll) => cap(formatMonth(p.period, locale.value))
const label = (p: Payroll) => `${p.employee.name} · ${month(p)}${p.kind === 'ordinary' ? '' : ` · ${t(`accounting.payrolls.kinds.${p.kind}`)}`}`
async function remove(p: Payroll) {
  const ok = await confirm({
    title: t('accounting.payrolls.deleteTitle'), danger: true, confirmLabel: t('accounting.payrolls.delete'),
    text: p.paidOn ? t('accounting.payrolls.deletePaid', { account: p.bankAccount?.name ?? '' }) : t('accounting.payrolls.deleteText'),
    rows: [{ label: t('accounting.payrolls.employee'), value: label(p) }, { label: t('accounting.payrolls.net'), value: m(p.net), strong: true }],
  })
  if (!ok) return
  try {
    await $fetch<unknown>(`/api/v1/payrolls/${p.id}` as string, { method: 'DELETE' })
    toasts.success(t('accounting.payrolls.deleted'))
    if (editing.value?.id === p.id) close()
  }
  catch (e) { toasts.error(e) }
  await refresh()
}
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="h-payrolls">
    <div class="card-body gap-4">
      <div class="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div class="flex-1 min-w-48"><h2 id="h-payrolls" class="section-title">{{ t('accounting.payrolls.title') }}</h2><p class="text-sm muted mt-1">{{ t('accounting.payrolls.help') }}</p></div>
        <button ref="newButton" type="button" class="btn btn-primary btn-sm gap-2" :aria-expanded="formOpen && !editing" aria-controls="payroll-form" @click="openNew"><AppIcon name="plus" :size="16" />{{ t('accounting.payrolls.new') }}</button>
      </div>

      <p v-if="formOpen && !employees.some(e => e.active) && !editing" class="text-sm" role="status">{{ t('accounting.payrolls.noEmployees') }}</p>
      <PayrollForm
        v-else-if="formOpen" :key="editing?.id ?? 'new'" :entity="entity" :payroll="editing" :employees="employees" :accounts="accounts" :settings="settings ?? null"
        @saved="saved" @cancel="close"
      />

      <label class="form-control w-36"><span class="label">{{ t('accounting.payrolls.year') }}</span>
        <select v-model.number="year" class="select select-sm w-full"><option v-for="y in years" :key="y" :value="y">{{ y }}</option></select>
      </label>
      <LoadError v-if="error" compact @retry="refresh()" />
      <p v-else-if="!list && status === 'pending'" class="text-sm muted" role="status">{{ t('accounting.payrolls.loading') }}</p>
      <template v-else-if="list">
        <p v-if="!list.items.length" class="text-sm muted" role="status">{{ t('accounting.payrolls.none', { year }) }}</p>
        <template v-else>
          <dl class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm" :aria-label="t('accounting.payrolls.totalsOf', { year })">
            <div><dt class="muted">{{ t('accounting.payrolls.gross') }}</dt><dd class="num font-semibold">{{ m(list.totals.gross) }}</dd></div>
            <div><dt class="muted">{{ t('accounting.payrolls.net') }}</dt><dd class="num font-semibold">{{ m(list.totals.net) }}</dd></div>
            <div><dt class="muted">{{ t('accounting.payrolls.withheld') }}</dt><dd class="num font-semibold">{{ t('accounting.payrolls.withheldValue', { cass: m(list.totals.workerCass), irpf: m(list.totals.irpfWithholding) }) }}</dd></div>
            <div><dt class="muted">{{ t('accounting.payrolls.cost') }}</dt><dd class="num font-semibold">{{ m(list.totals.employerCost) }}</dd></div>
          </dl>
          <p v-if="list.totals.unpaidCount" class="text-sm">{{ t('accounting.payrolls.unpaid', { n: list.totals.unpaidCount }, list.totals.unpaidCount) }}</p>
          <ul class="rows">
            <li v-for="p in list.items" :key="p.id" class="flex flex-wrap items-center gap-x-4 gap-y-1">
              <div class="flex-1 min-w-56">
                <div class="font-semibold">{{ label(p) }}</div>
                <div class="text-meta muted">
                  {{ t('accounting.payrolls.rowAmounts', { gross: m(p.gross), net: m(p.net), cost: m(p.employerCost) }) }}
                </div>
                <div class="text-meta">
                  <template v-if="p.paidOn">{{ t('accounting.payrolls.paidFrom', { date: day(p.paidOn), account: p.bankAccount?.name ?? '' }) }}</template>
                  <span v-else class="badge badge-sm status-pill pstatus-draft">{{ t('accounting.payrolls.notPaid') }}</span>
                </div>
              </div>
              <div class="flex flex-wrap gap-1">
                <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${t('common.edit')}: ${label(p)}`" :aria-expanded="formOpen && editing?.id === p.id" aria-controls="payroll-form" @click="edit(p)">{{ t('common.edit') }}</button>
                <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${t('accounting.payrolls.delete')}: ${label(p)}`" @click="remove(p)">{{ t('accounting.payrolls.delete') }}</button>
              </div>
            </li>
          </ul>
        </template>
      </template>
    </div>
  </section>
</template>

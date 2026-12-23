<script setup lang="ts">
// Accounting → Personal i socis → Dividends (payroll-dividends 15–17): what the company paid its partners in a year,
// the newest first, with the year's totals from the server. A distribution is never an expense, nor part of the
// result, nor of the tax registers: it only takes the net out of the account or card it was paid from. Editing opens
// the same form as «Nou dividend»; deleting asks first (the account gets the net back).
import type { Choice, Distribution, PeopleEntity } from '~/utils/payroll'

interface List { items: Distribution[], totals: { count: number, gross: string, withholding: string, net: string } }
const props = defineProps<{ entity: PeopleEntity }>()
const { t } = useI18n()
const { day, money } = useFormat()
const toasts = useToasts()
const { confirm } = useConfirm()
const tz = useTz()
const thisYear = Number(todayInTz(tz.value).slice(0, 4))

const year = ref(thisYear)
const years = computed(() => Array.from({ length: 6 }, (_, i) => thisYear - i))
const query = computed(() => ({ legalEntityId: props.entity.id, from: `${year.value}-01-01`, to: `${year.value}-12-31` }))
const [{ data: list, refresh, error, status }, { data: partners }] = await Promise.all([
  useRead<List>('/api/v1/distributions', { query }),
  useRead<Choice[]>(() => `/api/v1/legal-entities/${props.entity.id}/partners`, { default: () => [] }),
])
const { options: accounts } = usePaymentAccounts(() => props.entity)

const { open: formOpen, editing, opener: newButton, openNew, edit, close } = useInlineForm<Distribution>({ resetOn: () => props.entity.id })
async function saved(d: Distribution) {
  toasts.success(t('accounting.distributions.saved'))
  close()
  if (d.paidOn.slice(0, 4) !== String(year.value)) year.value = Number(d.paidOn.slice(0, 4))
  else await refresh()
}

const m = (v: string) => money(v, props.entity.currency)
const label = (d: Distribution) => `${d.partner.name} · ${t(`accounting.distributions.kinds.${d.kind}`)}${d.fiscalYear ? ` ${d.fiscalYear}` : ''}`
async function remove(d: Distribution) {
  const ok = await confirm({
    title: t('accounting.distributions.deleteTitle'), danger: true, confirmLabel: t('accounting.distributions.delete'),
    text: t('accounting.distributions.deleteText', { account: d.bankAccount.name }),
    rows: [{ label: t('accounting.distributions.partner'), value: label(d) }, { label: t('accounting.distributions.net'), value: m(d.net), strong: true }],
  })
  if (!ok) return
  try {
    await $fetch<unknown>(`/api/v1/distributions/${d.id}` as string, { method: 'DELETE' })
    toasts.success(t('accounting.distributions.deleted'))
    if (editing.value?.id === d.id) close()
  }
  catch (e) { toasts.error(e) }
  await refresh()
}
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="h-distributions">
    <div class="card-body gap-4">
      <div class="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div class="flex-1 min-w-48"><h2 id="h-distributions" class="section-title">{{ t('accounting.distributions.title') }}</h2><p class="text-sm muted mt-1">{{ t('accounting.distributions.help') }}</p></div>
        <button ref="newButton" type="button" class="btn btn-primary btn-sm gap-2" :aria-expanded="formOpen && !editing" aria-controls="distribution-form" @click="openNew"><AppIcon name="plus" :size="16" />{{ t('accounting.distributions.new') }}</button>
      </div>

      <p v-if="formOpen && !partners.some(p => p.active) && !editing" class="text-sm" role="status">{{ t('accounting.distributions.noPartners') }}</p>
      <DistributionForm v-else-if="formOpen" :key="editing?.id ?? 'new'" :entity="entity" :distribution="editing" :partners="partners" :accounts="accounts" @saved="saved" @cancel="close" />

      <label class="form-control w-36"><span class="label">{{ t('accounting.payrolls.year') }}</span>
        <select v-model.number="year" class="select select-sm w-full"><option v-for="y in years" :key="y" :value="y">{{ y }}</option></select>
      </label>
      <LoadError v-if="error" compact @retry="refresh()" />
      <p v-else-if="!list && status === 'pending'" class="text-sm muted" role="status">{{ t('accounting.distributions.loading') }}</p>
      <template v-else-if="list">
        <p v-if="!list.items.length" class="text-sm muted" role="status">{{ t('accounting.distributions.none', { year }) }}</p>
        <template v-else>
          <dl class="grid grid-cols-3 gap-3 text-sm" :aria-label="t('accounting.payrolls.totalsOf', { year })">
            <div><dt class="muted">{{ t('accounting.distributions.gross') }}</dt><dd class="num font-semibold">{{ m(list.totals.gross) }}</dd></div>
            <div><dt class="muted">{{ t('accounting.distributions.withholding') }}</dt><dd class="num font-semibold">{{ m(list.totals.withholding) }}</dd></div>
            <div><dt class="muted">{{ t('accounting.distributions.net') }}</dt><dd class="num font-semibold">{{ m(list.totals.net) }}</dd></div>
          </dl>
          <ul class="rows">
            <li v-for="d in list.items" :key="d.id" class="flex flex-wrap items-center gap-x-4 gap-y-1">
              <div class="flex-1 min-w-56">
                <div class="font-semibold">{{ label(d) }}</div>
                <div class="text-meta muted">{{ t('accounting.distributions.row', { net: m(d.net), date: day(d.paidOn), account: d.bankAccount.name }) }}</div>
              </div>
              <div class="flex flex-wrap gap-1">
                <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${t('common.edit')}: ${label(d)}`" :aria-expanded="formOpen && editing?.id === d.id" aria-controls="distribution-form" @click="edit(d)">{{ t('common.edit') }}</button>
                <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${t('accounting.distributions.delete')}: ${label(d)}`" @click="remove(d)">{{ t('accounting.distributions.delete') }}</button>
              </div>
            </li>
          </ul>
        </template>
      </template>
    </div>
  </section>
</template>

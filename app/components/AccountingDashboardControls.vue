<script setup lang="ts">
// What the accounting home shows (treasury OR-5b, UI review rounds 1 and 2): company (only with more than one), period,
// currency (only when there is more than one) and «Criteri de càlcul: Facturat | Cobrat i pagat» (two native radio buttons
// in a fieldset: arrow keys, the chosen one in ink, so it never depends on colour), with one line under them that says
// what the chosen basis counts (the technical name, «meritació» or «caixa», is said there) and, when the currency is not
// the company's, what the currency filters. An interval of months has two selects (Safari on a Mac has no
// `input type=month`); outside 1–36 months it says so and the page does not ask. On a phone the controls fold into one
// line («Aquest any · EUR · Facturat») and «Canvia» (a disclosure button) opens them; from `md` they are always open.
// The row keeps its shape while a view comes and after one failed (the currencies are the last answer's); `minimal`
// (a company with nothing yet) leaves only the company, the one thing that changes what it shows. The state is
// `useDashboardQuery`'s.
import { DASHBOARD_PERIODS } from '~/utils/dashboard'
import type { DashboardQueryState } from '~/composables/useDashboardQuery'

const props = defineProps<{ query: DashboardQueryState, minimal?: boolean }>()
const { t, locale } = useI18n()
const uid = useId()
const { prefs, period, basis, rangeOk, months, entity, entityOptions, currencyValue, last } = props.query
const open = ref(false)
const monthName = (m: string) => formatMonth(m, locale.value, true)
const short = (m: string) => new Intl.DateTimeFormat(locale.value, { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${m}-01T00:00:00Z`))
const companyCurrency = computed(() => (last.value?.legalEntity.id === entity.value ? last.value.legalEntity.currency : ''))
const currencies = computed(() => {
  const list = last.value?.legalEntity.id === entity.value ? [...last.value.currencies] : []
  if (currencyValue.value && !list.includes(currencyValue.value)) list.push(currencyValue.value)
  return list.sort()
})
const foreign = computed(() => !!companyCurrency.value && !!currencyValue.value && currencyValue.value !== companyCurrency.value)
const entityName = computed(() => entityOptions.value.find(e => e.id === entity.value)?.name ?? '')

const summary = computed(() => (props.minimal ? [entityName.value] : [
  entityOptions.value.length > 1 ? entityName.value : '',
  prefs.value.period === 'custom' ? `${short(prefs.value.from)} – ${short(prefs.value.to)}` : t(`accounting.dashboard.periods.${prefs.value.period}`),
  currencyValue.value,
  t(`accounting.dashboard.bases.${prefs.value.basis}`),
]).filter(Boolean).join(' · '))
</script>

<template>
  <section v-if="!minimal || entityOptions.length > 1" class="flex flex-col gap-3 border-b border-[var(--line)] pb-4" :aria-label="t('accounting.dashboard.controls')">
    <div class="flex items-center gap-3 md:hidden">
      <p class="flex-1 min-w-0 text-sm font-semibold break-words">{{ summary }}</p>
      <button type="button" class="btn btn-sm gap-1.5 shrink-0" :aria-expanded="open" :aria-controls="`${uid}-controls`" @click="open = !open">
        {{ t('accounting.dashboard.change') }}<span class="sr-only"> {{ t(minimal ? 'accounting.dashboard.changeEntity' : 'accounting.dashboard.changeWhat') }}</span>
        <AppIcon name="right" :size="14" class="transition-transform motion-reduce:transition-none" :class="open ? '-rotate-90' : 'rotate-90'" />
      </button>
    </div>
    <div :id="`${uid}-controls`" class="flex-col gap-2" :class="open ? 'flex' : 'hidden md:flex'">
      <div class="flex flex-wrap items-end gap-3">
        <label v-if="entityOptions.length > 1" class="form-control w-full sm:w-56"><span class="label">{{ t('accounting.dashboard.entity') }}</span>
          <select v-model="entity" class="select select-sm w-full">
            <option v-for="e in entityOptions" :key="e.id" :value="e.id">{{ e.name }}</option>
          </select>
        </label>
        <template v-if="!minimal">
          <label class="form-control w-full sm:w-48"><span class="label">{{ t('accounting.dashboard.period') }}</span>
            <select v-model="period" class="select select-sm w-full">
              <option v-for="p in DASHBOARD_PERIODS" :key="p" :value="p">{{ t(`accounting.dashboard.periods.${p}`) }}</option>
            </select>
          </label>
          <template v-if="prefs.period === 'custom'">
            <label class="form-control flex-1 min-w-36 sm:flex-none sm:w-48"><span class="label">{{ t('accounting.dashboard.from') }}</span>
              <select v-model="prefs.from" class="select select-sm w-full" :aria-invalid="rangeOk ? undefined : 'true'" :aria-describedby="rangeOk ? undefined : `${uid}-range`">
                <option v-for="mo in months" :key="mo" :value="mo">{{ monthName(mo) }}</option>
              </select>
            </label>
            <label class="form-control flex-1 min-w-36 sm:flex-none sm:w-48"><span class="label">{{ t('accounting.dashboard.to') }}</span>
              <select v-model="prefs.to" class="select select-sm w-full" :aria-invalid="rangeOk ? undefined : 'true'" :aria-describedby="rangeOk ? undefined : `${uid}-range`">
                <option v-for="mo in months" :key="mo" :value="mo">{{ monthName(mo) }}</option>
              </select>
            </label>
          </template>
          <label v-if="currencies.length > 1" class="form-control w-[calc(50%-0.375rem)] sm:w-28"><span class="label">{{ t('accounting.dashboard.currency') }}</span>
            <select v-model="currencyValue" class="select select-sm w-full">
              <option v-for="c in currencies" :key="c" :value="c">{{ c }}</option>
            </select>
          </label>
          <fieldset class="form-control" :aria-describedby="`${uid}-basis`">
            <legend class="label mb-1.5">{{ t('accounting.dashboard.basis') }}</legend>
            <div class="seg">
              <label v-for="b in (['accrual', 'cash'] as const)" :key="b" class="seg-item">
                <input v-model="basis" type="radio" :name="`${uid}-basis`" :value="b" class="sr-only">{{ t(`accounting.dashboard.bases.${b}`) }}
              </label>
            </div>
          </fieldset>
        </template>
      </div>
      <template v-if="!minimal">
        <p v-if="!rangeOk" :id="`${uid}-range`" class="text-sm text-[var(--late)] flex items-start gap-1.5" role="alert"><AppIcon name="warn" :size="16" class="mt-0.5 shrink-0" />{{ t('accounting.dashboard.rangeInvalid') }}</p>
        <p :id="`${uid}-basis`" class="text-sm muted">{{ t(`accounting.dashboard.basisHelp.${prefs.basis}`) }}</p>
        <p v-if="foreign" class="text-sm flex items-start gap-1.5"><AppIcon name="help" :size="16" class="mt-0.5 shrink-0" />{{ t('accounting.dashboard.currencyScope', { currency: companyCurrency }) }}</p>
      </template>
    </div>
  </section>
</template>

<style scoped>
/* «Facturat | Cobrat i pagat»: two radio buttons drawn as one segmented control; the chosen one is ink on paper, so it
   reads without colour, and the focus ring of the radio goes round the control. */
.seg { display: inline-flex; border: 1.5px solid var(--color-base-300); border-radius: var(--radius-field); overflow: hidden; background: var(--color-base-100); }
.seg-item { display: inline-flex; align-items: center; min-height: 2.25rem; padding: 0 0.875rem; font-size: 0.875rem; font-weight: 600; cursor: pointer; user-select: none; white-space: nowrap; }
.seg-item + .seg-item { border-left: 1.5px solid var(--color-base-300); }
.seg-item:hover { background: var(--hover); }
.seg-item:has(input:checked) { background: var(--color-base-content); color: var(--color-base-100); }
.seg:has(input:focus-visible) { outline: 3px solid var(--focus); outline-offset: 2px; }
</style>

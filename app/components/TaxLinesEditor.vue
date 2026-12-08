<script setup lang="ts">
// Tax lines of an expense (accounting-expenses OR-2): one per rate on the document — base, regime, a company rate or a
// free percentage, the tax as printed (optional: empty = the server computes it) and the deductible share (empty = the
// category's). What each line's tax and deductible part come to is the server's answer (`amounts`), never worked out
// here. Changing a base or a percentage empties the printed tax of that line, so an old figure is never sent with new
// data. Native controls only: everything works with the keyboard; removing a line moves the focus to its neighbour.
import { PERCENT_PATTERN, plainDecimal } from '~/utils/documents'
import { TAX_REGIMES, blankTaxLine, type EditTaxLine, type ExpenseTaxLine } from '~/utils/expenses'

interface Rate { id: string, name: string, percent: string, active: boolean }
const props = defineProps<{
  currency: string
  rates: Rate[]
  /** The server's lines for the current edit (same order), or null while it is being calculated. */
  amounts: ExpenseTaxLine[] | null
  /** The category's deductible share, shown as the default. */
  categoryPercent: string | null
  /** Positions the server refused (tax_mismatch, tax_rate_required) with its message. */
  lineError?: { position: number, message: string } | null
}>()
const lines = defineModel<EditTaxLine[]>({ required: true })
const { t, locale } = useI18n()
const { money } = useFormat()

const list = ref<HTMLElement | null>(null)
const addButton = ref<HTMLButtonElement | null>(null)
const focusLine = (i: number) => void nextTick(() => list.value?.querySelectorAll<HTMLElement>('[data-line-first]')[i]?.focus())
function add() {
  lines.value.push(blankTaxLine())
  focusLine(lines.value.length - 1)
}
function remove(i: number) {
  const next = lines.value.filter((_, k) => k !== i)
  lines.value = next
  if (next.length) focusLine(Math.min(i, next.length - 1))
  else void nextTick(() => addButton.value?.focus())
}
const noTax = (l: EditTaxLine) => l.regime === 'exempt' || l.regime === 'not_subject'
const rateOptions = (l: EditTaxLine) => props.rates.filter(r => r.active || l.rate === `rate:${r.id}`)
/** A new base or percentage makes the printed tax of that line stale. */
const touched = (l: EditTaxLine) => { l.tax = '' }
const reasonOf = (a: ExpenseTaxLine | undefined) => (a?.deductibleReason === 'document_kind' ? t('accounting.expenses.lines.notDeductible') : '')
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="h-tax-lines">
    <div ref="list" class="card-body gap-3">
      <div>
        <h2 id="h-tax-lines" class="section-title">{{ t('accounting.expenses.lines.title') }}</h2>
        <p id="tax-lines-help" class="text-meta muted mt-1">{{ t('accounting.expenses.lines.help') }}</p>
      </div>
      <ol class="flex flex-col gap-2.5">
        <li v-for="(l, i) in lines" :key="l.key" class="@container rounded-box border border-(--edge) p-3" :class="{ 'border-error': lineError?.position === i }">
          <fieldset class="grid grid-cols-2 @lg:grid-cols-[minmax(6.5rem,1fr)_minmax(9rem,1.3fr)_minmax(10rem,1.6fr)] gap-x-2 gap-y-2.5 items-end" :aria-describedby="lineError?.position === i ? `tax-line-error-${l.key}` : 'tax-lines-help'">
            <legend class="sr-only">{{ t('accounting.expenses.lines.label', { n: i + 1 }) }}</legend>
            <label class="form-control min-w-0"><span class="label">{{ t('accounting.expenses.lines.base') }}</span>
              <input v-model="l.base" data-line-first required inputmode="decimal" :pattern="AMOUNT_PATTERN" class="input input-sm w-full num" @input="touched(l)">
            </label>
            <label class="form-control min-w-0"><span class="label">{{ t('accounting.expenses.lines.regime') }}</span>
              <select v-model="l.regime" class="select select-sm w-full">
                <option v-for="r in TAX_REGIMES" :key="r" :value="r">{{ t(`accounting.expenses.regimes.${r}`) }}</option>
              </select>
            </label>
            <label v-if="!noTax(l)" class="form-control min-w-0 col-span-2 @lg:col-span-1"><span class="label">{{ t('accounting.expenses.lines.rate') }}</span>
              <select v-model="l.rate" class="select select-sm w-full" @change="touched(l)">
                <option value="">{{ l.regime === 'reverse_charge' ? t('accounting.expenses.lines.defaultRate') : t('accounting.expenses.lines.noRate') }}</option>
                <option v-for="r in rateOptions(l)" :key="r.id" :value="`rate:${r.id}`">{{ r.name }} · {{ formatPercent(r.percent, locale) }}</option>
                <option value="free">{{ t('accounting.expenses.lines.freeRate') }}</option>
              </select>
            </label>
            <label v-if="!noTax(l) && l.rate === 'free'" class="form-control min-w-0"><span class="label">{{ t('accounting.expenses.lines.percent') }}</span>
              <input v-model="l.percent" required inputmode="decimal" :pattern="PERCENT_PATTERN" class="input input-sm w-full num" @input="touched(l)">
            </label>
            <label v-if="!noTax(l)" class="form-control min-w-0"><span class="label">{{ t('accounting.expenses.lines.tax') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
              <input v-model="l.tax" inputmode="decimal" :pattern="AMOUNT_PATTERN" class="input input-sm w-full num" :placeholder="amounts?.[i]?.tax ?? ''" :aria-describedby="`tax-help-${l.key}`">
              <span :id="`tax-help-${l.key}`" class="sr-only">{{ t('accounting.expenses.lines.taxHelp') }}</span>
            </label>
            <label v-if="!noTax(l)" class="form-control min-w-0"><span class="label">{{ t('accounting.expenses.lines.deductible') }}</span>
              <input v-model="l.deductiblePercent" inputmode="decimal" :pattern="PERCENT_PATTERN" class="input input-sm w-full num" :placeholder="categoryPercent ? plainDecimal(categoryPercent) : ''" :aria-describedby="`ded-help-${l.key}`">
              <span :id="`ded-help-${l.key}`" class="sr-only">{{ t('accounting.expenses.lines.deductibleHelp') }}</span>
            </label>
          </fieldset>
          <p v-if="lineError?.position === i" :id="`tax-line-error-${l.key}`" role="alert" class="text-meta text-error font-semibold mt-2">{{ lineError.message }}</p>
          <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mt-2">
            <button type="button" class="btn btn-ghost btn-sm btn-square -ml-1" :disabled="lines.length === 1" :aria-label="t('accounting.expenses.lines.remove', { n: i + 1 })" @click="remove(i)"><AppIcon name="trash" :size="16" /></button>
            <p class="text-sm text-right ml-auto">
              <span class="muted">{{ t('accounting.expenses.lines.taxAmount') }}</span>
              <span class="num font-semibold ml-1.5">{{ amounts?.[i] ? money(amounts[i]!.tax, currency) : '—' }}</span>
              <span v-if="amounts?.[i] && amounts[i]!.tax !== '0.00'" class="muted"> · {{ t('accounting.expenses.lines.deductibleAmount', { amount: money(amounts[i]!.deductibleTax, currency) }) }}</span>
              <span v-if="reasonOf(amounts?.[i])" class="block text-meta muted">{{ reasonOf(amounts?.[i]) }}</span>
            </p>
          </div>
        </li>
      </ol>
      <div>
        <button ref="addButton" type="button" class="btn btn-sm" @click="add"><AppIcon name="plus" :size="16" />{{ t('accounting.expenses.lines.add') }}</button>
      </div>
    </div>
  </section>
</template>

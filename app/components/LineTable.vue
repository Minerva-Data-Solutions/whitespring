<script setup lang="ts">
// Lines of an invoice or quote (OR-3): free text or a catalogue item, quantity, unit, price, line discount and one
// tax — a rate or «no tax» with its reason. Order changes with buttons (no drag needed). The amount shown on each
// line is the server's (`amounts`), never worked out here.
import { DOCUMENT_UNITS, PERCENT_PATTERN, QUANTITY_PATTERN, plainDecimal, type DocumentLine, type EditLine } from '~/utils/documents'

interface Rate { id: string, name: string, percent: string, active: boolean }
interface Exemption { id: string, label: string, active: boolean }
interface Item { id: string, name: string, description: string | null, unit: EditLine['unit'], unitPrice: string | null, currency: string }

const props = defineProps<{
  currency: string
  rates: Rate[]
  exemptions: Exemption[]
  catalog: Item[]
  /** The server's lines for the current edit (same order), or null while it is being calculated. */
  amounts: DocumentLine[] | null
  readonly?: boolean
}>()
const lines = defineModel<EditLine[]>({ required: true })
const { t, locale } = useI18n()
const { money } = useFormat()

const blank = (): EditLine => ({ key: newKey(), id: null, catalogItemId: null, description: '', quantity: '1', unit: 'unit', unitPrice: '', discountPercent: '', tax: undefined })
const list = ref<HTMLElement | null>(null)
function focusLine(i: number) { nextTick(() => list.value?.querySelectorAll<HTMLElement>('[data-line-first]')[i]?.focus()) }

function addLine() {
  lines.value.push(blank())
  focusLine(lines.value.length - 1)
}
const pick = ref('')
/** A catalogue item's data copied into a new line (its text, unit and price, if it has one in this currency). */
function addItem() {
  const it = props.catalog.find(i => i.id === pick.value)
  if (!it) return
  lines.value.push({ ...blank(), catalogItemId: it.id, description: it.description ?? it.name, unit: it.unit, unitPrice: it.unitPrice && it.currency === props.currency ? it.unitPrice : '' })
  pick.value = ''
  focusLine(lines.value.length - 1)
}
function move(i: number, by: -1 | 1) {
  const j = i + by
  if (j < 0 || j >= lines.value.length) return
  const next = [...lines.value]
  ;[next[i], next[j]] = [next[j]!, next[i]!]
  lines.value = next
  // Keep the focus on the moved line: the same button, or the other one when it reached either end (that one is off).
  const atEnd = by < 0 ? j === 0 : j === next.length - 1
  nextTick(() => list.value?.querySelector<HTMLElement>(`[data-move="${j}-${atEnd ? -by : by}"]`)?.focus())
}
function remove(i: number) {
  lines.value = lines.value.filter((_, k) => k !== i)
  if (lines.value.length) focusLine(Math.min(i, lines.value.length - 1))
}

/** Rates and reasons to choose from: active ones, plus whatever a saved line already has (even if archived since). */
const rateOptions = (l: EditLine) => props.rates.filter(r => r.active || l.tax === `rate:${r.id}`)
const exemptionOptions = (l: EditLine) => props.exemptions.filter(e => e.active || l.tax === `exempt:${e.id}`)
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="h-lines">
    <div ref="list" class="card-body gap-3">
      <div>
        <h2 id="h-lines" class="section-title">{{ t('accounting.document.lines') }}</h2>
        <p class="text-sm muted mt-1">{{ t('accounting.document.linesHelp') }}</p>
      </div>
      <p v-if="!lines.length" class="text-sm muted">{{ t('accounting.document.noLines') }}</p>
      <ol v-else class="flex flex-col gap-3">
        <li v-for="(l, i) in lines" :key="l.key" class="rounded-box border border-base-300 p-3">
          <fieldset :disabled="readonly" class="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
            <legend class="sr-only">{{ t('accounting.document.lineLabel', { n: i + 1 }) }}</legend>
            <label class="form-control col-span-2 sm:col-span-6"><span class="label">{{ t('accounting.document.description') }}</span>
              <textarea v-model="l.description" data-line-first required maxlength="2000" rows="1" class="textarea textarea-sm w-full" />
            </label>
            <label class="form-control"><span class="label">{{ t('accounting.document.quantity') }}</span>
              <input v-model="l.quantity" required inputmode="decimal" :pattern="QUANTITY_PATTERN" class="input input-sm w-full num">
            </label>
            <label class="form-control"><span class="label">{{ t('accounting.document.unit') }}</span>
              <select v-model="l.unit" class="select select-sm w-full">
                <option v-for="u in DOCUMENT_UNITS" :key="u" :value="u">{{ t(`accounting.units.${u}`) }}</option>
              </select>
            </label>
            <label class="form-control"><span class="label">{{ t('accounting.document.unitPrice') }}</span>
              <input v-model="l.unitPrice" required inputmode="decimal" :pattern="AMOUNT_PATTERN" class="input input-sm w-full num">
            </label>
            <label class="form-control"><span class="label">{{ t('accounting.document.lineDiscount') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
              <input v-model="l.discountPercent" inputmode="decimal" :pattern="PERCENT_PATTERN" class="input input-sm w-full num">
            </label>
            <label class="form-control col-span-2"><span class="label">{{ t('accounting.document.tax') }}</span>
              <select v-model="l.tax" class="select select-sm w-full" :class="{ 'select-warning': l.tax === '' }" :aria-describedby="l.tax === '' ? `tax-missing-${l.key}` : undefined">
                <option v-if="l.tax === undefined" :value="undefined" disabled>{{ t('accounting.document.calculating') }}</option>
                <option value="">{{ t('accounting.document.taxPick') }}</option>
                <optgroup :label="t('accounting.document.taxRates')">
                  <option v-for="r in rateOptions(l)" :key="r.id" :value="`rate:${r.id}`">{{ r.name }} · {{ formatPercent(r.percent, locale) }}</option>
                </optgroup>
                <optgroup :label="t('accounting.document.taxExemptions')">
                  <option v-for="e in exemptionOptions(l)" :key="e.id" :value="`exempt:${e.id}`">{{ e.label }}</option>
                </optgroup>
              </select>
            </label>
          </fieldset>
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2">
            <span class="text-sm flex-1 min-w-40">
              <span class="muted">{{ t('accounting.document.lineAmount') }}:</span>
              <span class="num font-semibold">{{ amounts?.[i] ? money(amounts[i]!.net, currency) : '—' }}</span>
              <span v-if="amounts?.[i] && l.discountPercent && amounts[i]!.amount !== amounts[i]!.net" class="num muted"> ({{ money(amounts[i]!.amount, currency) }} − {{ plainDecimal(amounts[i]!.discountPercent) }} %)</span>
              <span v-if="l.tax === ''" :id="`tax-missing-${l.key}`" class="badge badge-sm badge-warning ml-2">{{ t('accounting.document.taxMissing') }}</span>
            </span>
            <div v-if="!readonly" class="flex gap-1">
              <button type="button" class="btn btn-ghost btn-sm btn-square" :data-move="`${i}--1`" :disabled="i === 0" :aria-label="t('accounting.document.moveUp', { n: i + 1 })" @click="move(i, -1)"><AppIcon name="left" :size="16" class="rotate-90" /></button>
              <button type="button" class="btn btn-ghost btn-sm btn-square" :data-move="`${i}-1`" :disabled="i === lines.length - 1" :aria-label="t('accounting.document.moveDown', { n: i + 1 })" @click="move(i, 1)"><AppIcon name="right" :size="16" class="rotate-90" /></button>
              <button type="button" class="btn btn-ghost btn-sm btn-square" :aria-label="t('accounting.document.removeLine', { n: i + 1 })" @click="remove(i)"><AppIcon name="trash" :size="16" /></button>
            </div>
          </div>
        </li>
      </ol>
      <div v-if="!readonly" class="flex flex-wrap items-end gap-2">
        <button type="button" class="btn btn-sm" @click="addLine"><AppIcon name="plus" :size="16" />{{ t('accounting.document.addLine') }}</button>
        <template v-if="catalog.length">
          <label class="form-control"><span class="label">{{ t('accounting.document.addFromCatalog') }}</span>
            <select v-model="pick" class="select select-sm w-64">
              <option value="" disabled>{{ t('accounting.document.pickItem') }}</option>
              <option v-for="it in catalog" :key="it.id" :value="it.id">{{ it.name }}{{ it.unitPrice && it.currency === currency ? ` · ${money(it.unitPrice, it.currency)}` : '' }}</option>
            </select>
          </label>
          <button type="button" class="btn btn-sm" :disabled="!pick" @click="addItem">{{ t('common.add') }}</button>
        </template>
      </div>
    </div>
  </section>
</template>

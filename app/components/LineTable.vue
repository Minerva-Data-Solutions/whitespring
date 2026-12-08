<script setup lang="ts">
// Lines of an invoice or quote draft (OR-3): free text or a catalogue item, quantity, unit, price, line discount and one
// tax — a rate or «no tax» with its reason. Order changes with buttons (no drag needed). The amount shown on each
// line is the server's (`amounts`), never worked out here. The fields of a line sit in one row when the line is wide
// enough for all of them (a container query, not the window: the editor may share the screen with the totals), and
// wrap into two rows before any of them gets too narrow for its value. The concept starts at one or two rows and grows
// with its text.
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
  /** The taxes or the catalogue could not be read: what depends on them says so (the rest still works). */
  taxesFailed?: boolean
  catalogFailed?: boolean
}>()
const emit = defineEmits<{ retry: [] }>()
const lines = defineModel<EditLine[]>({ required: true })
const { t, locale } = useI18n()
const { money } = useFormat()

const blank = (): EditLine => ({ key: newKey(), id: null, catalogItemId: null, description: '', quantity: '1', unit: 'unit', unitPrice: '', discountPercent: '', tax: undefined })
const list = ref<HTMLElement | null>(null)
const addButton = ref<HTMLButtonElement | null>(null)
function focusLine(i: number) { void nextTick(() => list.value?.querySelectorAll<HTMLElement>('[data-line-first]')[i]?.focus()) }

/** The concept grows with its text (one or two rows to start; a long one scrolls inside past ~8 rows). */
function grow(el: HTMLTextAreaElement) {
  el.style.height = 'auto'
  el.style.height = `${Math.min(el.scrollHeight + 3, 224)}px`
}
const growAll = () => void nextTick(() => list.value?.querySelectorAll<HTMLTextAreaElement>('textarea[data-line-first]').forEach(grow))
onMounted(growAll)
watch(() => lines.value.map(l => l.description).join('\u0000'), growAll)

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
  void nextTick(() => list.value?.querySelector<HTMLElement>(`[data-move="${j}-${atEnd ? -by : by}"]`)?.focus())
}
/**
 * Removes a line; the focus goes to the line now in its place (the previous one when it was the last), or to «Afegeix
 * una línia» when none is left. The count comes from the new list: the model only updates once the parent has it.
 */
function remove(i: number) {
  const next = lines.value.filter((_, k) => k !== i)
  lines.value = next
  if (next.length) focusLine(Math.min(i, next.length - 1))
  else void nextTick(() => addButton.value?.focus())
}

/** Rates and reasons to choose from: active ones, plus whatever a saved line already has (even if archived since). */
const rateOptions = (l: EditLine) => props.rates.filter(r => r.active || l.tax === `rate:${r.id}`)
const exemptionOptions = (l: EditLine) => props.exemptions.filter(e => e.active || l.tax === `exempt:${e.id}`)
/** A saved tax the list could not show (the taxes failed to load): still selected, so saving keeps it. */
const unlisted = (l: EditLine) => !!l.tax && !rateOptions(l).some(r => l.tax === `rate:${r.id}`) && !exemptionOptions(l).some(e => l.tax === `exempt:${e.id}`)
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="h-lines">
    <div ref="list" class="card-body gap-3">
      <div>
        <h2 id="h-lines" class="section-title">{{ t('accounting.document.lines') }}</h2>
        <p id="lines-help" class="text-meta muted mt-1">{{ t('accounting.document.linesHelp') }}</p>
      </div>
      <LoadError v-if="taxesFailed" compact :text="t('accounting.document.taxesFailed')" @retry="emit('retry')" />
      <p v-if="!lines.length" class="text-sm muted">{{ t('accounting.document.noLines') }}</p>
      <ol v-else class="flex flex-col gap-2.5">
        <li v-for="(l, i) in lines" :key="l.key" class="@container rounded-box border border-(--edge) p-3">
          <fieldset class="grid grid-cols-2 @md:grid-cols-[minmax(4.5rem,0.8fr)_minmax(6.5rem,1fr)_minmax(6.5rem,1fr)_minmax(4.5rem,0.7fr)] @xl:grid-cols-[minmax(4.5rem,0.8fr)_minmax(6.5rem,1fr)_minmax(6.5rem,1fr)_minmax(4.5rem,0.7fr)_minmax(11rem,2fr)] gap-x-2 gap-y-2.5 items-end">
            <legend class="sr-only">{{ t('accounting.document.lineLabel', { n: i + 1 }) }}</legend>
            <label class="form-control col-span-full"><span class="label">{{ t('accounting.document.description') }}</span>
              <textarea v-model="l.description" data-line-first required maxlength="2000" :rows="l.description.length > 70 ? 2 : 1" class="textarea textarea-sm w-full min-h-9 resize-y leading-snug py-1.5" @input="grow($event.target as HTMLTextAreaElement)" />
            </label>
            <label class="form-control min-w-0"><span class="label">{{ t('accounting.document.quantity') }}</span>
              <input v-model="l.quantity" required inputmode="decimal" :pattern="QUANTITY_PATTERN" class="input input-sm w-full num">
            </label>
            <label class="form-control min-w-0"><span class="label">{{ t('accounting.document.unit') }}</span>
              <select v-model="l.unit" class="select select-sm w-full">
                <option v-for="u in DOCUMENT_UNITS" :key="u" :value="u">{{ t(`accounting.units.${u}`) }}</option>
              </select>
            </label>
            <label class="form-control min-w-0"><span class="label">{{ t('accounting.document.unitPrice') }}</span>
              <input v-model="l.unitPrice" required inputmode="decimal" :pattern="AMOUNT_PATTERN" class="input input-sm w-full num">
            </label>
            <label class="form-control min-w-0"><span class="label whitespace-nowrap"><span>{{ t('accounting.document.lineDiscountShort') }}</span><span class="sr-only">{{ t('accounting.document.lineDiscountName') }}</span></span>
              <input v-model="l.discountPercent" inputmode="decimal" :pattern="PERCENT_PATTERN" class="input input-sm w-full num">
            </label>
            <label class="form-control min-w-0 col-span-2 @md:col-span-full @xl:col-span-1"><span class="label">{{ t('accounting.document.tax') }}</span>
              <select v-model="l.tax" class="select select-sm w-full" :class="{ 'select-warning': l.tax === '' }" :aria-describedby="l.tax === '' ? `tax-missing-${l.key}` : 'lines-help'">
                <option v-if="l.tax === undefined" :value="undefined" disabled>{{ t('accounting.document.calculating') }}</option>
                <option value="">{{ t('accounting.document.taxPick') }}</option>
                <option v-if="unlisted(l)" :value="l.tax">{{ t('accounting.document.taxSaved') }}</option>
                <optgroup :label="t('accounting.document.taxRates')">
                  <option v-for="r in rateOptions(l)" :key="r.id" :value="`rate:${r.id}`">{{ r.name }} · {{ formatPercent(r.percent, locale) }}</option>
                </optgroup>
                <optgroup :label="t('accounting.document.taxExemptions')">
                  <option v-for="e in exemptionOptions(l)" :key="e.id" :value="`exempt:${e.id}`">{{ e.label }}</option>
                </optgroup>
              </select>
            </label>
          </fieldset>
          <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mt-2">
            <div class="flex gap-1 -ml-1">
              <button type="button" class="btn btn-ghost btn-sm btn-square" :data-move="`${i}--1`" :disabled="i === 0" :aria-label="t('accounting.document.moveUp', { n: i + 1 })" @click="move(i, -1)"><AppIcon name="left" :size="16" class="rotate-90" /></button>
              <button type="button" class="btn btn-ghost btn-sm btn-square" :data-move="`${i}-1`" :disabled="i === lines.length - 1" :aria-label="t('accounting.document.moveDown', { n: i + 1 })" @click="move(i, 1)"><AppIcon name="right" :size="16" class="rotate-90" /></button>
              <button type="button" class="btn btn-ghost btn-sm btn-square" :aria-label="t('accounting.document.removeLine', { n: i + 1 })" @click="remove(i)"><AppIcon name="trash" :size="16" /></button>
            </div>
            <p class="text-sm text-right ml-auto">
              <span v-if="l.tax === ''" :id="`tax-missing-${l.key}`" class="badge badge-sm badge-warning mr-2">{{ t('accounting.document.taxMissing') }}</span>
              <span class="muted">{{ t('accounting.document.lineAmount') }}</span>
              <span class="num font-semibold ml-1.5">{{ amounts?.[i] ? money(amounts[i]!.net, currency) : '—' }}</span>
              <span v-if="amounts?.[i] && l.discountPercent && amounts[i]!.amount !== amounts[i]!.net" class="num muted"> ({{ money(amounts[i]!.amount, currency) }} − {{ plainDecimal(amounts[i]!.discountPercent) }} %)</span>
            </p>
          </div>
        </li>
      </ol>
      <div class="flex flex-wrap items-end gap-2">
        <button ref="addButton" type="button" class="btn btn-sm" @click="addLine"><AppIcon name="plus" :size="16" />{{ t('accounting.document.addLine') }}</button>
        <template v-if="catalog.length">
          <label class="form-control"><span class="label">{{ t('accounting.document.addFromCatalog') }}</span>
            <select v-model="pick" class="select select-sm w-64 max-w-full">
              <option value="" disabled>{{ t('accounting.document.pickItem') }}</option>
              <option v-for="it in catalog" :key="it.id" :value="it.id">{{ it.name }}{{ it.unitPrice && it.currency === currency ? ` · ${money(it.unitPrice, it.currency)}` : '' }}</option>
            </select>
          </label>
          <button type="button" class="btn btn-sm" :disabled="!pick" @click="addItem">{{ t('common.add') }}</button>
        </template>
        <LoadError v-else-if="catalogFailed" compact class="flex-1 min-w-56" :text="t('accounting.document.catalogFailed')" @retry="emit('retry')" />
      </div>
    </div>
  </section>
</template>

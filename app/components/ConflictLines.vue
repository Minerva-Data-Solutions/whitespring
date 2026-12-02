<script setup lang="ts">
// «Compara les línies» in a conflict panel (DocumentEditor): the person's lines and the current version's, side by side
// from 640 px and one above the other on a phone, line by line (the same line is the same id). Each pair says in words
// whether it is the same, what differs («Diferent: preu, impost»), or that it is only in one version and why; the values
// that differ are marked (bold and underlined as well as tinted). Text only: nothing is computed here but labels.
import { plainDecimal, type EditLine } from '~/utils/documents'

const props = defineProps<{
  mine: EditLine[]
  theirs: EditLine[]
  /** Ids of the lines in the version the edit started from: tells «you removed it» from «they added it». */
  baseIds: string[]
  /** Lines of the edit that the current version removed (their id was dropped so they would be saved as new). */
  goneKeys: string[]
  currency: string
  rates: { id: string, name: string, percent: string }[]
  exemptions: { id: string, label: string }[]
}>()
const { t, locale } = useI18n()
const { money } = useFormat()

type Part = 'description' | 'quantity' | 'unitPrice' | 'discountPercent' | 'tax'
const PARTS: Part[] = ['description', 'quantity', 'unitPrice', 'discountPercent', 'tax']
const norm = (l: EditLine, p: Part) => {
  if (p === 'description') return l.description.trim()
  if (p === 'quantity') return `${plainDecimal(toApiAmount(l.quantity))} ${l.unit}`
  if (p === 'unitPrice' || p === 'discountPercent') return plainDecimal(toApiAmount(l[p]))
  return l.tax ?? ''
}
type State = 'same' | 'changed' | 'onlyMine' | 'goneTheirs' | 'onlyTheirs' | 'goneMine'
interface Pair { key: string, mine: EditLine | null, theirs: EditLine | null, state: State, changed: Part[] }
const pairs = computed<Pair[]>(() => {
  const theirsByKey = new Map(props.theirs.map(l => [l.key, l]))
  const gone = new Set(props.goneKeys)
  const base = new Set(props.baseIds)
  const out: Pair[] = props.mine.map((m) => {
    const th = theirsByKey.get(m.key) ?? null
    if (!th) return { key: m.key, mine: m, theirs: null, state: gone.has(m.key) ? 'goneTheirs' : 'onlyMine', changed: [] }
    const changed = PARTS.filter(p => norm(m, p) !== norm(th, p))
    return { key: m.key, mine: m, theirs: th, state: changed.length ? 'changed' : 'same', changed }
  })
  const mineKeys = new Set(props.mine.map(l => l.key))
  for (const th of props.theirs) {
    if (!mineKeys.has(th.key)) out.push({ key: th.key, mine: null, theirs: th, state: th.id && base.has(th.id) ? 'goneMine' : 'onlyTheirs', changed: [] })
  }
  return out
})
const differences = computed(() => pairs.value.filter(p => p.state !== 'same').length)

const partLabel = (p: Part) => t(`accounting.conflict.parts.${p}`)
function taxLabel(tax: string | undefined) {
  if (tax === undefined) return t('accounting.conflict.taxProposed')
  if (tax.startsWith('rate:')) {
    const r = props.rates.find(x => `rate:${x.id}` === tax)
    return r ? `${r.name} · ${formatPercent(r.percent, locale.value)}` : t('accounting.document.taxSaved')
  }
  if (tax.startsWith('exempt:')) return props.exemptions.find(x => `exempt:${x.id}` === tax)?.label ?? t('accounting.document.taxSaved')
  return t('accounting.document.taxPick')
}
const AMOUNT = /^-?\d{1,12}(\.\d{1,2})?$/
/** «10 hores», «60,00 €», «descompte 10 %», the tax: each part of a line as it reads, text only. */
function parts(l: EditLine) {
  const qty = l.quantity.trim()
  const one = plainDecimal(toApiAmount(qty)) === '1'
  const price = toApiAmount(l.unitPrice)
  const disc = l.discountPercent.trim()
  return {
    quantity: `${qty || '—'} ${t(`accounting.${one ? 'units' : 'unitsPlural'}.${l.unit}`).toLocaleLowerCase(locale.value)}`,
    unitPrice: AMOUNT.test(price) ? money(price, props.currency) : l.unitPrice.trim() || '—',
    discountPercent: disc ? t('accounting.conflict.lineDiscount', { value: `${disc} %` }) : t('accounting.conflict.noLineDiscount'),
    tax: taxLabel(l.tax),
  }
}
/** The discount is only shown when one of the two has one. */
const showDiscount = (p: Pair) => !!(p.mine?.discountPercent.trim() || p.theirs?.discountPercent.trim())
function stateText(p: Pair) {
  if (p.state === 'changed') return t('accounting.conflict.lineChanged', { parts: p.changed.map(partLabel).join(', ') })
  return t(`accounting.conflict.lineState.${p.state}`)
}
</script>

<template>
  <details class="group rounded-box border-[1.5px] border-[var(--line)]">
    <summary class="list-none [&::-webkit-details-marker]:hidden cursor-pointer rounded-box px-3 py-2 flex items-center gap-2 text-sm font-semibold min-h-9">
      <AppIcon name="right" :size="16" class="transition-transform group-open:rotate-90 motion-reduce:transition-none" />
      {{ t('accounting.conflict.compareLines') }}
      <span class="font-normal muted">· {{ t('accounting.conflict.differences', differences) }}</span>
    </summary>
    <div class="px-3 pb-3 flex flex-col gap-2">
      <div class="hidden sm:grid grid-cols-2 gap-2 text-meta font-semibold" aria-hidden="true">
        <span>{{ t('accounting.conflict.mineColumn') }}</span><span>{{ t('accounting.conflict.theirsColumn') }}</span>
      </div>
      <ol class="flex flex-col gap-2">
        <li v-for="(p, i) in pairs" :key="p.key" class="flex flex-col gap-1.5 border-t border-[var(--line)] pt-2 first:border-t-0 first:pt-0">
          <p class="text-meta flex flex-wrap items-center gap-x-2 gap-y-1">
            <span class="font-semibold">{{ t('accounting.conflict.lineN', { n: i + 1 }) }}</span>
            <span class="badge badge-sm status-pill" :class="p.state === 'same' ? 'pstatus-archived' : 'pstatus-on_hold'">{{ stateText(p) }}</span>
          </p>
          <div class="grid sm:grid-cols-2 gap-2">
            <div v-for="side in (['mine', 'theirs'] as const)" :key="side" class="rounded-box bg-base-200 px-3 py-2 min-w-0 text-sm">
              <p class="text-meta muted sm:sr-only">{{ t(side === 'mine' ? 'accounting.conflict.mineColumn' : 'accounting.conflict.theirsColumn') }}</p>
              <template v-if="p[side]">
                <p class="break-words whitespace-pre-line">
                  <mark v-if="p.changed.includes('description')" class="diff-mark">{{ p[side]!.description.trim() || t('accounting.conflict.empty') }}</mark>
                  <span v-else class="font-semibold">{{ p[side]!.description.trim() || t('accounting.conflict.empty') }}</span>
                </p>
                <p class="text-meta num">
                  <mark v-if="p.changed.includes('quantity')" class="diff-mark">{{ parts(p[side]!).quantity }}</mark><span v-else>{{ parts(p[side]!).quantity }}</span>
                  ×
                  <mark v-if="p.changed.includes('unitPrice')" class="diff-mark">{{ parts(p[side]!).unitPrice }}</mark><span v-else>{{ parts(p[side]!).unitPrice }}</span>
                  <template v-if="showDiscount(p)">
                    ·
                    <mark v-if="p.changed.includes('discountPercent')" class="diff-mark">{{ parts(p[side]!).discountPercent }}</mark><span v-else>{{ parts(p[side]!).discountPercent }}</span>
                  </template>
                </p>
                <p class="text-meta">
                  <span class="muted">{{ t('accounting.document.tax') }}: </span>
                  <mark v-if="p.changed.includes('tax')" class="diff-mark">{{ parts(p[side]!).tax }}</mark><span v-else>{{ parts(p[side]!).tax }}</span>
                </p>
              </template>
              <p v-else class="text-meta muted italic">{{ t(side === 'mine' ? 'accounting.conflict.notInMine' : 'accounting.conflict.notInTheirs') }}</p>
            </div>
          </div>
        </li>
      </ol>
    </div>
  </details>
</template>

<script setup lang="ts">
// An issued invoice or credit note, or a quote that was sent (accepted, rejected), as a document to read — not a form:
// selectable text, the parties as they were frozen (a quote names its client), the dates it has, the lines in a
// compact table (stacked on a phone), the server's totals and, only when they exist, the bank account, the second
// language and the notes. Nothing is computed here: every amount is the server's.
import type { DocumentLine, DocumentTotals, PartySnapshot } from '~/utils/documents'
import { bankOption, groupedIban } from '~/utils/documents'

const props = defineProps<{
  kind: 'invoice' | 'quote'
  doc: DocumentTotals & {
    currency: string, issueDate: string | null, operationDate?: string | null, dueDate?: string | null, validUntil?: string | null
    notes: string | null, secondLocale: 'es' | 'en' | null, bankAccountId: string | null, legalEntity: { id: string, name: string }
    client: { name: string, legalName: string | null, taxId: string | null }
    issuer?: PartySnapshot | null, customer?: PartySnapshot | null
  }
}>()
const { t, locale } = useI18n()
const { money, day } = useFormat()

// The account printed on the document (by id: its name and IBAN come from the company's accounts).
const { data: banks, error: banksError, refresh: refreshBanks } = await useFetch<{ id: string, name: string, iban: string | null }[]>(
  () => `/api/v1/legal-entities/${props.doc.legalEntity.id}/bank-accounts`, { default: () => [], immediate: !!props.doc.bankAccountId },
)
const bank = computed(() => banks.value.find(b => b.id === props.doc.bankAccountId) ?? null)

const dates = computed(() => [
  { label: t('accounting.document.issueDate'), value: props.doc.issueDate },
  { label: t('accounting.document.operationDate'), value: props.doc.operationDate },
  props.kind === 'invoice' ? { label: t('accounting.document.dueDate'), value: props.doc.dueDate } : { label: t('accounting.quotes.validUntil'), value: props.doc.validUntil },
].filter(d => d.value))

/** A line's tax by the names the server gave its groups (a rate with its percentage, or the «no tax» reason). */
const taxNames = computed(() => {
  const m = new Map<string, string>()
  for (const g of props.doc.taxGroups) {
    if (g.kind === 'rate' && g.taxRateId) m.set(`r:${g.taxRateId}`, `${g.name ?? ''} ${formatPercent(g.percent!, locale.value)}`.trim())
    if (g.kind === 'exempt' && g.taxExemptionId) m.set(`e:${g.taxExemptionId}`, t('accounting.document.exemptShort', { name: g.name ?? '—' }))
  }
  return m
})
// The rate keeps its «%» (a non-breaking space): a narrow tax column never leaves it alone on a line.
const taxOf = (l: DocumentLine) => ((l.taxRateId ? taxNames.value.get(`r:${l.taxRateId}`) : l.taxExemptionId ? taxNames.value.get(`e:${l.taxExemptionId}`) : null) ?? '—').replace(/ %$/, '\u00A0%')
const qty = (q: string) => new Intl.NumberFormat(locale.value, { maximumFractionDigits: 3 }).format(Number(q))
const qtyUnit = (l: DocumentLine) => t(`accounting.document.unitCount.${l.unit}`, { n: qty(l.quantity) }, Math.abs(Number(l.quantity)) === 1 ? 1 : 2)
const hasDiscount = computed(() => props.doc.lines.some(l => l.discountPercent && Number(l.discountPercent) !== 0))

const address = (p: PartySnapshot) => [p.addressLine1, p.addressLine2, [p.postalCode, p.city].filter(Boolean).join(' '), p.region, p.country].filter(Boolean).join(', ')
const parties = computed(() => (props.doc.issuer || props.doc.customer
  ? [[t('accounting.issue.issuer'), props.doc.issuer], [t('accounting.issue.customer'), props.doc.customer]] as const
  : null))
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="h-doc-read">
    <div class="card-body gap-5">
      <h2 id="h-doc-read" class="section-title">{{ t('accounting.document.read') }}</h2>

      <div class="grid sm:grid-cols-2 gap-x-6 gap-y-4 text-sm">
        <template v-if="parties">
          <div v-for="[label, p] in parties" :key="label">
            <h3 class="text-meta muted font-semibold uppercase tracking-wide">{{ label }}</h3>
            <template v-if="p">
              <p class="font-semibold mt-1">{{ p.legalName ?? p.name }}</p>
              <p v-if="p.taxId">{{ t('accounting.issue.taxId') }}: <span class="num">{{ p.taxId }}</span></p>
              <p v-if="address(p)">{{ address(p) }}</p>
              <p v-if="p.registryText" class="text-meta muted">{{ p.registryText }}</p>
            </template>
          </div>
        </template>
        <div v-else>
          <h3 class="text-meta muted font-semibold uppercase tracking-wide">{{ t('common.client') }}</h3>
          <p class="font-semibold mt-1">{{ doc.client.legalName ?? doc.client.name }}</p>
          <p v-if="doc.client.taxId">{{ t('accounting.issue.taxId') }}: <span class="num">{{ doc.client.taxId }}</span></p>
        </div>
        <dl v-if="dates.length" class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 content-start" :class="{ 'sm:col-span-2': parties }">
          <template v-for="d in dates" :key="d.label">
            <dt class="muted">{{ d.label }}</dt><dd class="font-semibold">{{ day(d.value) }}</dd>
          </template>
        </dl>
      </div>

      <div>
        <h3 id="h-doc-lines" class="sr-only">{{ t('accounting.document.lines') }}</h3>
        <!-- A phone reads each line as a short block; a wider screen gets the table. -->
        <ul class="sm:hidden rows text-sm" aria-labelledby="h-doc-lines">
          <li v-for="(l, i) in doc.lines" :key="l.id ?? i" class="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3">
            <span class="whitespace-pre-line">{{ l.description }}</span>
            <span class="num font-semibold text-right whitespace-nowrap">{{ money(l.net, doc.currency) }}</span>
            <span class="col-span-2 text-meta muted num mt-0.5">{{ qtyUnit(l) }} × {{ money(l.unitPrice, doc.currency) }}<template v-if="l.discountPercent && Number(l.discountPercent) !== 0"> − {{ plainDecimal(l.discountPercent) }} %</template> · {{ taxOf(l) }}</span>
          </li>
        </ul>
        <table class="max-sm:hidden w-full text-sm" aria-labelledby="h-doc-lines">
          <thead>
            <tr class="text-left text-meta muted border-b border-(--edge)">
              <th scope="col" class="font-semibold py-2 pr-3">{{ t('accounting.document.description') }}</th>
              <th scope="col" class="font-semibold py-2 px-3 text-right whitespace-nowrap">{{ t('accounting.document.quantity') }}</th>
              <th scope="col" class="font-semibold py-2 px-3 text-right whitespace-nowrap">{{ t('accounting.document.unitPrice') }}</th>
              <th v-if="hasDiscount" scope="col" class="font-semibold py-2 px-3 text-right whitespace-nowrap"><abbr :title="t('accounting.document.lineDiscountTitle')" class="no-underline">{{ t('accounting.document.lineDiscountShort') }}</abbr></th>
              <th scope="col" class="font-semibold py-2 px-3 whitespace-nowrap min-w-32">{{ t('accounting.document.tax') }}</th>
              <th scope="col" class="font-semibold py-2 pl-3 text-right whitespace-nowrap">{{ t('accounting.document.lineAmount') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(l, i) in doc.lines" :key="l.id ?? i" class="border-b border-[var(--line)] align-top">
              <td class="py-2.5 pr-3 whitespace-pre-line">{{ l.description }}</td>
              <td class="py-2.5 px-3 text-right num whitespace-nowrap">{{ qtyUnit(l) }}</td>
              <td class="py-2.5 px-3 text-right num whitespace-nowrap">{{ money(l.unitPrice, doc.currency) }}</td>
              <td v-if="hasDiscount" class="py-2.5 px-3 text-right num whitespace-nowrap">{{ l.discountPercent && Number(l.discountPercent) !== 0 ? `${plainDecimal(l.discountPercent)} %` : '—' }}</td>
              <td class="py-2.5 px-3">{{ taxOf(l) }}</td>
              <td class="py-2.5 pl-3 text-right num font-semibold whitespace-nowrap">{{ money(l.net, doc.currency) }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="grid xl:grid-cols-[minmax(0,1fr)_20rem] gap-x-8 gap-y-5 items-start">
        <dl class="grid sm:grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-0.5 sm:gap-y-2 text-sm content-start max-xl:order-2 [&>dd]:max-sm:mb-2">
          <template v-if="doc.bankAccountId">
            <dt class="muted">{{ t('accounting.document.bankAccount') }}</dt>
            <dd>
              <template v-if="bank">{{ bankOption(bank) }}<span v-if="bank.iban" class="block text-meta muted num break-words">{{ groupedIban(bank.iban) }}</span></template>
              <LoadError v-else-if="banksError" compact :text="t('accounting.document.banksFailed')" @retry="refreshBanks()" />
              <template v-else>—</template>
            </dd>
          </template>
          <template v-if="doc.secondLocale">
            <dt class="muted">{{ t('accounting.document.secondLocale') }}</dt><dd>{{ t(`accounting.document.secondLocales.${doc.secondLocale}`) }}</dd>
          </template>
          <template v-if="doc.notes">
            <dt class="muted">{{ t('accounting.document.notes') }}</dt><dd class="whitespace-pre-line">{{ doc.notes }}</dd>
          </template>
        </dl>
        <TotalsBox flat :totals="doc" :currency="doc.currency" class="xl:border-l xl:border-(--edge) xl:pl-6" />
      </div>
    </div>
  </section>
</template>

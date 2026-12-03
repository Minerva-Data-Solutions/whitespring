<script setup lang="ts">
// Comptabilitat › Vendes (accounting-treasury OR-1): invoices, quotes and the catalogue, the tabs that were on
// /accounting until v0.28.0. Only with the accounting flag; anyone else gets a 404, like /finance.
const { t } = useI18n()
const me = useMe()
useHead({ title: `${t('accounting.pages.sales.title')} · ${t('accounting.title')}` })
if (!me.value?.canManageAccounting) throw createError({ statusCode: 404, statusMessage: 'not_found' })

const tabs = ['invoices', 'quotes', 'catalog'] as const
const tab = usePageTab('accounting.salesTab', tabs, ['legalEntityId', 'status', 'paymentStatus', 'from', 'to', 'q', 'new'])
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('accounting.pages.sales.title')" :subtitle="t('accounting.pages.sales.subtitle')" />

    <div v-more role="tablist" class="tabs tabs-border" :aria-label="t('accounting.pages.sales.title')" @keydown="tabKeydown($event, tabs, tab, k => (tab = k))">
      <button v-for="k in tabs" :id="`accounting-tab-${k}`" :key="k" role="tab" class="tab" :class="{ 'tab-active': tab === k }" :aria-selected="tab === k" :aria-controls="`accounting-panel-${k}`" :tabindex="tab === k ? 0 : -1" @click="tab = k">
        {{ t(`accounting.tabs.${k}`) }}
      </button>
    </div>

    <div v-if="tab === 'invoices'" id="accounting-panel-invoices" role="tabpanel" aria-labelledby="accounting-tab-invoices">
      <AccountingInvoices />
    </div>
    <div v-else-if="tab === 'quotes'" id="accounting-panel-quotes" role="tabpanel" aria-labelledby="accounting-tab-quotes">
      <AccountingQuotes />
    </div>
    <div v-else-if="tab === 'catalog'" id="accounting-panel-catalog" role="tabpanel" aria-labelledby="accounting-tab-catalog">
      <AccountingCatalog />
    </div>
  </div>
</template>

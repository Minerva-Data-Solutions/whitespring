<script setup lang="ts">
// Accounting (v0.26.0, accounting-invoicing): only with the accounting flag; anyone else gets a 404, like /finance.
// Tabs: «Factures» (OR-3), «Pressupostos» (OR-8), «Despeses» (accounting-expenses OR-2), «Proveïdors» (accounting-expenses
// OR-1), «Recurrents» (accounting-expenses OR-6), «Actius» (accounting-assets OR-3), «Catàleg» (OR-2) and «Configuració»
// (OR-1, OR-2).
const { t } = useI18n()
const me = useMe()
useHead({ title: t('accounting.title') })
if (!me.value?.canManageAccounting) throw createError({ statusCode: 404, statusMessage: 'not_found' })

const tabs = ['invoices', 'quotes', 'expenses', 'suppliers', 'recurring', 'assets', 'catalog', 'config'] as const
const tab = usePersistedRef<typeof tabs[number]>('accounting.tab', 'invoices')
if (!tabs.includes(tab.value)) tab.value = 'invoices'
// `?tab=` opens that tab and `?clientId=` filters its list (the client page's links). Both apply now (server render)
// and again once the stored choices come back; then they leave the address, so a reload keeps what the person chose.
const route = useRoute()
const askedTab = tabs.find(k => k === route.query.tab)
const applyTab = () => { if (askedTab) tab.value = askedTab }
applyTab()
onMounted(() => {
  applyTab()
  if (route.query.tab !== undefined || route.query.clientId !== undefined) {
    const query = { ...route.query }
    delete query.tab
    delete query.clientId
    void navigateTo({ query }, { replace: true })
  }
})
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('accounting.title')" :subtitle="t('accounting.subtitle')" />

    <div v-more role="tablist" class="tabs tabs-border" :aria-label="t('accounting.title')" @keydown="tabKeydown($event, tabs, tab, k => (tab = k))">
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
    <div v-else-if="tab === 'expenses'" id="accounting-panel-expenses" role="tabpanel" aria-labelledby="accounting-tab-expenses">
      <AccountingExpenses />
    </div>
    <div v-else-if="tab === 'suppliers'" id="accounting-panel-suppliers" role="tabpanel" aria-labelledby="accounting-tab-suppliers">
      <AccountingSuppliers />
    </div>
    <div v-else-if="tab === 'recurring'" id="accounting-panel-recurring" role="tabpanel" aria-labelledby="accounting-tab-recurring">
      <AccountingRecurring />
    </div>
    <div v-else-if="tab === 'assets'" id="accounting-panel-assets" role="tabpanel" aria-labelledby="accounting-tab-assets">
      <AccountingAssets />
    </div>
    <div v-else-if="tab === 'catalog'" id="accounting-panel-catalog" role="tabpanel" aria-labelledby="accounting-tab-catalog">
      <AccountingCatalog />
    </div>
    <div v-else-if="tab === 'config'" id="accounting-panel-config" role="tabpanel" aria-labelledby="accounting-tab-config">
      <AccountingSettings />
    </div>
  </div>
</template>

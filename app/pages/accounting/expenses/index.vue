<script setup lang="ts">
// Comptabilitat › Despeses (accounting-treasury OR-1): expenses, suppliers, recurring expenses and assets, the tabs
// that were on /accounting until v0.28.0. Only with the accounting flag; anyone else gets a 404, like /finance.
const { t } = useI18n()
const me = useMe()
useHead({ title: `${t('accounting.pages.expenses.title')} · ${t('accounting.title')}` })
if (!me.value?.canManageAccounting) throw createError({ statusCode: 404, statusMessage: 'not_found' })

const tabs = ['expenses', 'suppliers', 'recurring', 'assets'] as const
const tab = usePageTab('accounting.expensesTab', tabs, ['legalEntityId', 'supplierId', 'categoryId', 'projectId', 'payment', 'status', 'needsReview', 'noReceipt', 'incomplete', 'includeArchived', 'from', 'to', 'q'])
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('accounting.pages.expenses.title')" :subtitle="t('accounting.pages.expenses.subtitle')" />

    <div v-more role="tablist" class="tabs tabs-border" :aria-label="t('accounting.pages.expenses.title')" @keydown="tabKeydown($event, tabs, tab, k => (tab = k))">
      <button v-for="k in tabs" :id="`accounting-tab-${k}`" :key="k" role="tab" class="tab" :class="{ 'tab-active': tab === k }" :aria-selected="tab === k" :aria-controls="`accounting-panel-${k}`" :tabindex="tab === k ? 0 : -1" @click="tab = k">
        {{ t(`accounting.tabs.${k}`) }}
      </button>
    </div>

    <div v-if="tab === 'expenses'" id="accounting-panel-expenses" role="tabpanel" aria-labelledby="accounting-tab-expenses">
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
  </div>
</template>

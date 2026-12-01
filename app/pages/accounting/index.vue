<script setup lang="ts">
// Accounting (v0.24.0, accounting-invoicing): only with the accounting flag; anyone else gets a 404, like /finance.
// Tabs so far: «Catàleg» (OR-2) and «Configuració» (OR-1, OR-2); invoices and quotes arrive as their own tabs.
const { t } = useI18n()
const me = useMe()
useHead({ title: t('accounting.title') })
if (!me.value?.canManageAccounting) throw createError({ statusCode: 404, statusMessage: 'not_found' })

const tabs = ['catalog', 'config'] as const
const tab = usePersistedRef<typeof tabs[number]>('accounting.tab', 'catalog')
if (!tabs.includes(tab.value)) tab.value = 'catalog'
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('accounting.title')" :subtitle="t('accounting.subtitle')" />

    <div v-more role="tablist" class="tabs tabs-border" :aria-label="t('accounting.title')" @keydown="tabKeydown($event, tabs, tab, k => (tab = k))">
      <button v-for="k in tabs" :id="`accounting-tab-${k}`" :key="k" role="tab" class="tab" :class="{ 'tab-active': tab === k }" :aria-selected="tab === k" :aria-controls="`accounting-panel-${k}`" :tabindex="tab === k ? 0 : -1" @click="tab = k">
        {{ t(`accounting.tabs.${k}`) }}
      </button>
    </div>

    <div v-if="tab === 'catalog'" id="accounting-panel-catalog" role="tabpanel" aria-labelledby="accounting-tab-catalog">
      <AccountingCatalog />
    </div>
    <div v-else-if="tab === 'config'" id="accounting-panel-config" role="tabpanel" aria-labelledby="accounting-tab-config">
      <AccountingSettings />
    </div>
  </div>
</template>

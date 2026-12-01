<script setup lang="ts">
// Accounting (v0.24.0, accounting-invoicing): only with the accounting flag; anyone else gets a 404, like /finance.
// OR-1 brings «Configuració»; invoices, quotes and the catalogue arrive as their own tabs.
const { t } = useI18n()
const me = useMe()
useHead({ title: t('accounting.title') })
if (!me.value?.canManageAccounting) throw createError({ statusCode: 404, statusMessage: 'not_found' })

const tabs = ['config'] as const
const tab = usePersistedRef<typeof tabs[number]>('accounting.tab', 'config')
if (!tabs.includes(tab.value)) tab.value = 'config'
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('accounting.title')" :subtitle="t('accounting.subtitle')" />

    <div v-more role="tablist" class="tabs tabs-border" :aria-label="t('accounting.title')" @keydown="tabKeydown($event, tabs, tab, k => (tab = k))">
      <button v-for="k in tabs" :id="`accounting-tab-${k}`" :key="k" role="tab" class="tab" :class="{ 'tab-active': tab === k }" :aria-selected="tab === k" :aria-controls="`accounting-panel-${k}`" :tabindex="tab === k ? 0 : -1" @click="tab = k">
        {{ t(`accounting.tabs.${k}`) }}
      </button>
    </div>

    <div v-if="tab === 'config'" id="accounting-panel-config" role="tabpanel" aria-labelledby="accounting-tab-config">
      <AccountingSettings />
    </div>
  </div>
</template>

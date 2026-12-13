<script setup lang="ts">
// Comptabilitat › Vendes (accounting-treasury OR-1): invoices, quotes and the catalogue, the tabs that were on
// /accounting until v0.28.0. Only with the accounting flag; anyone else gets a 404, like /finance.
const { t } = useI18n()
const me = useMe()
useHead({ title: `${t('accounting.pages.sales.title')} · ${t('accounting.title')}` })
if (!me.value?.canManageAccounting) throw createError({ statusCode: 404, statusMessage: 'not_found' })

const tabs = ['invoices', 'quotes', 'recurring', 'catalog'] as const
const tab = usePageTab('accounting.salesTab', tabs, [...Object.keys(invoiceFilters()), 'new'])
// The sales tabs are local state. Links between contracts use the router, so guard both paths.
const { dirty } = provideUnsaved()
const discard = useDiscard()
async function selectTab(next: typeof tabs[number]) {
  if (next === tab.value) return
  if (!dirty.value || await discard(true)) tab.value = next
  else void nextTick(() => document.getElementById(`accounting-tab-${tab.value}`)?.focus())
}
onBeforeRouteUpdate((to, from) => to.query.recurringId === from.query.recurringId || discard(dirty.value))
onBeforeRouteLeave(() => discard(dirty.value))
const onUnload = (e: BeforeUnloadEvent) => { if (dirty.value) e.preventDefault() }
onMounted(() => window.addEventListener('beforeunload', onUnload))
onBeforeUnmount(() => window.removeEventListener('beforeunload', onUnload))

// A notice can arrive while another sales tab is already open. Keep the selected contract in the address for
// reloads and Back, and remove it once the person leaves its tab.
const route = useRoute()
watch(() => route.query.recurringId, (id) => { if (id) tab.value = 'recurring' }, { immediate: true })
watch(tab, (k) => {
  if (k !== 'recurring' && route.query.recurringId) void navigateTo({ query: {} }, { replace: true })
})
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('accounting.pages.sales.title')" :subtitle="t('accounting.pages.sales.subtitle')" />

    <div v-more role="tablist" class="tabs tabs-border max-sm:grid! max-sm:grid-cols-2 max-sm:gap-y-1" :aria-label="t('accounting.pages.sales.title')" @keydown="tabKeydown($event, tabs, tab, selectTab)">
      <button v-for="k in tabs" :id="`accounting-tab-${k}`" :key="k" role="tab" class="tab max-sm:px-1! max-sm:h-10! max-sm:whitespace-normal! max-sm:text-center" :class="{ 'tab-active': tab === k }" :aria-selected="tab === k" :aria-controls="`accounting-panel-${k}`" :tabindex="tab === k ? 0 : -1" @click="selectTab(k)">
        {{ k === 'recurring' ? t('recurringInvoices.title') : t(`accounting.tabs.${k}`) }}
      </button>
    </div>

    <div v-if="tab === 'invoices'" id="accounting-panel-invoices" role="tabpanel" aria-labelledby="accounting-tab-invoices">
      <AccountingInvoices />
    </div>
    <div v-else-if="tab === 'quotes'" id="accounting-panel-quotes" role="tabpanel" aria-labelledby="accounting-tab-quotes">
      <AccountingQuotes />
    </div>
    <div v-else-if="tab === 'recurring'" id="accounting-panel-recurring" role="tabpanel" aria-labelledby="accounting-tab-recurring">
      <AccountingRecurringInvoices />
    </div>
    <div v-else-if="tab === 'catalog'" id="accounting-panel-catalog" role="tabpanel" aria-labelledby="accounting-tab-catalog">
      <AccountingCatalog />
    </div>
  </div>
</template>

<script setup lang="ts">
// Comptabilitat › Inici (accounting-treasury OR-1, provisional until OR-5 brings the dashboard). Only with the
// accounting flag; anyone else gets a 404, like /finance. The tabs that lived here until v0.28.0 now have pages of
// their own: an old link (`/accounting?tab=…`, also with `clientId`, as in notifications already sent and bookmarks)
// is sent on, replacing the address, to the page that has that tab; «config» is the settings page.
definePageMeta({
  middleware: [(to) => {
    const tab = typeof to.query.tab === 'string' ? to.query.tab : ''
    const owner: Record<string, string> = {
      invoices: '/accounting/sales', quotes: '/accounting/sales', catalog: '/accounting/sales',
      expenses: '/accounting/expenses', suppliers: '/accounting/expenses', recurring: '/accounting/expenses', assets: '/accounting/expenses',
      config: '/accounting/settings',
    }
    const path = owner[tab]
    if (!path) return
    const query = { ...to.query }
    if (tab === 'config') delete query.tab
    return navigateTo({ path, query, hash: to.hash }, { replace: true })
  }],
})

const { t } = useI18n()
const me = useMe()
useHead({ title: `${t('accounting.pages.home.title')} · ${t('accounting.title')}` })
if (!me.value?.canManageAccounting) throw createError({ statusCode: 404, statusMessage: 'not_found' })
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('accounting.pages.home.title')" :subtitle="t('accounting.pages.home.subtitle')" />
    <section class="card bg-base-100">
      <EmptyState icon="pie" :title="t('accounting.pages.home.soonTitle')" :text="t('accounting.pages.home.soonText')">
        <NuxtLink to="/accounting/sales" class="btn btn-sm">{{ t('nav.accountingSales') }}</NuxtLink>
        <NuxtLink to="/accounting/expenses" class="btn btn-sm">{{ t('nav.accountingExpenses') }}</NuxtLink>
      </EmptyState>
    </section>
  </div>
</template>

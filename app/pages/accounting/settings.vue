<script setup lang="ts">
// Comptabilitat › Configuració (accounting-treasury OR-1): the companies, taxes, series, accounts and categories, the
// «Configuració» tab that was on /accounting until v0.28.0. Only with the accounting flag; anyone else gets a 404.
const { t } = useI18n()
const me = useMe()
useHead({ title: `${t('accounting.pages.settings.title')} · ${t('accounting.title')}` })
if (!me.value?.canManageAccounting) throw createError({ statusCode: 404, statusMessage: 'not_found' })
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('accounting.pages.settings.title')" :subtitle="t('accounting.pages.settings.subtitle')" />
    <AccountingSettings />
  </div>
</template>

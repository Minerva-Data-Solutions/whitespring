<script setup lang="ts">
// An invoice draft (accounting-invoicing OR-3): edit the header and the lines, see the server's totals, delete it.
// Only with the accounting flag; anyone else gets a 404, like /accounting.
import type { InvoiceDocument } from '~/utils/documents'

const { t } = useI18n()
const route = useRoute()
const me = useMe()
const toasts = useToasts()
const { confirm } = useConfirm()
if (!me.value?.canManageAccounting) throw createError({ statusCode: 404, statusMessage: 'not_found' })
const id = String(route.params.id)
const { data: invoice, error, refresh } = await useFetch<InvoiceDocument>(`/api/v1/invoices/${id}` as string)
useHead({ title: () => invoice.value ? t('accounting.invoices.draftOf', { client: invoice.value.client.name }) : t('accounting.tabs.invoices') })

const saving = ref(false)
async function save(body: Record<string, unknown>) {
  if (!invoice.value) return
  saving.value = true
  try {
    invoice.value = await $fetch<InvoiceDocument>(`/api/v1/invoices/${id}` as string, { method: 'PATCH', body: { ...body, version: invoice.value.version } })
    toasts.success(t('common.saved'))
  }
  catch (e) { toasts.error(e) }
  finally { saving.value = false }
}

async function remove() {
  if (!invoice.value) return
  if (!await confirm({ title: t('accounting.invoices.deleteTitle'), text: t('accounting.invoices.deleteText'), confirmLabel: t('accounting.invoices.delete'), danger: true })) return
  try {
    await $fetch(`/api/v1/invoices/${id}` as string, { method: 'DELETE', query: { version: invoice.value.version } })
    toasts.success(t('accounting.invoices.deleted'))
    await navigateTo('/accounting')
  }
  catch (e) { toasts.error(e) }
}
const statusClass = { draft: 'pstatus-draft', issued: 'pstatus-active', cancelled: 'pstatus-archived' } as const
</script>

<template>
  <PageError v-if="error" :error="error" :back="{ to: '/accounting', label: t('accounting.title') }" @retry="refresh()" />
  <div v-else-if="invoice" class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('accounting.invoices.draftTitle')" :back="{ to: '/accounting', label: t('accounting.title') }">
      {{ invoice.client.name }} · {{ invoice.legalEntity.name }}
      <template #actions>
        <span class="badge status-pill" :class="statusClass[invoice.status]">{{ t(`accounting.invoices.status.${invoice.status}`) }}</span>
        <button v-if="invoice.status === 'draft'" type="button" class="btn btn-ghost btn-sm text-error" @click="remove"><AppIcon name="trash" :size="16" />{{ t('accounting.invoices.delete') }}</button>
      </template>
    </PageHeader>
    <p v-if="invoice.status !== 'draft'" class="text-sm">{{ t('accounting.invoices.lockedHelp') }}</p>
    <DocumentEditor kind="invoice" :doc="invoice" :readonly="invoice.status !== 'draft'" :calc-extra="{ invoiceId: invoice.id }" :saving="saving" @save="save" />
  </div>
</template>

<script setup lang="ts">
// A new asset (accounting-assets OR-3): AssetForm with the server's schedule while typing. «Registra» saves it with the
// next inventory number of its company and opens it; a life outside the category's range is said after saving (it is
// saved anyway). Only with the accounting flag; anyone else gets a 404, like /accounting.
import type { AssetSaved } from '~/utils/assets'

const { t } = useI18n()
const me = useMe()
const toasts = useToasts()
const message = useErrorMessage()
if (!me.value?.canManageAccounting) throw createError({ statusCode: 404, statusMessage: 'not_found' })
useHead({ title: t('accounting.assets.new') })

const dirty = ref(false)
const done = ref(false)
const saving = ref(false)
const saveError = shallowRef<{ code: string, message: string } | null>(null)
useLeaveGuard(() => dirty.value && !done.value)
const key = newKey()

async function save(body: Record<string, unknown>) {
  saving.value = true
  saveError.value = null
  try {
    const a = await $fetch<AssetSaved>('/api/v1/assets' as string, { method: 'POST', body, headers: { 'Idempotency-Key': key } })
    done.value = true
    toasts.success(t('accounting.assets.recorded', { number: a.inventoryNumber }))
    if (a.warnings.length) toasts.warning(t('accounting.assets.savedOutOfRange'))
    await navigateTo(`/accounting/assets/${a.id}`)
    return true
  }
  catch (e) {
    saveError.value = { code: errorCode(e), message: message(e) }
    return false
  }
  finally { saving.value = false }
}
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('accounting.assets.new')" :back="{ to: '/accounting/expenses?tab=assets', label: t('accounting.assets.backList') }" />
    <AssetForm :asset="null" :saving="saving" :save-error="saveError" :on-save="save" @dirty="dirty = $event" />
  </div>
</template>

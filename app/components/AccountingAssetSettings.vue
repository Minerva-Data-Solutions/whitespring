<script setup lang="ts">
// Accounting → Configuració → Amortització (accounting-assets OR-1): how the first and the disposal month of the
// company's assets count (by days or whole) and the expense cost from which converting an expense into an asset is
// suggested. Everyone with the accounting flag reads it; only an admin changes it (the API decides). Changing the
// proration recalculates every schedule of the company, so «Desa» asks first (the server still refuses it with
// `409 period_closed` if a schedule reaches the closed period).
interface Settings { legalEntityId: string, currency: string, proration: 'daily' | 'whole_month', suggestThreshold: string | null }

const PRORATIONS = ['daily', 'whole_month'] as const
const props = defineProps<{ entityId: string, canEdit: boolean }>()
const { t, locale } = useI18n()
const toasts = useToasts()
const { confirm } = useConfirm()

const { data: settings, refresh, error } = await useFetch<Settings>(() => `/api/v1/legal-entities/${props.entityId}/asset-settings`)
const form = reactive({ proration: 'daily' as Settings['proration'], threshold: '' })
watch(settings, (s) => {
  if (!s) return
  Object.assign(form, { proration: s.proration, threshold: plainDecimal(s.suggestThreshold) })
}, { immediate: true })

const saving = ref(false)
async function save() {
  if (settings.value && form.proration !== settings.value.proration && !await confirm({
    title: t('accounting.assetSettings.confirmTitle'),
    text: t('accounting.assetSettings.confirmText', { proration: t(`accounting.assetSettings.prorations.${form.proration}`) }),
    confirmLabel: t('accounting.assetSettings.confirm'),
  })) return
  saving.value = true
  try {
    await $fetch<unknown>(`/api/v1/legal-entities/${props.entityId}/asset-settings` as string, {
      method: 'PUT',
      body: { proration: form.proration, suggestThreshold: form.threshold.trim() ? toApiAmount(form.threshold) : null },
    })
    toasts.success(t('common.saved'))
    await refresh()
  }
  catch (e) { toasts.error(e) }
  finally { saving.value = false }
}
</script>

<template>
  <section id="cfg-depreciation" class="card bg-base-100 scroll-mt-20" aria-labelledby="h-depreciation">
    <div class="card-body gap-3">
      <div><h2 id="h-depreciation" class="section-title">{{ t('accounting.assetSettings.title') }}</h2><p class="text-sm muted mt-1">{{ t('accounting.assetSettings.help') }}</p></div>
      <LoadError v-if="error" compact @retry="refresh()" />
      <template v-else-if="settings">
        <p v-if="!canEdit" class="font-semibold">
          {{ t('accounting.assetSettings.current', {
            proration: t(`accounting.assetSettings.prorations.${settings.proration}`),
            threshold: settings.suggestThreshold ? t('accounting.assetSettings.thresholdOf', { amount: formatMoney(settings.suggestThreshold, settings.currency, locale) }) : t('accounting.assetSettings.noThreshold'),
          }) }}
        </p>
        <form v-else class="grid sm:grid-cols-2 gap-3" v-submit="save">
          <fieldset class="form-control sm:col-span-2" aria-describedby="depreciation-proration-help">
            <legend class="label">{{ t('accounting.assetSettings.proration') }}</legend>
            <div class="flex flex-wrap gap-x-5 gap-y-1">
              <label v-for="p in PRORATIONS" :key="p" class="flex items-center gap-2 cursor-pointer text-sm min-h-8">
                <input v-model="form.proration" type="radio" name="asset-proration" :value="p" class="radio radio-sm">{{ t(`accounting.assetSettings.prorations.${p}`) }}
              </label>
            </div>
            <span id="depreciation-proration-help" class="text-meta muted">{{ t('accounting.assetSettings.prorationHelp') }}</span>
          </fieldset>
          <label class="form-control sm:col-span-2"><span class="label">{{ t('accounting.assetSettings.threshold') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
            <span class="flex items-center gap-2"><input v-model="form.threshold" inputmode="decimal" :pattern="AMOUNT_PATTERN" class="input input-sm w-36 num" aria-describedby="depreciation-threshold-help"><span aria-hidden="true">{{ settings.currency }}</span></span>
            <span id="depreciation-threshold-help" class="text-meta muted">{{ t('accounting.assetSettings.thresholdHelp', { currency: settings.currency }) }}</span>
          </label>
          <div class="sm:col-span-2"><button class="btn btn-primary btn-sm" :disabled="saving" :aria-busy="saving">{{ t('common.save') }}</button></div>
        </form>
      </template>
    </div>
  </section>
</template>

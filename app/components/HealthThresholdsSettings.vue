<script setup lang="ts">
// Settings → «Salut dels projectes» (v0.30.0, project-health OR-6, admin): the thresholds of PATCH /settings that still drive a signal
// (`healthThresholds`, with the settings' `version`). «Restaura els valors per defecte» sends null: the server puts the
// defaults back. The server validates (B8); the fields only help.
import { DEFAULT_HEALTH_THRESHOLDS, type HealthThresholdValues } from '~~/shared/utils/health-thresholds'
type Key = keyof HealthThresholdValues
type WithHealth = Settings & { healthThresholds?: HealthThresholdValues, version?: number }
const { t } = useI18n()
const toasts = useToasts()
const settings = useSettings()
// visual-redesign 03: the budget margin and the «due soon» thresholds no longer drive any signal; the server still
// accepts and keeps them (API compatibility), so the form carries them through untouched and no longer shows them.
const FIELDS: { key: Key, min: number, max: number }[] = [
  { key: 'inactiveDays', min: 1, max: 365 }, { key: 'requestWorkdays', min: 0, max: 60 }, { key: 'blockedWorkdays', min: 0, max: 60 },
]
const current = computed(() => settings.value as WithHealth | null)
const form = reactive<HealthThresholdValues>({ ...DEFAULT_HEALTH_THRESHOLDS })
const fill = () => Object.assign(form, current.value?.healthThresholds ?? DEFAULT_HEALTH_THRESHOLDS)
watch(() => current.value?.healthThresholds, fill, { immediate: true })
const saving = ref(false)
async function save(values: HealthThresholdValues | null) {
  saving.value = true
  try {
    settings.value = await $fetch<WithHealth>('/api/v1/settings' as string, { method: 'PATCH', body: { healthThresholds: values, version: current.value?.version } })
    fill()
    toasts.success(values ? t('common.saved') : t('health.settings.restored'))
  }
  catch (e) {
    toasts.error(e)
    // Someone else changed the settings: show what is there now.
    if ((e as { data?: { data?: { code?: string } } })?.data?.data?.code === 'stale' || (e as { statusCode?: number }).statusCode === 409) {
      settings.value = await $fetch<WithHealth>('/api/v1/settings').catch(() => settings.value as WithHealth)
      fill()
    }
  }
  finally { saving.value = false }
}
</script>

<template>
  <form class="card bg-base-100" data-health-settings @submit.prevent="save({ ...form })">
    <div class="card-body gap-5">
      <p class="text-sm muted">{{ t('health.settings.intro') }}</p>
      <div class="grid @lg:grid-cols-2 gap-4">
        <label v-for="f in FIELDS" :key="f.key" class="form-control">
          <span class="label">{{ t(`health.settings.${f.key}`) }}</span>
          <input v-model.number="form[f.key]" type="number" required step="1" :min="f.min" :max="f.max" class="input input-sm w-32" :aria-describedby="`health-${f.key}-help`">
          <span :id="`health-${f.key}-help`" class="text-meta muted mt-1">{{ t(`health.settings.${f.key}Help`) }} {{ t('health.settings.defaultValue', { n: DEFAULT_HEALTH_THRESHOLDS[f.key] }) }}</span>
        </label>
      </div>
      <div class="flex flex-wrap gap-2">
        <button class="btn btn-primary btn-sm" :disabled="saving">{{ t('common.save') }}</button>
        <button type="button" class="btn btn-ghost btn-sm underline" :disabled="saving" @click="save(null)">{{ t('health.settings.restore') }}</button>
      </div>
    </div>
  </form>
</template>

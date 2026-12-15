<script setup lang="ts">
// Accounting → Configuració → Nòmines (payroll-dividends 6): the CASS percentages a new payroll of the company proposes
// (Andorra's general regime: 6,5 % the worker, 15,5 % the company). Everyone with the accounting flag reads them; only
// an admin changes them (the API decides). Each payroll keeps its own copy, so a change never touches recorded ones.
interface Settings { legalEntityId: string, currency: string, workerCassPercent: string, employerCassPercent: string }

const props = defineProps<{ entityId: string, canEdit: boolean }>()
const { t, locale } = useI18n()
const toasts = useToasts()

const url = () => `/api/v1/legal-entities/${props.entityId}/payroll-settings`
const { data: settings, refresh, error } = await useFetch<Settings>(url)
const form = reactive({ worker: '', employer: '' })
watch(settings, (s) => {
  if (s) Object.assign(form, { worker: plainDecimal(s.workerCassPercent), employer: plainDecimal(s.employerCassPercent) })
}, { immediate: true })

const saving = ref(false)
async function save() {
  saving.value = true
  try {
    await $fetch<unknown>(url() as string, { method: 'PUT', body: { workerCassPercent: toApiAmount(form.worker), employerCassPercent: toApiAmount(form.employer) } })
    toasts.success(t('common.saved'))
    await refresh()
  }
  catch (e) { toasts.error(e) }
  finally { saving.value = false }
}
</script>

<template>
  <section id="cfg-payroll" class="card bg-base-100 scroll-mt-20" aria-labelledby="h-payroll-settings">
    <div class="card-body gap-3">
      <div><h2 id="h-payroll-settings" class="section-title">{{ t('accounting.payrollSettings.title') }}</h2><p class="text-sm muted mt-1">{{ t('accounting.payrollSettings.help') }}</p></div>
      <LoadError v-if="error" compact @retry="refresh()" />
      <template v-else-if="settings">
        <p v-if="!canEdit" class="font-semibold">
          {{ t('accounting.payrollSettings.current', { worker: formatPercent(settings.workerCassPercent, locale), employer: formatPercent(settings.employerCassPercent, locale) }) }}
        </p>
        <form v-else class="grid sm:grid-cols-2 gap-3" v-submit="save">
          <label class="form-control"><span class="label">{{ t('accounting.payrollSettings.worker') }}</span>
            <span class="flex items-center gap-2"><input v-model="form.worker" required inputmode="decimal" :pattern="PERCENT_PATTERN" class="input input-sm w-28 num"><span aria-hidden="true">%</span></span>
          </label>
          <label class="form-control"><span class="label">{{ t('accounting.payrollSettings.employer') }}</span>
            <span class="flex items-center gap-2"><input v-model="form.employer" required inputmode="decimal" :pattern="PERCENT_PATTERN" class="input input-sm w-28 num"><span aria-hidden="true">%</span></span>
          </label>
          <p class="text-meta muted sm:col-span-2">{{ t('accounting.payrollSettings.note') }}</p>
          <div class="sm:col-span-2"><button class="btn btn-primary btn-sm" :disabled="saving" :aria-busy="saving">{{ t('common.save') }}</button></div>
        </form>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
// Accounting → Configuració → Període tancat (accounting-expenses OR-7): until which day the company's expenses are
// closed (the tax adviser has filed them), with who moved it last, when and why. Everyone with the accounting flag reads
// it; only an admin changes it, always with a reason (the API decides and refuses a future day).
interface Period { legalEntityId: string, closedUntil: string | null, lastChange: { at: string, by: { id: string, name: string } | null, reason: string } | null }

const props = defineProps<{ entityId: string, canEdit: boolean }>()
const { t, locale } = useI18n()
const toasts = useToasts()
const tz = useTz()
const today = computed(() => todayInTz(tz.value))

const { data: period, refresh, error } = await useFetch<Period>(() => `/api/v1/legal-entities/${props.entityId}/expenses-period`)
const form = reactive({ closedUntil: '', reason: '' })
watch(period, (p) => { form.closedUntil = p?.closedUntil ?? ''; form.reason = '' }, { immediate: true })

const saving = ref(false)
async function save(closedUntil: string | null) {
  saving.value = true
  try {
    await $fetch<unknown>(`/api/v1/legal-entities/${props.entityId}/expenses-period` as string, { method: 'PUT', body: { closedUntil, reason: form.reason } })
    toasts.success(t('common.saved'))
    await refresh()
  }
  catch (e) { toasts.error(e) }
  finally { saving.value = false }
}
</script>

<template>
  <section id="cfg-period" class="card bg-base-100 scroll-mt-20" aria-labelledby="h-period">
    <div class="card-body gap-3">
      <div><h2 id="h-period" class="section-title">{{ t('accounting.period.title') }}</h2><p class="text-sm muted mt-1">{{ t('accounting.period.help') }}</p></div>
      <LoadError v-if="error" compact @retry="refresh()" />
      <template v-else-if="period">
        <p class="font-semibold" role="status">
          {{ period.closedUntil ? t('accounting.period.closedUntil', { date: formatDay(period.closedUntil, locale, today, false) }) : t('accounting.period.open') }}
        </p>
        <p v-if="period.lastChange" class="text-meta muted">
          {{ t('accounting.period.lastChange', { who: period.lastChange.by?.name ?? t('accounting.period.someone'), when: formatInstant(period.lastChange.at, locale, tz), reason: period.lastChange.reason }) }}
        </p>
        <form v-if="canEdit" class="grid sm:grid-cols-2 gap-3 rounded-box border border-[var(--line)] p-3 sm:p-4" aria-labelledby="h-period-form" v-submit="() => save(form.closedUntil || null)">
          <h3 id="h-period-form" class="font-semibold sm:col-span-2">{{ t('accounting.period.change') }}</h3>
          <label class="form-control"><span class="label">{{ t('accounting.period.until') }}</span>
            <input v-model="form.closedUntil" type="date" required :max="today" class="input input-sm w-full" aria-describedby="period-until-help">
            <span id="period-until-help" class="text-meta muted">{{ t('accounting.period.untilHelp') }}</span>
          </label>
          <label class="form-control sm:col-span-2"><span class="label">{{ t('accounting.period.reason') }}</span>
            <input v-model="form.reason" required maxlength="500" class="input input-sm w-full" :placeholder="t('accounting.period.reasonPlaceholder')">
          </label>
          <div class="sm:col-span-2 flex flex-wrap gap-2">
            <button class="btn btn-primary btn-sm" :disabled="saving">{{ t('accounting.period.close') }}</button>
            <button v-if="period.closedUntil" type="button" class="btn btn-ghost btn-sm" :disabled="saving || !form.reason.trim()" :aria-describedby="form.reason.trim() ? undefined : 'period-open-help'" @click="save(null)">{{ t('accounting.period.reopen') }}</button>
            <span v-if="period.closedUntil && !form.reason.trim()" id="period-open-help" class="text-meta muted self-center">{{ t('accounting.period.reopenHelp') }}</span>
          </div>
        </form>
      </template>
    </div>
  </section>
</template>

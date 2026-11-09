<script setup lang="ts">
// Project budget: history of revisions, correction of the initial budget while it is the only one, and new revisions
// (finance permission). Amounts and reasons arrive from the API only for people with that permission.
interface Revision { id: string, revision: number, budgetMinutes: number | null, effectiveDate: string, createdAt: string, createdByName: string, agreedAmount?: string | null, reason?: string | null }

const props = defineProps<{ projectId: string, version: number, currency: string, canFinance: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const toasts = useToasts()

const { data: revisions, refresh } = await useFetch<Revision[]>(() => `/api/v1/projects/${props.projectId}/budget-revisions`, { default: () => [] })
const current = computed(() => revisions.value.at(-1))
const onlyInitial = computed(() => revisions.value.length <= 1)

const hours = (m: number | null | undefined) => (m == null ? '' : String(m / 60))
const toMinutes = (h: string) => (h === '' ? null : Math.round(Number(h) * 60))

// Correction of revision 1 (allowed only while there is no other revision).
const initial = reactive({ hours: '', amount: '' })
watchEffect(() => {
  initial.hours = hours(revisions.value[0]?.budgetMinutes)
  initial.amount = revisions.value[0]?.agreedAmount ?? ''
})
async function saveInitial() {
  try {
    await $fetch(`/api/v1/projects/${props.projectId}/budget` as string, {
      method: 'PATCH',
      body: { version: props.version, budgetMinutes: toMinutes(initial.hours), ...(props.canFinance ? { agreedAmount: initial.amount || null } : {}) },
    })
    toasts.success(t('common.saved'))
  }
  catch (e) { toasts.error(e) }
  await refresh()
  emit('changed')
}

// New revision: starts from the current values; the reason is mandatory.
const rev = reactive({ hours: '', amount: '', effectiveDate: '', reason: '' })
const revising = ref(false)
function startRevision() {
  rev.hours = hours(current.value?.budgetMinutes)
  rev.amount = current.value?.agreedAmount ?? ''
  rev.effectiveDate = ''
  rev.reason = ''
  revising.value = true
}
async function saveRevision() {
  try {
    await $fetch(`/api/v1/projects/${props.projectId}/budget-revisions` as string, {
      method: 'POST',
      headers: { 'Idempotency-Key': newKey() },
      body: { version: props.version, budgetMinutes: toMinutes(rev.hours), agreedAmount: rev.amount || null, reason: rev.reason, ...(rev.effectiveDate ? { effectiveDate: rev.effectiveDate } : {}) },
    })
    revising.value = false
    toasts.success(t('common.saved'))
  }
  catch (e) { toasts.error(e) }
  await refresh()
  emit('changed')
}
const fmtHours = (m: number | null) => (m == null ? t('summary.noBudget') : formatDuration(m * 60))
</script>

<template>
  <section class="card bg-base-100 border border-base-300">
    <div class="card-body p-4 gap-3">
      <div class="flex items-center gap-2">
        <h2 class="card-title text-base mr-auto">{{ t('budget.title') }}</h2>
        <button v-if="canFinance && !revising" type="button" class="btn btn-sm" @click="startRevision">{{ t('budget.revise') }}</button>
      </div>

      <ol v-if="revisions.length" class="flex flex-col gap-2">
        <li v-for="r in revisions" :key="r.id" class="border-l-2 pl-3" :class="r.revision === current?.revision ? 'border-primary' : 'border-base-300'">
          <div class="text-sm font-medium">
            {{ r.revision === 1 ? t('budget.initial') : t('budget.revisionN', { n: r.revision }) }}
            <span v-if="r.revision === current?.revision && revisions.length > 1" class="badge badge-sm badge-outline ml-1">{{ t('budget.current') }}</span>
          </div>
          <div class="text-sm">
            {{ fmtHours(r.budgetMinutes) }}<template v-if="canFinance"> · {{ r.agreedAmount == null ? t('budget.noAmount') : `${r.agreedAmount} ${currency}` }}</template>
          </div>
          <div class="text-xs opacity-70">{{ t('budget.from', { date: r.effectiveDate }) }} · {{ r.createdByName }}</div>
          <p v-if="r.reason" class="text-xs mt-1">{{ r.reason }}</p>
        </li>
      </ol>

      <form v-if="onlyInitial && !revising" class="grid sm:grid-cols-2 gap-2" @submit.prevent="saveInitial">
        <p class="text-xs opacity-70 sm:col-span-2">{{ t('budget.initialHelp') }}</p>
        <label class="form-control"><span class="label text-sm">{{ t('projects.budgetHours') }}</span><input v-model="initial.hours" type="number" min="0" step="0.25" class="input input-sm w-full"></label>
        <label v-if="canFinance" class="form-control"><span class="label text-sm">{{ t('projects.agreedAmount') }} ({{ currency }})</span><input v-model="initial.amount" inputmode="decimal" pattern="\d+(\.\d{1,2})?" class="input input-sm w-full"></label>
        <div class="sm:col-span-2"><button class="btn btn-sm">{{ t('projects.editBudget') }}</button></div>
      </form>

      <form v-if="revising" class="grid sm:grid-cols-2 gap-2 border-t border-base-300 pt-3" @submit.prevent="saveRevision">
        <p class="text-xs opacity-70 sm:col-span-2">{{ t('budget.reviseHelp') }}</p>
        <label class="form-control"><span class="label text-sm">{{ t('projects.budgetHours') }}</span><input v-model="rev.hours" type="number" min="0" step="0.25" class="input input-sm w-full"></label>
        <label class="form-control"><span class="label text-sm">{{ t('projects.agreedAmount') }} ({{ currency }})</span><input v-model="rev.amount" inputmode="decimal" pattern="\d+(\.\d{1,2})?" class="input input-sm w-full"></label>
        <label class="form-control"><span class="label text-sm">{{ t('budget.effectiveDate') }} ({{ t('common.optional') }})</span><input v-model="rev.effectiveDate" type="date" class="input input-sm w-full"></label>
        <label class="form-control sm:col-span-2"><span class="label text-sm">{{ t('budget.reason') }}</span><textarea v-model="rev.reason" required maxlength="500" rows="2" class="textarea textarea-sm w-full" /></label>
        <div class="sm:col-span-2 flex gap-2">
          <button class="btn btn-primary btn-sm">{{ t('budget.saveRevision') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" @click="revising = false">{{ t('common.cancel') }}</button>
        </div>
      </form>
    </div>
  </section>
</template>

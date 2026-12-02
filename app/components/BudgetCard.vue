<script setup lang="ts">
// Project budget: history of revisions, correction of the initial budget while it is the only one, and new revisions
// (finance permission). Amounts and reasons arrive from the API only for people with that permission.
interface Revision { id: string, revision: number, budgetMinutes: number | null, effectiveDate: string, createdAt: string, createdByName: string, agreedAmount?: string | null, reason?: string | null }

const props = defineProps<{ projectId: string, version: number, currency: string, canFinance: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const { day, money } = useFormat()
const toasts = useToasts()

const { data: revisions, refresh, error } = await useFetch<Revision[]>(() => `/api/v1/projects/${props.projectId}/budget-revisions`, { default: () => [] })
const current = computed(() => revisions.value.at(-1))
const onlyInitial = computed(() => revisions.value.length <= 1)

const hours = (m: number | null | undefined) => (m == null ? '' : String(m / 60))
const toMinutes = (h: string) => (h === '' ? null : Math.round(Number(h) * 60))

// Correction of revision 1 (allowed only while there is no other revision).
const initial = reactive({ hours: '', amount: '' })
// The correction form follows the server only while it is closed or untouched: a failed save or a reload caused by
// another card keeps what was typed, ready to fix.
const initialBase = reactive({ hours: '', amount: '' })
const correcting = ref(false)
watch(() => [revisions.value[0]?.budgetMinutes, revisions.value[0]?.agreedAmount], () => {
  const now = { hours: hours(revisions.value[0]?.budgetMinutes), amount: revisions.value[0]?.agreedAmount ?? '' }
  if (!correcting.value || (initial.hours === initialBase.hours && initial.amount === initialBase.amount)) Object.assign(initial, now)
  Object.assign(initialBase, now)
}, { immediate: true })
async function saveInitial() {
  try {
    await $fetch(`/api/v1/projects/${props.projectId}/budget` as string, {
      method: 'PATCH',
      body: { version: props.version, budgetMinutes: toMinutes(initial.hours), ...(props.canFinance ? { agreedAmount: toApiAmount(initial.amount) || null } : {}) },
    })
    toasts.success(t('common.saved'))
    closeCorrect()
  }
  catch (e) { toasts.error(e) }
  await refresh()
  emit('changed')
}

// New revision: starts from the current values; the reason is mandatory.
const rev = reactive({ hours: '', amount: '', effectiveDate: '', reason: '' })
const revising = ref(false)
// Correcting the initial budget is an exception (a typo before any revision): it opens on request, with its explanation.
// On-demand forms: the focus goes to their first field and, when they close, back to the button that opened them.
function openCorrect() { Object.assign(initial, initialBase); correcting.value = true; nextTick(() => document.getElementById('budget-correct-hours')?.focus()) }
function closeCorrect() { correcting.value = false; nextTick(() => document.getElementById('budget-correct-open')?.focus()) }
function closeRevision() { revising.value = false; nextTick(() => document.getElementById('budget-revise-open')?.focus()) }
const revBase = ref('')
const revDirty = computed(() => revising.value && JSON.stringify(rev) !== revBase.value)
const correctDirty = computed(() => correcting.value && (initial.hours !== initialBase.hours || initial.amount !== initialBase.amount))
useUnsavedForm(() => revDirty.value || correctDirty.value)
const discard = useDiscard()
async function escCorrect() { if (await discard(correctDirty.value)) closeCorrect() }
async function escRevision() { if (await discard(revDirty.value)) closeRevision() }
function startRevision() {
  rev.hours = hours(current.value?.budgetMinutes)
  rev.amount = current.value?.agreedAmount ?? ''
  rev.effectiveDate = ''
  rev.reason = ''
  revBase.value = JSON.stringify(rev)
  revising.value = true
  nextTick(() => document.getElementById('budget-revise-hours')?.focus())
}
async function saveRevision() {
  try {
    await $fetch(`/api/v1/projects/${props.projectId}/budget-revisions` as string, {
      method: 'POST',
      headers: { 'Idempotency-Key': newKey() },
      body: { version: props.version, budgetMinutes: toMinutes(rev.hours), agreedAmount: toApiAmount(rev.amount) || null, reason: rev.reason, ...(rev.effectiveDate ? { effectiveDate: rev.effectiveDate } : {}) },
    })
    closeRevision()
    toasts.success(t('common.saved'))
  }
  catch (e) { toasts.error(e) }
  await refresh()
  emit('changed')
}
const fmtHours = (m: number | null) => (m == null ? t('summary.noBudget') : formatDuration(m * 60))
</script>

<template>
  <section class="card bg-base-100">
    <div class="card-body gap-3">
      <div class="flex items-center gap-2">
        <h2 class="card-title mr-auto">{{ t('budget.title') }}</h2>
        <button v-if="canFinance && !revising" id="budget-revise-open" type="button" class="btn btn-sm" @click="startRevision">{{ t('budget.revise') }}</button>
      </div>

      <LoadError v-if="error" compact @retry="refresh()" />
      <ol v-else-if="revisions.length" class="flex flex-col gap-2">
        <li v-for="r in revisions" :key="r.id" class="border-l-2 pl-3" :class="r.revision === current?.revision ? 'border-base-content' : 'border-[var(--line)]'">
          <div class="text-sm font-medium">
            {{ r.revision === 1 ? t('budget.initial') : t('budget.revisionN', { n: r.revision }) }}
            <span v-if="r.revision === current?.revision" class="badge badge-sm badge-outline ml-1">{{ t('budget.current') }}</span>
          </div>
          <div class="text-sm">
            {{ fmtHours(r.budgetMinutes) }}<template v-if="canFinance"> · {{ r.agreedAmount == null ? t('budget.noAmount') : money(r.agreedAmount, currency) }}</template>
          </div>
          <div class="text-meta muted">{{ t('budget.from', { date: day(r.effectiveDate) }) }} · {{ r.createdByName }}</div>
          <p v-if="r.reason" class="text-sm mt-1">{{ r.reason }}</p>
        </li>
      </ol>

      <button v-if="onlyInitial && !revising && !correcting && !error" id="budget-correct-open" type="button" class="btn btn-ghost btn-sm self-start" :aria-expanded="false" aria-controls="budget-correct" @click="openCorrect">{{ t('projects.editBudget') }}…</button>
      <form v-if="onlyInitial && !revising && correcting" id="budget-correct" class="grid sm:grid-cols-2 gap-3 border-t border-[var(--line)] pt-3" v-submit="saveInitial" @keydown.esc.prevent="escCorrect">
        <p class="text-sm muted sm:col-span-2">{{ t('budget.initialHelp') }}</p>
        <label class="form-control"><span class="label">{{ t('projects.budgetHours') }}</span><input id="budget-correct-hours" v-model="initial.hours" type="number" min="0" step="0.25" class="input input-sm w-full"></label>
        <label v-if="canFinance" class="form-control"><span class="label">{{ t('projects.agreedAmount') }} ({{ currency }})</span><input v-model="initial.amount" inputmode="decimal" :pattern="AMOUNT_PATTERN" class="input input-sm w-full"></label>
        <div class="sm:col-span-2 flex gap-2"><button class="btn btn-primary btn-sm">{{ t('projects.editBudget') }}</button><button type="button" class="btn btn-ghost btn-sm" @click="closeCorrect">{{ t('common.cancel') }}</button></div>
      </form>

      <form v-if="revising" class="grid sm:grid-cols-2 gap-3 border-t border-[var(--line)] pt-3" v-submit="saveRevision" @keydown.esc.prevent="escRevision">
        <p class="text-sm muted sm:col-span-2">{{ t('budget.reviseHelp') }}</p>
        <label class="form-control"><span class="label">{{ t('projects.budgetHours') }}</span><input id="budget-revise-hours" v-model="rev.hours" type="number" min="0" step="0.25" class="input input-sm w-full"></label>
        <label class="form-control"><span class="label">{{ t('projects.agreedAmount') }} ({{ currency }})</span><input v-model="rev.amount" inputmode="decimal" :pattern="AMOUNT_PATTERN" class="input input-sm w-full"></label>
        <label class="form-control"><span class="label">{{ t('budget.effectiveDate') }} ({{ t('common.optional') }})</span><input v-model="rev.effectiveDate" type="date" class="input input-sm w-full"></label>
        <label class="form-control sm:col-span-2"><span class="label">{{ t('budget.reason') }}</span><textarea v-model="rev.reason" required maxlength="500" rows="2" class="textarea textarea-sm w-full" /></label>
        <div class="sm:col-span-2 flex gap-2">
          <button class="btn btn-primary btn-sm">{{ t('budget.saveRevision') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" @click="closeRevision">{{ t('common.cancel') }}</button>
        </div>
      </form>
    </div>
  </section>
</template>

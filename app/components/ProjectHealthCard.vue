<script setup lang="ts">
// «Salut» on a project's Summary (v0.30.0, project-health OR-3): the level and since when, the progress (or why it is
// unknown), the signals that count with their value and threshold, linked to where they are solved; the acknowledged
// ones apart, with who, why and until when. The owner and the admins acknowledge a signal or withdraw it (people only;
// the server checks it again). Everything comes from GET /projects/{id}/health: nothing is judged here.
import type { HealthCode, HealthItem, HealthSignalView, ProjectHealthView } from '~/composables/useHealth'
const props = defineProps<{ projectId: string, canManage: boolean }>()
/** A signal was acknowledged or withdrawn: the project's level (the header's) may have changed. */
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const toasts = useToasts()
const { confirm } = useConfirm()
const { sheetLink } = useTaskSheet()
const { signalName, detail, solveLink, dated, progressPct, longDate } = useHealth()
const { data, error, refresh, pending } = useFetch<ProjectHealthView>(() => `/api/v1/projects/${props.projectId}/health`)

const counting = computed(() => data.value?.signals.filter(s => s.state === 'active') ?? [])
const acknowledged = computed(() => data.value?.signals.filter(s => s.state === 'acknowledged') ?? [])
const fine = computed(() => data.value?.signals.filter(s => s.state === 'ok') ?? [])
const unknown = computed(() => data.value?.signals.filter(s => s.state === 'not_evaluable') ?? [])

function itemLink(i: HealthItem) {
  if (i.type === 'task') return sheetLink(i.id)
  return { path: `/projects/${props.projectId}`, query: { tab: i.type === 'milestone' ? 'milestones' : 'requests' } }
}
const itemWhen = (i: HealthItem) => (i.dueDate ? t('health.itemOverdue', { date: longDate(i.dueDate) }) : i.since ? lowerFirst(dated('since', i.since)) : '')
const lowerFirst = (x: string) => x.charAt(0).toLowerCase() + x.slice(1)

// ---- acknowledging: a small form (note optional, read only with finance; until tomorrow..today + 30, today + 14 proposed)
const dlg = ref<HTMLDialogElement | null>(null)
const tz = useTz()
const today = computed(() => todayInTz(tz.value))
const form = reactive({ signal: null as HealthCode | null, reason: '', until: '' })
let opener: HTMLElement | null = null
let key = newKey()
const saving = ref(false)
function openAck(code: HealthCode, ev: Event) {
  opener = ev.currentTarget as HTMLElement
  Object.assign(form, { signal: code, reason: '', until: addDays(today.value, 14) })
  key = newKey()
  dlg.value?.showModal()
  nextTick(() => document.getElementById('health-ack-reason')?.focus())
}
const close = () => dlg.value?.close()
// Focus goes back to what opened the form (or, once the signal moved to «Reconeguts», to the card's heading).
function onClose() {
  form.signal = null
  const back = opener?.isConnected ? opener : document.getElementById(`health-title-${props.projectId}`)
  back?.focus()
  opener = null
}
async function saveAck() {
  if (!form.signal || saving.value) return
  saving.value = true
  try {
    data.value = await $fetch<ProjectHealthView>(`/api/v1/projects/${props.projectId}/health/acknowledgements` as string, {
      method: 'POST', headers: { 'Idempotency-Key': key }, body: { signal: form.signal, reason: form.reason.trim() || null, until: form.until },
    })
    emit('changed')
    toasts.success(t('health.ack.saved', { until: dated('until', form.until) }))
    close()
  }
  catch (e) { toasts.error(e) }
  finally { saving.value = false }
}
async function withdraw(s: HealthSignalView) {
  if (!await confirm({ title: t('health.card.withdrawTitle'), text: t('health.card.withdrawText', { signal: signalName(s.code) }), confirmLabel: t('health.card.withdraw') })) return
  try {
    data.value = await $fetch<ProjectHealthView>(`/api/v1/projects/${props.projectId}/health/acknowledgements/${s.code}` as string, { method: 'DELETE' })
    emit('changed')
    toasts.success(t('health.card.withdrawn'))
    nextTick(() => document.getElementById(`health-title-${props.projectId}`)?.focus())
  }
  catch (e) { toasts.error(e) }
}
defineExpose({ refresh })
</script>

<template>
  <section class="card bg-base-100" :aria-labelledby="`health-title-${projectId}`" data-health-card>
    <div class="card-body gap-4">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 :id="`health-title-${projectId}`" class="card-title" tabindex="-1">{{ t('health.card.title') }}</h2>
        <HealthBadge v-if="data?.level" :level="data.level" />
        <span v-if="data?.since" class="text-meta muted">{{ dated('since', data.since) }}</span>
      </div>
      <LoadError v-if="error" compact @retry="refresh()" />
      <div v-else-if="!data && pending" class="skeleton h-16 w-full" />
      <p v-else-if="data && !data.level" class="text-sm muted">{{ t('health.card.noHealth') }}</p>
      <template v-else-if="data">
        <!-- Progress: estimate done over the estimate of tasks not cancelled; unknown says why. -->
        <div v-if="data.progress" class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span class="font-semibold num">{{ t('health.card.progress', { pct: progressPct(data.progress) }) }}</span>
          <span class="flex-1 min-w-16 max-w-xs h-2.5 rounded-full border border-(--edge) bg-base-200 overflow-hidden" role="progressbar" :aria-valuenow="Math.round((data.progress.doneMinutes / data.progress.totalMinutes) * 100)" aria-valuemin="0" aria-valuemax="100" :aria-label="t('health.portfolio.progress')">
            <span class="block h-full bg-(--bar)" :style="{ width: progressPct(data.progress).replace(' ', '') }" />
          </span>
          <span class="muted num">{{ t('health.card.progressDetail', { done: formatMinutes(data.progress.doneMinutes), total: formatMinutes(data.progress.totalMinutes) }) }}</span>
          <span v-if="data.progress.unestimatedTasks" class="muted">· {{ t('health.card.unestimated', { n: data.progress.unestimatedTasks }, data.progress.unestimatedTasks) }}</span>
        </div>
        <p v-else class="text-sm muted">{{ t('health.card.progressUnknown') }}</p>

        <div>
          <h3 class="section-title mb-2">{{ t('health.card.signals') }}</h3>
          <p v-if="!counting.length" class="text-sm muted flex items-center gap-1.5"><AppIcon name="check" :size="16" />{{ t('health.card.noSignals') }}</p>
          <ul v-else class="flex flex-col gap-3">
            <li v-for="s in counting" :key="s.code" class="flex flex-wrap items-start gap-x-3 gap-y-1.5 border-l-4 pl-3" :class="s.level === 'off_track' ? 'border-[var(--late)]' : 'border-(--edge)'" :data-signal="s.code">
              <div class="flex-1 min-w-56">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="font-semibold">{{ signalName(s.code) }}</span>
                  <HealthBadge v-if="s.level" :level="s.level" />
                </div>
                <p class="text-sm">{{ detail(s) }}</p>
                <ul v-if="s.items?.length" class="text-sm mt-1 flex flex-col gap-0.5">
                  <li v-for="i in s.items" :key="i.id"><NuxtLink :to="itemLink(i)" class="link link-hover">{{ i.title }}</NuxtLink> <span class="muted text-meta">{{ itemWhen(i) }}</span></li>
                </ul>
                <NuxtLink :to="solveLink(projectId, s.code)" class="link text-sm font-medium inline-flex items-center min-h-6 mt-1">{{ t(`health.solve.${s.code}`) }}</NuxtLink>
              </div>
              <button v-if="canManage" type="button" class="btn btn-sm" :aria-label="t('health.card.acknowledgeSignal', { signal: signalName(s.code) })" @click="openAck(s.code, $event)">{{ t('health.card.acknowledge') }}</button>
            </li>
          </ul>
        </div>

        <div v-if="acknowledged.length">
          <h3 class="section-title mb-2">{{ t('health.card.acknowledged') }}</h3>
          <ul class="flex flex-col gap-3">
            <li v-for="s in acknowledged" :key="s.code" class="flex flex-wrap items-start gap-x-3 gap-y-1.5 border-l-4 border-dashed border-(--edge) pl-3" :data-signal="s.code">
              <div class="flex-1 min-w-56">
                <div class="font-semibold">{{ signalName(s.code) }} <span class="badge badge-sm badge-ghost">{{ t('health.card.acknowledged') }}</span></div>
                <p class="text-sm">{{ detail(s) }}</p>
                <p v-if="s.acknowledgement!.reason" class="text-sm mt-1">«{{ s.acknowledgement!.reason }}»</p>
                <p v-else-if="s.acknowledgement!.hasNote" class="text-meta muted mt-1">{{ t('health.card.hiddenNote') }}</p>
                <p class="text-meta muted">{{ s.acknowledgement!.createdByName }} · {{ dated('until', s.acknowledgement!.until) }}</p>
              </div>
              <button v-if="canManage" type="button" class="btn btn-sm btn-ghost underline" :aria-label="t('health.card.withdrawSignal', { signal: signalName(s.code) })" @click="withdraw(s)">{{ t('health.card.withdraw') }}</button>
            </li>
          </ul>
        </div>

        <dl class="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
          <template v-if="fine.length">
            <dt class="muted font-semibold">{{ t('health.card.okList') }}</dt>
            <dd>{{ fine.map(s => signalName(s.code)).join(' · ') }}</dd>
          </template>
          <template v-if="unknown.length">
            <dt class="muted font-semibold">{{ t('health.card.notEvaluable') }}</dt>
            <dd>
              <ul><li v-for="s in unknown" :key="s.code">{{ signalName(s.code) }}: <span class="muted">{{ detail(s) }}</span></li></ul>
            </dd>
          </template>
        </dl>
      </template>
    </div>

    <dialog ref="dlg" class="modal" aria-labelledby="health-ack-title" data-health-ack @close="onClose">
      <form v-if="form.signal" class="modal-box flex flex-col gap-4" @submit.prevent="saveAck">
        <h2 id="health-ack-title" class="text-lg font-bold">{{ t('health.ack.title', { signal: signalName(form.signal) }) }}</h2>
        <p class="text-sm muted">{{ t('health.ack.help') }}</p>
        <label class="form-control">
          <span class="label">{{ t('health.ack.reason') }}</span>
          <textarea id="health-ack-reason" v-model="form.reason" maxlength="500" rows="3" class="textarea textarea-sm w-full" aria-describedby="health-ack-reason-help" />
          <span id="health-ack-reason-help" class="text-meta muted mt-1">{{ t('health.ack.reasonHelp') }}</span>
        </label>
        <label class="form-control">
          <span class="label">{{ t('health.ack.until') }}</span>
          <input v-model="form.until" type="date" required :min="addDays(today, 1)" :max="addDays(today, 30)" class="input input-sm w-full sm:w-48" aria-describedby="health-ack-until-help">
          <span id="health-ack-until-help" class="text-meta muted mt-1">{{ t('health.ack.untilHelp') }}</span>
        </label>
        <DateRangeText :to="form.until" />
        <div class="modal-action flex-wrap justify-start">
          <button class="btn btn-primary btn-sm" :disabled="saving">{{ t('health.ack.save') }}</button>
          <button type="button" class="btn btn-ghost btn-sm underline" @click="close">{{ t('common.cancel') }}</button>
        </div>
      </form>
    </dialog>
  </section>
</template>

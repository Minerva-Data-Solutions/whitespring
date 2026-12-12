<script setup lang="ts">
// The project's risk band under its header (visual-redesign 03, OR-4; the «Salut» card of v0.30.0 before): one line
// per signal that counts, with its own level («Avís» / «En risc»), what it is about, where it is solved and «Ho sé…»;
// the acknowledged ones folded, with who and until when (the note only for finance readers). The owner and the admins
// acknowledge a signal or withdraw it (people only; the server checks it again). Everything comes from GET /projects/{id}/health: nothing is judged here.
import type { HealthCode, HealthItem, HealthSignalView, ProjectHealthView } from '~/composables/useHealth'
const props = defineProps<{ projectId: string, canManage: boolean }>()
/** A signal was acknowledged or withdrawn: the project's level (the header's) may have changed. */
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const toasts = useToasts()
const { confirm } = useConfirm()
const { sheetLink } = useTaskSheet()
const { signalName, detail, solveLink, dated } = useHealth()
const { data, refresh, error } = useFetch<ProjectHealthView>(() => `/api/v1/projects/${props.projectId}/health`)

const counting = computed(() => data.value?.signals.filter(s => s.state === 'active') ?? [])
const acknowledged = computed(() => data.value?.signals.filter(s => s.state === 'acknowledged') ?? [])

function itemLink(i: HealthItem) {
  if (i.type === 'task') return sheetLink(i.id)
  return { path: `/projects/${props.projectId}`, query: { tab: i.type === 'milestone' ? 'milestones' : 'requests' } }
}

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
  <div>
    <!-- A failed read says so (never silence, which would read as «no risk»). -->
    <div v-if="error && !data" class="rounded-box border-2 border-(--edge) bg-base-100 px-3 py-2 sm:px-4"><LoadError compact :text="t('health.card.loadFailed')" @retry="refresh()" /></div>
    <!-- Only when something counts (or was acknowledged): «Va bé» lives next to the status in the header instead. -->
    <section
      v-if="data?.level && (counting.length || acknowledged.length)" class="rounded-box border-2 border-l-8 bg-base-100 px-3 py-2 sm:px-4 flex flex-col gap-1"
      :class="data.level === 'off_track' ? 'border-[var(--late)]' : 'border-(--edge)'" :aria-labelledby="`health-title-${projectId}`" data-health-band
    >
      <h2 :id="`health-title-${projectId}`" class="sr-only" tabindex="-1">{{ t('health.card.title') }}</h2>
      <ul v-if="counting.length" class="flex flex-col divide-y divide-[var(--line)]">
        <li v-for="s in counting" :key="s.code" class="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5" :data-signal="s.code">
          <HealthBadge v-if="s.level" :level="s.level" />
          <p class="flex-1 min-w-48 text-sm">
            <span class="font-semibold">{{ signalName(s.code) }}</span> · {{ detail(s) }}<template v-if="s.items?.length">:
              <template v-for="(i, n) in s.items.slice(0, 3)" :key="i.id"><template v-if="n">, </template><NuxtLink :to="itemLink(i)" class="link link-hover">{{ i.title }}</NuxtLink></template><template v-if="s.items.length > 3"> {{ t('health.band.more', { n: s.items.length - 3 }) }}</template>
            </template>
          </p>
          <span class="flex flex-wrap gap-1">
            <NuxtLink :to="solveLink(projectId, s.code)" class="btn btn-ghost btn-sm underline">{{ t(`health.solve.${s.code}`) }}</NuxtLink>
            <button v-if="canManage" type="button" class="btn btn-sm" :aria-label="t('health.card.acknowledgeSignal', { signal: signalName(s.code) })" @click="openAck(s.code, $event)">{{ t('health.card.acknowledge') }}</button>
          </span>
        </li>
      </ul>
      <details v-if="acknowledged.length" class="text-sm py-1" :open="!counting.length">
        <summary class="cursor-pointer inline-flex items-center gap-1.5 min-h-9 sm:min-h-6"><AppIcon name="check" :size="14" />{{ t('health.band.acknowledged', { n: acknowledged.length }, acknowledged.length) }}</summary>
        <ul class="flex flex-col gap-2 mt-1">
          <li v-for="s in acknowledged" :key="s.code" class="flex flex-wrap items-start gap-x-3 gap-y-1 border-l-4 border-dashed border-(--edge) pl-3" :data-signal="s.code">
            <div class="flex-1 min-w-48">
              <p><span class="font-semibold">{{ signalName(s.code) }}</span> · {{ detail(s) }}</p>
              <p v-if="s.acknowledgement!.reason">«{{ s.acknowledgement!.reason }}»</p>
              <p v-else-if="s.acknowledgement!.hasNote" class="text-meta muted">{{ t('health.card.hiddenNote') }}</p>
              <p class="text-meta muted">{{ s.acknowledgement!.createdByName }} · {{ dated('until', s.acknowledgement!.until) }}</p>
            </div>
            <button v-if="canManage" type="button" class="btn btn-sm btn-ghost underline" :aria-label="t('health.card.withdrawSignal', { signal: signalName(s.code) })" @click="withdraw(s)">{{ t('health.card.withdraw') }}</button>
          </li>
        </ul>
      </details>
    </section>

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
  </div>
</template>

<script setup lang="ts">
// A project's chain (v0.37.0, offer-to-project 05): «Ara toca» (open tasks whose predecessor is closed), every phase with
// its tasks in chain order — the lag after the task they follow, why one is «per programar», the warnings of a date set
// by hand, a payment wait — and the payment plan. Moving a date or bringing the followers back into line is always
// previewed (before → after) and applied as one change by the server; nothing is computed here.
import type { ProjectPayment } from '~/components/ProjectPayments.vue'
interface ChainTask {
  id: string, title: string, status: string, dueDate: string | null, milestoneId: string | null, assigneeName: string | null
  afterTaskId: string | null, lagMinDays: number | null, lagMaxDays: number | null, parallel: boolean, paymentId: string | null
  unscheduled: 'open_lag' | 'after_unscheduled' | null, warnings: string[], ready: boolean, followersToMove: number
}
interface Chain { startDate: string | null, needsPreparation: boolean, phases: { id: string, title: string, tone: string | null, dueDate: string | null, openTasks: number, doneTasks: number }[], tasks: ChainTask[], payments: ProjectPayment[] }
interface Change { taskId: string, title: string, from: string | null, to: string }
const props = defineProps<{ projectId: string }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const toasts = useToasts()
const { sheetLink } = useTaskSheet()
const { data, error, refresh } = await useFetch<Chain>(`/api/v1/projects/${props.projectId}/chain` as string)

const closed = (x: ChainTask) => x.status === 'done' || x.status === 'cancelled'
const byId = computed(() => new Map((data.value?.tasks ?? []).map(x => [x.id, x])))
const now = computed(() => (data.value?.tasks ?? []).filter(x => x.ready).sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')).slice(0, 3))
const lanes = computed(() => {
  const d = data.value
  if (!d) return []
  const out = d.phases.map((ph, i) => ({ key: ph.id, title: ph.title, tone: toneAt(ph.tone, i), tasks: d.tasks.filter(x => x.milestoneId === ph.id) }))
  const loose = d.tasks.filter(x => !x.milestoneId || !d.phases.some(ph => ph.id === x.milestoneId))
  if (loose.length) out.push({ key: 'none', title: t('projectChain.noPhase'), tone: null as never, tasks: loose })
  return out
})
const lagText = (x: ChainTask) => {
  const pred = x.afterTaskId ? byId.value.get(x.afterTaskId) : undefined
  if (!pred) return null
  const lag = x.lagMinDays == null ? t('projectChain.lagOpen') : x.lagMaxDays != null && x.lagMaxDays !== x.lagMinDays
    ? t('projectChain.lagRange', { min: x.lagMinDays, max: x.lagMaxDays }) : x.lagMinDays === 0 ? t('projectChain.lagSameDay') : t('projectChain.lagFixed', { n: x.lagMinDays }, x.lagMinDays)
  return t('projectChain.after', { task: pred.title, lag })
}
const wait = (x: ChainTask) => {
  const p = x.paymentId ? data.value?.payments.find(y => y.id === x.paymentId) : undefined
  return p ? t(p.received ? 'projectChain.waitReceived' : 'projectChain.waitPending', { label: p.label }) : null
}

// Rescheduling: one open at a time, previewed before applying.
const moving = ref<string | null>(null)
const newDate = ref('')
const preview = ref<{ taskId: string, dueDate: string | null, changes: Change[] } | null>(null)
const busy = ref(false)
const status = ref('')
function startMove(x: ChainTask) {
  moving.value = moving.value === x.id ? null : x.id
  newDate.value = x.dueDate ?? ''
  preview.value = null
}
async function ask(taskId: string, dueDate: string | null) {
  busy.value = true
  try {
    const r = await $fetch<{ changes: Change[] }>(`/api/v1/projects/${props.projectId}/reschedule` as string, { method: 'POST', body: { taskId, dueDate, preview: true } })
    preview.value = { taskId, dueDate, changes: r.changes }
    moving.value = taskId
    status.value = t('projectChain.previewReady', { n: r.changes.length }, r.changes.length)
  }
  catch (e) { toasts.error(e) }
  finally { busy.value = false }
}
async function apply() {
  if (!preview.value) return
  busy.value = true
  try {
    // The server refuses (409 stale) if the chain changed since this preview: what is applied is what was shown.
    const expectedChanges = preview.value.changes.map(c => ({ taskId: c.taskId, from: c.from, to: c.to }))
    const r = await $fetch<{ changes: Change[] }>(`/api/v1/projects/${props.projectId}/reschedule` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { taskId: preview.value.taskId, dueDate: preview.value.dueDate, expectedChanges } })
    toasts.success(t('projectChain.applied', { n: r.changes.length }, r.changes.length))
    preview.value = null
    moving.value = null
    await refresh()
    emit('changed')
  }
  catch (e) {
    const fresh = (e as { data?: { data?: { changes?: Change[] } } }).data?.data?.changes
    if (errorCode(e) === 'stale' && fresh && preview.value) {
      // Someone changed the chain meanwhile: show the new before → after to confirm again.
      preview.value = { ...preview.value, changes: fresh }
      status.value = t('projectChain.staleRedo', { n: fresh.length }, fresh.length)
      toasts.warning(t('projectChain.staleRedo', { n: fresh.length }, fresh.length))
      void refresh()
    }
    else toasts.error(e)
  }
  finally { busy.value = false }
}
</script>

<template>
  <div v-if="error" class="card bg-base-100"><LoadError @retry="refresh()" /></div>
  <div v-else-if="data" class="flex flex-col gap-4 sm:gap-5">
    <p class="sr-only" role="status" aria-live="polite">{{ status }}</p>
    <section v-if="now.length" class="card bg-base-100" aria-labelledby="h-now">
      <div class="card-body gap-2">
        <h2 id="h-now" class="card-title">{{ t('projectChain.now') }}</h2>
        <ul class="rows">
          <li v-for="x in now" :key="x.id" class="flex flex-wrap items-baseline gap-x-3">
            <NuxtLink :to="sheetLink(x.id)" class="link font-semibold">{{ x.title }}</NuxtLink>
            <DueDate v-if="x.dueDate" :date="x.dueDate" />
            <span v-else class="muted text-sm">{{ t('projectChain.unscheduled') }}</span>
            <span v-if="x.assigneeName" class="muted text-sm">{{ x.assigneeName }}</span>
          </li>
        </ul>
      </div>
    </section>

    <section class="card bg-base-100" aria-labelledby="h-chain">
      <div class="card-body gap-4">
        <h2 id="h-chain" class="card-title">{{ t('projectChain.title') }}</h2>
        <p v-if="!data.tasks.length" class="text-sm muted">{{ data.needsPreparation ? t('projectChain.needsPreparation') : t('projectChain.empty') }}</p>
        <section v-for="lane in lanes" :key="lane.key" class="lane" :style="lane.tone ? { '--ph': `var(--tone-${lane.tone})` } : {}" :aria-label="lane.title">
          <h3 class="inline-flex items-center gap-2 font-bold text-sm rounded-[var(--r-sel,0.375rem)] border-[1.5px] border-(--edge) px-2 w-fit" :style="{ background: 'var(--ph, var(--color-base-200))' }">{{ lane.title }}</h3>
          <ol class="flex flex-col">
            <li v-for="x in lane.tasks" :key="x.id" class="node flex flex-col gap-1 py-2" :class="{ 'opacity-70': closed(x) }">
              <p v-if="lagText(x)" class="text-meta muted flex items-center gap-1.5" :class="{ 'lag-open': x.lagMinDays == null }">{{ lagText(x) }}</p>
              <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span class="min-w-[6.5rem] font-bold num">
                  <DueDate v-if="x.dueDate" :date="x.dueDate" :closed="closed(x)" />
                  <span v-else class="badge badge-sm badge-outline border-dashed">{{ t('projectChain.unscheduled') }}</span>
                </span>
                <NuxtLink :to="sheetLink(x.id)" class="link link-hover font-semibold break-words" :class="{ 'line-through': closed(x) }">{{ x.title }}</NuxtLink>
                <span v-if="closed(x)" class="badge badge-sm badge-ghost">{{ t(`tasks.status.${x.status}`) }}</span>
                <span v-if="x.assigneeName" class="text-sm muted">{{ x.assigneeName }}</span>
                <span v-if="x.parallel" class="badge badge-sm badge-outline">{{ t('projectChain.parallel') }}</span>
                <span v-if="wait(x)" class="badge badge-sm" :class="wait(x) && data.payments.find(p => p.id === x.paymentId)?.received ? 'badge-success' : 'badge-warning'">{{ wait(x) }}</span>
                <span class="ml-auto flex flex-wrap gap-1">
                  <button v-if="!closed(x)" type="button" class="btn btn-ghost btn-xs" :aria-expanded="moving === x.id" :aria-controls="`move-${x.id}`" @click="startMove(x)">{{ t('projectChain.move') }}<span class="sr-only">: {{ x.title }}</span></button>
                  <button v-if="x.followersToMove" type="button" class="btn btn-xs" :disabled="busy" @click="ask(x.id, null)">{{ t('projectChain.realign', { n: x.followersToMove }, x.followersToMove) }}<span class="sr-only">: {{ x.title }}</span></button>
                </span>
              </div>
              <p v-if="x.unscheduled" class="text-meta muted">{{ t(`projectChain.reason.${x.unscheduled}`) }}</p>
              <p v-for="w in x.warnings" :key="w" class="text-meta inline-flex items-center gap-1.5"><AppIcon name="warn" :size="14" />{{ t(`projectChain.warning.${w}`) }}</p>
              <div v-if="moving === x.id" :id="`move-${x.id}`" class="flex flex-col gap-3 rounded-box border-[1.5px] border-(--edge) p-3 mt-1">
                <form class="flex flex-wrap items-end gap-2" @submit.prevent="ask(x.id, newDate || null)">
                  <label class="form-control"><span class="label">{{ t('projectChain.newDate') }}</span><input v-model="newDate" type="date" required class="input input-sm"></label>
                  <button class="btn btn-sm" :disabled="busy">{{ t('projectChain.seeChanges') }}</button>
                  <button type="button" class="btn btn-ghost btn-sm" @click="moving = null; preview = null">{{ t('common.cancel') }}</button>
                </form>
                <div v-if="preview && preview.taskId === x.id" class="flex flex-col gap-2">
                  <p v-if="!preview.changes.length" class="text-sm">{{ t('projectChain.nothingMoves') }}</p>
                  <ul v-else class="text-sm flex flex-col gap-1">
                    <li v-for="c in preview.changes" :key="c.taskId" class="flex flex-wrap gap-x-2"><span class="font-semibold">{{ c.title }}</span>
                      <span><s class="muted">{{ c.from ?? t('projectChain.noDate') }}</s> → <b class="num">{{ c.to }}</b></span>
                    </li>
                  </ul>
                  <div class="flex gap-2">
                    <button v-if="preview.changes.length" type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="apply">{{ t('projectChain.apply', { n: preview.changes.length }, preview.changes.length) }}</button>
                    <button type="button" class="btn btn-ghost btn-sm" @click="preview = null; moving = null">{{ t('common.cancel') }}</button>
                  </div>
                </div>
              </div>
            </li>
          </ol>
        </section>
      </div>
    </section>

    <section id="payments" class="card bg-base-100 scroll-mt-20"><div class="card-body"><ProjectPayments :payments="data.payments" :phases="data.phases" /></div></section>
  </div>
</template>

<style scoped>
.lane { position: relative; padding-left: 0.875rem; display: flex; flex-direction: column; gap: 0.25rem; }
.lane::before { content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 6px; border-radius: 999px; background: var(--ph, var(--line)); border: 1.5px solid var(--edge); }
.node + .node { border-top: 1px solid var(--line); }
.lag-open { background: repeating-linear-gradient(135deg, transparent 0 4px, var(--hatch-strong, var(--line)) 4px 8px); width: fit-content; padding: 0 0.375rem; border-radius: 4px; color: var(--color-base-content); }
</style>

<script setup lang="ts">
// One proposal (page and conversation thread): exactly what will run, the texts the approver may retouch, and the outcome of each step.
interface Step {
  step: number, operation: string, method: string, path: string, summary: string, outward: boolean
  params: Record<string, unknown> | null, query: Record<string, unknown> | null, body: unknown, editable: string[]
  result: { status: 'done' } | { status: 'failed', httpStatus: number, code: string } | { status: 'skipped' } | null
}
interface Detail {
  id: string, title: string, reason: string, status: string, required: ('publish' | 'finance' | 'automation')[], version: number
  projectId: string | null, projectName: string | null, proposedByName: string, proposedByKind: 'person' | 'agent', viaClient: string | null
  decidedByName: string | null, decidedAt: string | null, decisionComment: string | null, failedStep: number | null
  expiresAt: string, createdAt: string, canApprove: boolean, operations: Step[]
  edits: { step: number, field: string, before: string | null, after: string, editedByName: string, createdAt: string }[]
}
const { t, te } = useI18n()
const toasts = useToasts()
const tz = useTz()
const props = withDefaults(defineProps<{ id: string, headingLevel?: 1 | 2 | 3 }>(), { headingLevel: 1 })
const emit = defineEmits<{ changed: [status: string] }>()
const id = props.id
const { data: p, error, refresh } = await useFetch<Detail>(`/api/v1/proposals/${id}`, { key: `proposal-${id}` })
const when = (iso: string) => { const z = toZoned(iso, tz.value); return `${z.date} ${hhmm(z.minutes)}` }
const opLabel = (s: Step) => (te(`proposals.op.${s.operation}`) ? t(`proposals.op.${s.operation}`) : s.summary)
const show = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v))
const bodyEntries = (s: Step) => (s.body && typeof s.body === 'object' && !Array.isArray(s.body) ? Object.entries(s.body as Record<string, unknown>) : s.body === null ? [] : [['body', s.body]] as [string, unknown][])

// Texts being retouched: step → field → value.
const drafts = reactive<Record<string, string>>({})
watch(p, (v) => {
  for (const k of Object.keys(drafts)) delete drafts[k]
  for (const s of v?.operations ?? []) for (const f of s.editable) drafts[`${s.step}.${f}`] = String((s.body as Record<string, unknown>)[f] ?? '')
}, { immediate: true })
const changed = computed(() => (p.value?.operations ?? []).flatMap(s => s.editable
  .filter(f => drafts[`${s.step}.${f}`] !== (s.body as Record<string, unknown>)[f])
  .map(f => ({ step: s.step, field: f, value: drafts[`${s.step}.${f}`]! }))))

const busy = ref(false)
async function saveEdits(): Promise<number> {
  const r = await $fetch<Detail>(`/api/v1/proposals/${id}`, { method: 'PATCH', body: { version: p.value!.version, edits: changed.value } })
  p.value = r
  return r.version
}
async function onSave() {
  busy.value = true
  try { await saveEdits(); toasts.success(t('common.saved')) }
  catch (e) { toasts.error(e) }
  finally { busy.value = false }
}
async function approve() {
  busy.value = true
  try {
    const version = changed.value.length ? await saveEdits() : p.value!.version
    const r = await $fetch<Detail>(`/api/v1/proposals/${id}/approve`, { method: 'POST', body: { version } })
    p.value = r
    emit('changed', r.status)
    if (r.status === 'approved') toasts.success(t('proposals.approved'))
    else toasts.error(t('proposals.failedToast'))
  }
  catch (e) { toasts.error(e); await refresh() }
  finally { busy.value = false }
}
const rejecting = ref(false)
const comment = ref('')
async function reject() {
  busy.value = true
  try {
    p.value = await $fetch<Detail>(`/api/v1/proposals/${id}/reject`, { method: 'POST', body: { version: p.value!.version, comment: comment.value } })
    rejecting.value = false
    emit('changed', 'rejected')
    toasts.success(t('proposals.rejected'))
  }
  catch (e) { toasts.error(e); await refresh() }
  finally { busy.value = false }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div v-if="error" role="alert" class="alert">{{ t('errors.not_found') }}</div>
    <template v-else-if="p">
      <div class="flex flex-wrap items-center gap-2">
        <component :is="`h${headingLevel}`" class="font-semibold mr-auto" :class="headingLevel === 1 ? 'text-2xl' : 'text-lg'">{{ p.title }}</component>
        <ProposalStatus :status="p.status" />
      </div>
      <p class="text-sm opacity-80">
        {{ t('proposals.proposedBy') }} {{ p.proposedByName }}<span v-if="p.proposedByKind === 'agent'"> ({{ t('proposals.agent') }})</span><span v-if="p.viaClient"> ({{ t('proposals.via', { client: p.viaClient }) }})</span>
        · {{ when(p.createdAt) }}
        <template v-if="p.projectId"> · <NuxtLink :to="`/projects/${p.projectId}`" class="link">{{ p.projectName }}</NuxtLink></template>
        · {{ t('proposals.requiredLabel') }}: {{ p.required.map(x => t(`proposals.required.${x}`)).join(', ') || '—' }}
        <template v-if="p.status === 'pending'"> · {{ t('proposals.expires') }} {{ when(p.expiresAt) }}</template>
      </p>

      <section class="card bg-base-100 border border-base-300" :aria-labelledby="`h-reason-${id}`">
        <div class="card-body p-4 gap-1">
          <component :is="`h${Math.min(headingLevel + 1, 6)}`" :id="`h-reason-${id}`" class="font-semibold">{{ t('proposals.reason') }}</component>
          <p class="whitespace-pre-line text-sm">{{ p.reason }}</p>
        </div>
      </section>

      <div v-if="p.decidedByName && p.status !== 'executing'" role="status" class="alert" :class="{ 'alert-error': p.status === 'failed' }">
        <span>
          {{ t('proposals.decided', { status: t(`proposals.status.${p.status}`), name: p.decidedByName }) }}<template v-if="p.decidedAt"> · {{ when(p.decidedAt) }}</template>
          <template v-if="p.decisionComment"><br>{{ t('proposals.comment') }}: {{ p.decisionComment }}</template>
        </span>
      </div>

      <section :aria-labelledby="`h-ops-${id}`" class="flex flex-col gap-3">
        <component :is="`h${Math.min(headingLevel + 1, 6)}`" :id="`h-ops-${id}`" class="font-semibold">{{ t('proposals.operations') }}</component>
        <p class="text-xs opacity-70">{{ t('proposals.operationsHelp') }}</p>
        <ol class="flex flex-col gap-3">
          <li v-for="s in p.operations" :key="s.step" class="card bg-base-100 border border-base-300">
            <div class="card-body p-4 gap-2">
              <div class="flex flex-wrap items-center gap-2">
                <component :is="`h${Math.min(headingLevel + 2, 6)}`" class="font-medium mr-auto">{{ s.step + 1 }}. {{ opLabel(s) }}</component>
                <span v-if="s.outward" class="badge badge-sm badge-outline">{{ t('proposals.outward') }}</span>
                <span v-if="s.result" class="badge badge-sm" :class="{ 'badge-success': s.result.status === 'done', 'badge-error': s.result.status === 'failed', 'badge-ghost': s.result.status === 'skipped' }">
                  {{ t(`proposals.result.${s.result.status}`) }}<template v-if="s.result.status === 'failed'">: {{ te(`errors.${s.result.code}`) ? t(`errors.${s.result.code}`) : s.result.code }}</template>
                </span>
              </div>
              <p class="text-xs font-mono opacity-70 break-all">{{ s.method }} /api/v1{{ s.path }}</p>
              <AutomationSummary v-if="(s.operation === 'createAutomation' || s.operation === 'updateAutomation') && s.body" :rule="s.body as Record<string, any>" />
              <dl class="grid sm:grid-cols-[10rem_1fr] gap-x-3 gap-y-1 text-sm">
                <template v-for="(v, k) in { ...(s.params ?? {}), ...(s.query ?? {}) }" :key="`p-${k}`">
                  <dt class="font-mono text-xs opacity-70">{{ k }}</dt><dd class="font-mono text-xs break-all">{{ show(v) }}</dd>
                </template>
                <template v-for="[k, v] in bodyEntries(s)" :key="`b-${k}`">
                  <dt class="font-mono text-xs opacity-70"><label v-if="p.canApprove && s.editable.includes(k)" :for="`f-${id}-${s.step}-${k}`">{{ k }}</label><template v-else>{{ k }}</template></dt>
                  <dd>
                    <template v-if="p.canApprove && s.editable.includes(k)">
                      <textarea :id="`f-${id}-${s.step}-${k}`" v-model="drafts[`${s.step}.${k}`]" rows="3" maxlength="20000" class="textarea textarea-sm w-full" :aria-describedby="`fh-${id}-${s.step}-${k}`" />
                      <span :id="`fh-${id}-${s.step}-${k}`" class="text-xs opacity-70">{{ t('proposals.editable') }}</span>
                    </template>
                    <p v-else class="whitespace-pre-line break-words">{{ show(v) }}</p>
                  </dd>
                </template>
              </dl>
            </div>
          </li>
        </ol>
      </section>

      <section v-if="p.edits.length" class="card bg-base-100 border border-base-300" :aria-labelledby="`h-edits-${id}`">
        <div class="card-body p-4 gap-2">
          <component :is="`h${Math.min(headingLevel + 1, 6)}`" :id="`h-edits-${id}`" class="font-semibold">{{ t('proposals.edits') }}</component>
          <ul class="flex flex-col gap-2 text-sm">
            <li v-for="(e, i) in p.edits" :key="i">
              <span class="font-medium">{{ t('proposals.editBy', { name: e.editedByName, field: e.field, step: e.step + 1 }) }}</span>
              <span class="text-xs opacity-70"> · {{ when(e.createdAt) }}</span>
            </li>
          </ul>
        </div>
      </section>

      <div v-if="p.status === 'pending'" class="flex flex-col gap-2">
        <p v-if="!p.canApprove" class="text-sm opacity-70">{{ t('proposals.cannotApprove') }}</p>
        <div v-else class="flex flex-wrap gap-2">
          <button type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="approve">{{ t('proposals.approve') }}</button>
          <button v-if="changed.length" type="button" class="btn btn-sm" :disabled="busy" @click="onSave">{{ t('proposals.saveEdits') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" :aria-expanded="rejecting" :disabled="busy" @click="rejecting = !rejecting">{{ t('proposals.reject') }}</button>
        </div>
        <form v-if="rejecting" class="card bg-base-100 border border-base-300" @submit.prevent="reject">
          <div class="card-body p-4 gap-2">
            <label class="form-control"><span class="label text-sm">{{ t('proposals.rejectComment') }}</span>
              <textarea v-model="comment" required maxlength="2000" rows="2" class="textarea textarea-sm w-full" />
            </label>
            <div><button class="btn btn-sm" :disabled="busy">{{ t('proposals.confirmReject') }}</button></div>
          </div>
        </form>
      </div>
    </template>
  </div>
</template>

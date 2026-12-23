<script setup lang="ts">
// Automation rules of a project (its owner and admins) or of the whole installation (admins): list, editor, dry run
// and run log. Everything goes through /api/v1/automations; the server decides who may do what.
import type { Rule } from './AutomationEditor.vue'

interface ListRule extends Rule { status: 'disabled' | 'enabled' | 'paused' | 'archived', pausedReason: string | null, createdByName: string, lastRunAt: string | null }
interface TestResult { source: 'event' | 'sample', passed: boolean, conditions: { field: string, actual: string | null, passed: boolean }[], actions: { kind: string, text: string | null }[], creatorProblem: string | null }
interface Run { id: string, status: string, createdAt: string, eventType: string, taskTitle: string | null, ruleVersion: number, errorCode: string | null, steps: { kind: string, status: string, code?: string }[] }

const props = defineProps<{ projectId: string | null, canManage: boolean }>()
const { t, te } = useI18n()
const toasts = useToasts()
const { confirm } = useConfirm()
const query = computed(() => (props.projectId ? { projectId: props.projectId } : {}))
const [{ data: rules, refresh, error }, { data: people }, { data: hooks }] = await Promise.all([
  useRead<ListRule[]>('/api/v1/automations', { query, default: () => [] }),
  // People and agents by name (agent messages), and webhook destinations by name: a rule says who and where.
  useRead<{ id: string, name: string }[]>('/api/v1/users', { query: { kind: 'all' }, default: () => [] }),
  useRead<{ id: string, name: string }[]>('/api/v1/webhooks', { default: () => [] }),
])
// The installation view lists installation rules only; project rules live on their project.
const shown = computed(() => rules.value.filter(r => (props.projectId ? r.projectId === props.projectId : r.scope === 'installation')))

const editing = ref<ListRule | 'new' | null>(null)
// Opening another rule (or a new one) over an editor with unsaved edits asks first; so does Cancel·la.
const editorDirty = ref(false)
const discard = useDiscard()
// Focus: into the editor's first field once it is mounted; back to what opened it after Cancel·la or Desa (the
// rule's «Edita», or «Nova regla», which is shown again once the editor closes).
let opener: string | null = null
async function openEditor(r: ListRule | 'new' | null) {
  if (editing.value && !await discard(editorDirty.value)) return
  editorDirty.value = false
  const closing = r === null
  if (!closing) opener = r === 'new' ? 'rule-new' : `rule-edit-${r.id}`
  editing.value = r
  await nextTick()
  if (closing) returnFocus()
  else void focusEditor()
}
/** The editor loads its catalogue first (async setup): wait for its first field, briefly, then focus it. */
async function focusEditor(tries = 40) {
  for (let i = 0; i < tries; i++) {
    const el = document.querySelector<HTMLElement>('#rule-editor :is(input, select, textarea)')
    if (el) { el.focus(); return }
    await new Promise(r => setTimeout(r, 25))
  }
}
function returnFocus() { void nextTick(() => document.getElementById(opener ?? 'rule-new')?.focus()) }
const tests = reactive<Record<string, TestResult>>({})
const runs = reactive<Record<string, Run[] | undefined>>({})
const k = (s: string) => s.replace(/\./g, '_')
// Values as people read them: statuses and priorities in Catalan, people by name.
function val(v: string | null) {
  if (v == null) return t('automations.unassigned')
  for (const key of [`tasks.status.${v}`, `tasks.priorities.${v}`, `automations.actorKinds.${v}`, `requests.kind.${v}`, `requests.status.${v}`, `proposals.status.${v}`, `automations.commentResources.${v}`]) if (te(key)) return t(key)
  return people.value.find(p => p.id === v)?.name ?? v
}
const fmt = (iso: string) => new Date(iso).toLocaleString('ca', { dateStyle: 'short', timeStyle: 'short' })
const tone = (s: string) => ({ enabled: 'badge-success', paused: 'badge-warning', disabled: 'badge-ghost', archived: 'badge-ghost', succeeded: 'badge-success', failed: 'badge-error' } as Record<string, string>)[s] ?? 'badge-ghost'

async function setStatus(r: ListRule, to: 'enable' | 'disable' | 'archive') {
  if (to === 'archive' && !await confirm({ title: t('automations.archive'), text: t('automations.archiveConfirm'), confirmLabel: t('automations.archive'), danger: true })) return
  try { await $fetch(`/api/v1/automations/${r.id}/${to}` as string, { method: 'POST', body: { version: r.version } }) }
  catch (e) { toasts.error(e) }
  await refresh()
}
async function test(r: ListRule) {
  try { tests[r.id] = await $fetch<TestResult>(`/api/v1/automations/${r.id}/test` as string, { method: 'POST', body: {} }) }
  catch (e) { toasts.error(e) }
}
async function toggleRuns(r: ListRule) {
  if (runs[r.id]) { runs[r.id] = undefined; return }
  try { runs[r.id] = await $fetch<Run[]>(`/api/v1/automations/${r.id}/runs` as string) }
  catch (e) { toasts.error(e) }
}
async function saved() {
  editing.value = null
  await refresh()
}
// The rule in words, all three parts: when, if (the real conditions, values by name) and what it does (with the state,
// the text or who is told) — so a rule can be checked without opening the editor.
const tk = (key: string, fallback: string) => (te(key) ? t(key) : fallback)
function when(r: Rule) {
  const p = (r.trigger.params ?? {}) as Record<string, any>
  const n = Number(p.days)
  const extra = p.frequency ? `${tk(`automations.frequencies.${p.frequency}`, p.frequency)}, ${p.time}`
    : p.days !== undefined ? t('projectView.ruleDays', { n }, n)
      : p.percent !== undefined ? t('projectView.rulePercent', { n: p.percent })
        : p.level ? t(`automations.healthLevels.${p.level === 'off_track' ? 'off_track' : 'at_risk'}`) : ''
  const event = tk(`automations.events.${k(r.trigger.type)}`, r.trigger.type)
  return extra ? `${event}: ${extra}` : event
}
/** «El nou estat és Bloquejada», «La prioritat no és Baixa ni Normal»: a sentence, not the schema. */
function cond(c: Rule['conditions'][number]) {
  const subject = tk(`projectView.subject.${k(c.field)}`, tk(`automations.fields.${k(c.field)}`, c.field))
  const values = c.values.map(val)
  const list = values.length > 1 ? `${values.slice(0, -1).join(', ')} ${c.op === 'in' ? t('projectView.or') : t('projectView.nor')} ${values.at(-1)}` : values[0] ?? '—'
  return t(c.op === 'in' ? 'projectView.condIs' : 'projectView.condIsNot', { subject, values: list })
}
function actionDetail(a: Rule['actions'][number]) {
  const who = [...(a.roles ?? []).map((x: string) => tk(`automations.roles.${x}`, x)), ...(a.userIds ?? []).map((x: string) => val(x))]
  const parts = [
    a.kind === 'notify' && who.length ? who.join(', ') : null,
    a.status ? val(a.status) : null,
    a.priority ? val(a.priority) : null,
    a.assigneeRole ? tk(`automations.roles.${a.assigneeRole}`, a.assigneeRole) : a.assigneeId ? val(a.assigneeId) : null,
    a.kind === 'webhook' ? hooks.value.find(h => h.id === a.destinationId)?.name ?? t('projectView.hookUnknown') : null,
    a.kind === 'agent.message' && a.agentId ? val(a.agentId) : null,
    a.dueInDays != null ? t('projectView.dueIn', { n: a.dueInDays }, Number(a.dueInDays)) : null,
    a.title ? `«${a.title}»` : a.text ? `«${a.text}»` : null,
  ].filter(Boolean)
  return parts.join(' · ')
}
</script>

<template>
  <div class="flex flex-col gap-3 sm:gap-4">
    <div class="flex flex-wrap items-center gap-2">
      <h2 class="section-title flex-1">{{ t('automations.title') }}</h2>
      <button v-if="canManage && !editing" id="rule-new" class="btn btn-primary btn-sm gap-2" @click="openEditor('new')"><AppIcon name="plus" :size="16" />{{ t('automations.new') }}</button>
    </div>
    <p class="text-sm muted max-sm:hidden max-w-3xl">{{ projectId ? t('automations.help') : `${t('automations.help')} ${t('automations.helpInstallation')}` }}</p>
    <details class="sm:hidden text-sm">
      <summary class="disclosure">{{ t('projectView.howRules') }}</summary>
      <p class="muted mt-1">{{ projectId ? t('automations.help') : `${t('automations.help')} ${t('automations.helpInstallation')}` }}</p>
    </details>

    <AutomationEditor v-if="editing" id="rule-editor" :key="editing === 'new' ? 'new' : editing.id" :project-id="projectId" :rule="editing === 'new' ? null : editing" @saved="editorDirty = false; saved().then(returnFocus)" @cancel="openEditor(null)" @dirty="v => (editorDirty = v)" />

    <div v-if="error" class="card bg-base-100"><LoadError @retry="refresh()" /></div>
    <p v-else-if="!shown.length && !editing" class="text-sm muted">{{ t('automations.empty') }}</p>

    <article v-for="r in shown" :key="r.id" class="card bg-base-100" :aria-labelledby="`rule-${r.id}`">
      <div class="card-body gap-3">
        <div class="flex flex-wrap items-center gap-2">
          <h3 :id="`rule-${r.id}`" class="font-semibold flex-1 min-w-0 break-words">{{ r.name }}</h3>
          <span class="badge badge-sm" :class="tone(r.status)">{{ t(`automations.status.${r.status}`) }}</span>
        </div>
        <dl class="grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[minmax(6rem,auto)_1fr]">
          <dt class="font-semibold">{{ t('automations.when') }}</dt>
          <dd>{{ when(r) }}</dd>
          <dt class="font-semibold">{{ t('automations.if') }}</dt>
          <dd>
            <ul v-if="r.conditions.length" class="list-disc ps-5"><li v-for="(c, i) in r.conditions" :key="i">{{ cond(c) }}</li></ul>
            <span v-else class="muted">{{ t('projectView.noConditions') }}</span>
          </dd>
          <dt class="font-semibold">{{ t('automations.then') }}</dt>
          <dd>
            <ol class="list-decimal ps-5"><li v-for="(a, i) in r.actions" :key="i">{{ t(`automations.actions.${k(a.kind)}`) }}<template v-if="actionDetail(a)">: {{ actionDetail(a) }}</template></li></ol>
          </dd>
        </dl>
        <p v-if="r.status === 'paused' && r.pausedReason" class="alert alert-warning text-sm py-2 font-medium">{{ t(`automations.status.paused`) }}: {{ t(`automations.paused.${r.pausedReason}`) }}</p>
        <p class="text-meta muted">
          {{ t('automations.createdBy', { name: r.createdByName }) }} ·
          {{ r.lastRunAt ? t('automations.lastRun', { when: fmt(r.lastRunAt) }) : t('automations.never') }}
        </p>
        <!-- A paused rule: first see why (the log), then switch it back on. -->
        <div class="flex flex-wrap items-center gap-2">
          <button v-if="r.status === 'paused'" class="btn btn-sm btn-primary" :aria-expanded="!!runs[r.id]" @click="toggleRuns(r)">{{ t('projectView.reviewError') }}</button>
          <template v-if="canManage">
            <button v-if="r.status === 'paused'" class="btn btn-sm" @click="setStatus(r, 'enable')">{{ t('projectView.reenable') }}</button>
            <button v-else-if="r.status !== 'enabled'" class="btn btn-sm" @click="setStatus(r, 'enable')">{{ t('automations.enable') }}</button>
            <button v-else class="btn btn-sm" @click="setStatus(r, 'disable')">{{ t('automations.disable') }}</button>
            <button :id="`rule-edit-${r.id}`" class="btn btn-sm btn-ghost" @click="openEditor(r)">{{ t('common.edit') }}</button>
          </template>
          <button v-if="!canManage" class="btn btn-sm btn-ghost" :title="t('automations.testHelp')" @click="test(r)">{{ t('automations.test') }}</button>
          <button v-if="!canManage && r.status !== 'paused'" class="btn btn-sm btn-ghost" :aria-expanded="!!runs[r.id]" @click="toggleRuns(r)">{{ t('automations.runs') }}</button>
        </div>
        <!-- Less frequent actions, one step away: dry run, the log (unless the error already leads to it) and archive. -->
        <details v-if="canManage" class="text-sm">
          <summary class="disclosure">{{ t('projectView.moreActions') }}<span class="sr-only">: {{ r.name }}</span></summary>
          <div class="flex flex-wrap gap-2 mt-2">
            <button class="btn btn-sm" :title="t('automations.testHelp')" @click="test(r)">{{ t('automations.test') }}</button>
            <button v-if="r.status !== 'paused'" class="btn btn-sm" :aria-expanded="!!runs[r.id]" @click="toggleRuns(r)">{{ t('automations.runs') }}</button>
            <button class="btn btn-sm btn-ghost" @click="setStatus(r, 'archive')">{{ t('automations.archive') }}</button>
          </div>
        </details>

        <section v-if="tests[r.id]" class="rounded-field border border-(--edge) p-3 text-sm flex flex-col gap-1" aria-live="polite">
          <p class="text-meta muted">{{ t(`automations.testSource.${tests[r.id]!.source}`) }}</p>
          <ul>
            <li v-for="c in tests[r.id]!.conditions" :key="c.field">{{ c.passed ? '✓' : '✗' }} {{ t(`automations.fields.${k(c.field)}`) }} ({{ t('automations.actual', { value: val(c.actual) }) }})</li>
          </ul>
          <p class="font-medium">{{ tests[r.id]!.passed ? t('automations.testPassed') : t('automations.testNotPassed') }}</p>
          <ol v-if="tests[r.id]!.passed" class="list-decimal ps-5">
            <li v-for="(a, i) in tests[r.id]!.actions" :key="i">{{ t(`automations.actions.${k(a.kind)}`) }}<template v-if="a.text">: «{{ a.text }}»</template></li>
          </ol>
          <p v-if="tests[r.id]!.creatorProblem" class="font-medium">{{ t('automations.testCreator', { reason: t(`automations.paused.${tests[r.id]!.creatorProblem}`) }) }}</p>
        </section>

        <section v-if="runs[r.id]" class="text-sm" :aria-label="t('automations.runs')">
          <p class="text-meta muted mb-1">{{ t('automations.runsHelp') }}</p>
          <p v-if="!runs[r.id]!.length" class="muted">{{ t('automations.runsEmpty') }}</p>
          <ul v-else class="rows">
            <li v-for="run in runs[r.id]" :key="run.id" class="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span class="num whitespace-nowrap muted">{{ fmt(run.createdAt) }}</span>
              <span class="flex-1 basis-40 min-w-0 break-words">{{ run.taskTitle ?? t(`automations.events.${k(run.eventType)}`) }}</span>
              <span class="badge badge-sm" :class="tone(run.status)">{{ t(`automations.runStatus.${run.status}`) }}</span>
              <span class="w-full text-meta">
                <span v-for="(st, i) in run.steps" :key="i">{{ i ? ' · ' : '' }}{{ t(`automations.actions.${k(st.kind)}`) }}: {{ t(`automations.stepStatus.${st.status}`) }}<template v-if="st.code"> ({{ st.code }})</template></span>
              </span>
            </li>
          </ul>
        </section>
      </div>
    </article>
  </div>
</template>

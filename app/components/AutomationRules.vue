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
const { data: rules, refresh } = await useFetch<ListRule[]>('/api/v1/automations', { query, default: () => [] })
// The installation view lists installation rules only; project rules live on their project.
const shown = computed(() => rules.value.filter(r => (props.projectId ? r.projectId === props.projectId : r.scope === 'installation')))

const editing = ref<ListRule | 'new' | null>(null)
const tests = reactive<Record<string, TestResult>>({})
const runs = reactive<Record<string, Run[] | undefined>>({})
const k = (s: string) => s.replace(/\./g, '_')
const { data: people } = await useFetch<{ id: string, name: string }[]>('/api/v1/users', { default: () => [] })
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
const summary = (r: Rule) => r.actions.map(a => t(`automations.actions.${k(a.kind)}`)).join(' → ')
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="card bg-base-100 border border-base-300">
      <div class="card-body p-4 gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <h2 class="font-semibold flex-1">{{ t('automations.title') }}</h2>
          <button v-if="canManage && !editing" class="btn btn-primary btn-sm" @click="editing = 'new'">{{ t('automations.new') }}</button>
        </div>
        <p class="text-sm">{{ projectId ? t('automations.help') : `${t('automations.help')} ${t('automations.helpInstallation')}` }}</p>
      </div>
    </div>

    <AutomationEditor v-if="editing" :project-id="projectId" :rule="editing === 'new' ? null : editing" @saved="saved" @cancel="editing = null" />

    <p v-if="!shown.length && !editing" class="text-sm opacity-70">{{ t('automations.empty') }}</p>

    <article v-for="r in shown" :key="r.id" class="card bg-base-100 border border-base-300" :aria-labelledby="`rule-${r.id}`">
      <div class="card-body p-4 gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <h3 :id="`rule-${r.id}`" class="font-semibold flex-1 min-w-0">{{ r.name }}</h3>
          <span class="badge" :class="tone(r.status)">{{ t(`automations.status.${r.status}`) }}</span>
        </div>
        <p class="text-sm"><strong>{{ t('automations.when') }}:</strong> {{ t(`automations.events.${k(r.trigger.type)}`) }} · <strong>{{ t('automations.then') }}:</strong> {{ summary(r) }}</p>
        <p v-if="r.status === 'paused' && r.pausedReason" class="text-sm alert alert-warning py-2">{{ t(`automations.status.paused`) }}: {{ t(`automations.paused.${r.pausedReason}`) }}</p>
        <p class="text-xs opacity-70">
          {{ t('automations.createdBy', { name: r.createdByName }) }} ·
          {{ r.lastRunAt ? t('automations.lastRun', { when: fmt(r.lastRunAt) }) : t('automations.never') }}
        </p>
        <div class="flex flex-wrap gap-2">
          <template v-if="canManage">
            <button v-if="r.status !== 'enabled'" class="btn btn-sm btn-primary" @click="setStatus(r, 'enable')">{{ t('automations.enable') }}</button>
            <button v-else class="btn btn-sm" @click="setStatus(r, 'disable')">{{ t('automations.disable') }}</button>
            <button class="btn btn-sm" @click="editing = r">{{ t('common.edit') }}</button>
          </template>
          <button class="btn btn-sm" :title="t('automations.testHelp')" @click="test(r)">{{ t('automations.test') }}</button>
          <button class="btn btn-sm btn-ghost" :aria-expanded="!!runs[r.id]" @click="toggleRuns(r)">{{ t('automations.runs') }}</button>
          <button v-if="canManage" class="btn btn-sm btn-ghost" @click="setStatus(r, 'archive')">{{ t('automations.archive') }}</button>
        </div>

        <section v-if="tests[r.id]" class="border border-base-300 rounded-sm p-3 text-sm flex flex-col gap-1" aria-live="polite">
          <p class="text-xs opacity-70">{{ t(`automations.testSource.${tests[r.id]!.source}`) }}</p>
          <ul>
            <li v-for="c in tests[r.id]!.conditions" :key="c.field">{{ c.passed ? '✓' : '✗' }} {{ t(`automations.fields.${k(c.field)}`) }} ({{ t('automations.actual', { value: val(c.actual) }) }})</li>
          </ul>
          <p class="font-medium">{{ tests[r.id]!.passed ? t('automations.testPassed') : t('automations.testNotPassed') }}</p>
          <ol v-if="tests[r.id]!.passed" class="list-decimal ps-5">
            <li v-for="(a, i) in tests[r.id]!.actions" :key="i">{{ t(`automations.actions.${k(a.kind)}`) }}<template v-if="a.text">: «{{ a.text }}»</template></li>
          </ol>
          <p v-if="tests[r.id]!.creatorProblem" class="text-warning-content">{{ t('automations.testCreator', { reason: t(`automations.paused.${tests[r.id]!.creatorProblem}`) }) }}</p>
        </section>

        <section v-if="runs[r.id]" class="text-sm" :aria-label="t('automations.runs')">
          <p class="text-xs opacity-70 mb-1">{{ t('automations.runsHelp') }}</p>
          <p v-if="!runs[r.id]!.length" class="opacity-70">{{ t('automations.runsEmpty') }}</p>
          <div v-else class="overflow-x-auto">
            <table class="table table-sm">
              <tbody>
                <tr v-for="run in runs[r.id]" :key="run.id">
                  <td class="num whitespace-nowrap">{{ fmt(run.createdAt) }}</td>
                  <td>{{ run.taskTitle ?? t(`automations.events.${k(run.eventType)}`) }}</td>
                  <td><span class="badge badge-sm" :class="tone(run.status)">{{ t(`automations.runStatus.${run.status}`) }}</span></td>
                  <td class="text-xs">
                    <span v-for="(s, i) in run.steps" :key="i">{{ i ? ' · ' : '' }}{{ t(`automations.actions.${k(s.kind)}`) }}: {{ t(`automations.stepStatus.${s.status}`) }}<template v-if="s.code"> ({{ s.code }})</template></span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </article>
  </div>
</template>

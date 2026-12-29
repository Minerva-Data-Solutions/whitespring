<script setup lang="ts">
// Tasques › «Equip» (visual-redesign 01, OR-7): what each person has to act on — a row per person (me first, «Sense
// responsable» last), «Per fer» and «En marxa». A task in review is on its reviewer's row, marked «Per revisar». Three
// per cell and «Mostra'n N més»; «Només incidències» keeps the overdue and blocked ones. All of it from GET /tasks/team.
// Each person comes with the work tree they share (v0.44.0); «El bosc de l'equip» shows them all side by side,
// and each one opens larger with what hangs from it (well-done, v0.49.0).
import type { SharedTree } from '#shared/utils/work-tree'

interface TeamTask {
  id: string, title: string, status: string, dueDate: string | null, overdue: boolean, toReview: boolean
  project: { id: string, name: string, status: 'active' | 'on_hold' | 'draft' }
  assignee: { id: string, name: string } | null, reviewer: { id: string, name: string } | null
}
interface TeamRow { person: { id: string, name: string, kind: string } | null, me: boolean, tree: SharedTree | null, doneThisWeek: number, todo: TeamTask[], doing: TeamTask[] }
const { t } = useI18n()
const { day } = useFormat()
const { sheetLink } = useTaskSheet()
const issues = usePersistedRef('tasks.team.issues', false)
const { data, error, refresh, pending } = useRead<{ today: string, issues: number, rows: TeamRow[] }>('/api/v1/tasks/team', { query: computed(() => ({ issues: issues.value ? 'true' : undefined })) })
const SHOWN = 3
const expanded = ref<Record<string, boolean>>({})
const key = (r: TeamRow, col: 'todo' | 'doing') => `${r.person?.id ?? 'none'}:${col}`
const shown = (r: TeamRow, col: 'todo' | 'doing') => (expanded.value[key(r, col)] ? r[col] : r[col].slice(0, SHOWN))
const totals = computed(() => ({ todo: data.value?.rows.reduce((n, r) => n + r.todo.length, 0) ?? 0, doing: data.value?.rows.reduce((n, r) => n + r.doing.length, 0) ?? 0 }))
const forest = ref<{ open: () => void }>()
const personTree = ref<{ open: (shared: { person: { id: string, name: string }, tree: SharedTree }) => void }>()
defineExpose({ refresh })
</script>

<template>
  <div class="flex flex-col gap-3" data-task-team>
    <div class="flex flex-wrap items-center gap-2">
      <button type="button" class="btn btn-sm gap-1.5" :class="issues ? 'pick-on' : ''" :aria-pressed="issues" @click="issues = !issues">
        <AppIcon name="warn" :size="14" />{{ t('team.issuesOnly') }}<span v-if="data?.issues" class="badge badge-sm num">{{ data.issues }}</span>
      </button>
      <button type="button" class="btn btn-sm ml-auto" aria-haspopup="dialog" @click="forest?.open()">{{ t('team.forest.title') }}</button>
    </div>
    <LoadError v-if="error" @retry="refresh()" />
    <div v-else-if="!data && pending" class="skeleton h-48 w-full" />
    <EmptyState v-else-if="!data?.rows.length" icon="tasks" :title="issues ? t('team.noIssuesTitle') : t('team.emptyTitle')" :text="issues ? t('team.noIssuesText') : t('team.emptyText')" />
    <div v-else class="team-table card bg-base-100 overflow-hidden">
      <div class="max-md:hidden grid grid-cols-(--team-columns) border-b border-[var(--line)] text-sm font-semibold" aria-hidden="true">
        <span class="px-3 py-2">{{ t('team.whose') }}</span>
        <span class="px-3 py-2 border-l border-[var(--line)]">{{ t('team.todo') }} <span class="muted font-normal">· {{ totals.todo }}</span></span>
        <span class="px-3 py-2 border-l border-[var(--line)]">{{ t('team.doing') }} <span class="muted font-normal">· {{ totals.doing }}</span></span>
      </div>
      <section v-for="r in data.rows" :key="r.person?.id ?? 'none'" class="grid md:grid-cols-(--team-columns) border-b border-[var(--line)] last:border-b-0" :aria-label="r.person ? r.person.name : t('tasks.unassigned')">
        <div class="flex items-center gap-3 px-3 py-2.5 max-md:bg-base-200">
          <AvatarDot :name="r.person?.name" size="lg" :agent="r.person?.kind === 'agent'" />
          <div class="min-w-0 flex-1">
            <h2 class="font-semibold break-words">{{ r.person ? r.person.name : t('tasks.unassigned') }}<span v-if="r.me" class="font-normal muted">{{ ` ${t('team.you')}` }}</span></h2>
            <p v-if="r.person?.kind === 'agent'" class="text-meta muted">{{ t('team.agent') }}</p>
            <p v-if="r.tree" class="text-meta">{{ t('today.tree.level', { n: r.tree.level, name: t(`today.tree.levels.${r.tree.level}`) }) }}</p>
            <p v-if="r.doneThisWeek" class="text-meta muted"><AppIcon name="check" :size="12" class="inline-block align-[-1px] mr-1" />{{ t('team.doneThisWeek', { n: r.doneThisWeek }, r.doneThisWeek) }}</p>
          </div>
          <button v-if="r.tree && r.person" type="button" class="shrink-0 cursor-pointer rounded-field" :aria-label="t('wellDone.openTree', { name: r.person.name })" @click="personTree?.open({ person: r.person, tree: r.tree })"><LazyTreePicture :tree="r.tree" :same-scale="0.5" class="w-16 h-18" /></button>
        </div>
        <div v-for="col in (['todo', 'doing'] as const)" :key="col" class="px-3 py-2 md:border-l border-[var(--line)] min-w-0">
          <h3 class="md:hidden text-meta font-semibold muted mb-1">{{ t(`team.${col}`) }} · {{ r[col].length }}</h3>
          <p v-if="!r[col].length" class="text-sm muted py-1">{{ t(`team.none_${col}`) }}</p>
          <ul v-else class="flex flex-col divide-y divide-[var(--line)]">
            <li v-for="x in shown(r, col)" :key="x.id" class="py-1.5 pl-2 border-l-4" :class="x.overdue || x.status === 'blocked' ? 'border-[var(--late)]' : 'border-transparent'" :data-task="x.id">
              <div class="flex flex-wrap items-baseline gap-x-2">
                <NuxtLink :to="sheetLink(x.id)" class="link link-hover font-semibold flex-1 min-w-32 min-h-6 break-words">{{ x.title }}</NuxtLink>
                <span v-if="x.overdue" class="text-meta text-[var(--late)] font-semibold inline-flex items-center gap-1 whitespace-nowrap"><AppIcon name="warn" :size="12" />{{ t('team.overdue', { date: day(x.dueDate) }) }}</span>
                <span v-else-if="x.dueDate" class="text-meta muted whitespace-nowrap">{{ day(x.dueDate) }}</span>
              </div>
              <p class="text-meta muted flex flex-wrap items-center gap-x-1.5">
                <template v-if="x.status === 'in_review'">
                  <span class="badge badge-sm status-pill status-in_review">{{ t('team.toReview') }}</span>
                  <span>{{ x.toReview ? t('team.by', { name: x.assignee?.name ?? t('tasks.unassigned') }) : t('team.noReviewer') }}</span>
                </template>
                <span v-else-if="x.status === 'blocked'" class="text-[var(--late)] font-semibold">{{ t('tasks.status.blocked') }}</span>
                <span v-else-if="x.status !== 'pending'" class="font-semibold text-base-content">{{ t(`tasks.status.${x.status}`) }}</span>
                <span v-if="x.project.status !== 'active'" class="badge badge-sm badge-outline">{{ t(`projects.status.${x.project.status}`) }}</span>
                <NuxtLink :to="`/projects/${x.project.id}`" class="link link-hover break-words inline-flex items-center min-h-6">{{ x.project.name }}</NuxtLink>
              </p>
            </li>
          </ul>
          <button v-if="r[col].length > SHOWN" type="button" class="link text-sm font-medium min-h-9 sm:min-h-6 mt-1" :aria-expanded="!!expanded[key(r, col)]" @click="expanded = { ...expanded, [key(r, col)]: !expanded[key(r, col)] }">
            {{ expanded[key(r, col)] ? t('team.showLess') : t('team.showMore', { n: r[col].length - SHOWN }) }}
          </button>
        </div>
      </section>
    </div>
    <TeamForest ref="forest" />
    <PersonTree ref="personTree" />
  </div>
</template>

<style scoped>
.team-table { --team-columns: 15rem 1fr 1fr; }
@media (width >= 80rem) { .team-table { --team-columns: 20rem 1fr 1fr; } }
</style>

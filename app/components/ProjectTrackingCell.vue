<script setup lang="ts">
// A project's row in Projects: hours against budget with the consumption bar, open work and the blocked tasks (a link to
// the project's tasks filtered by «Bloquejada»). The same block on desktop and under the name on phones; every number
// comes from GET /projects (unknown budget → no consumption, never 0).
const props = defineProps<{
  project: { id: string, name: string, budget: { budgetMinutes: number | null } | null, tracking: { closedSeconds: number, openTasks: number, blockedTasks: number, consumption: number | null } }
}>()
const { t } = useI18n()
const hours = (seconds: number) => formatMinutes(Math.round(seconds / 60))
const pctOf = (x: number) => `${Math.round(x * 100)} %`
const tr = computed(() => props.project.tracking)
</script>

<template>
  <div class="flex flex-col gap-1">
    <div class="flex items-center gap-2">
      <span class="num whitespace-nowrap">{{ project.budget?.budgetMinutes != null ? t('projectView.hoursOf', { closed: hours(tr.closedSeconds), budget: formatMinutes(project.budget.budgetMinutes) }) : t('projectView.hoursNoBudget', { closed: hours(tr.closedSeconds) }) }}</span>
      <span v-if="tr.consumption != null" class="flex-1 min-w-12 max-w-24 h-2 rounded-full border border-base-300 bg-base-200 overflow-hidden" role="img" :aria-label="`${t('summary.consumption')}: ${pctOf(tr.consumption)}`">
        <span class="block h-full" :class="tr.consumption > 1 ? 'bg-[var(--late)]' : 'bg-base-content'" :style="{ width: `${Math.min(100, Math.round(tr.consumption * 100))}%` }" />
      </span>
      <span v-if="tr.consumption != null && tr.consumption > 1" class="inline-flex items-center gap-1 text-[var(--late)] font-bold text-meta whitespace-nowrap"><AppIcon name="warn" :size="14" />{{ pctOf(tr.consumption) }}<span class="sr-only">: {{ t('projects.overBudget') }}</span></span>
    </div>
    <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-meta">
      <span class="muted">{{ t('projectView.openTasksN', { n: tr.openTasks }, tr.openTasks) }}</span>
      <!-- The visible words start the accessible name (WCAG 2.5.3); phones get a 36 px target around the badge. -->
      <NuxtLink v-if="tr.blockedTasks" :to="{ path: `/projects/${project.id}`, query: { tab: 'tasks', status: 'blocked' } }" class="inline-flex items-center max-md:min-h-9 rounded-sm" :aria-label="t('projects.blockedLink', { n: tr.blockedTasks, project: project.name }, tr.blockedTasks)">
        <span class="badge badge-sm badge-error gap-1 hover:underline">{{ t('projectView.blockedN', { n: tr.blockedTasks }, tr.blockedTasks) }}<AppIcon name="right" :size="12" /></span>
      </NuxtLink>
    </div>
  </div>
</template>

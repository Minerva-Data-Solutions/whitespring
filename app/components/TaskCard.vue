<script setup lang="ts">
// One task on the board (task-board 02; ui-review B): a stable hierarchy, so the eye finds each thing in the same place
// on every card. The title (it opens the task sheet) and the priority (high or urgent, in words); a context line (the
// project on the Tasks board, the goal); then the signals in fixed cells — person · due date on one row, hours against
// the estimate · subtasks on the next. Hours over the estimate (the server says so: `overEstimate`) carry an icon and a
// word, never only colour. `actions` holds whatever moves the card (task-board 03).
export interface BoardCard {
  id: string, title: string, status: string, priority: string, dueDate: string | null, overdue: boolean, assigneeId: string | null, assigneeName: string | null,
  projectId: string, projectName: string, estimateMinutes: number | null, loggedMinutes: number, overEstimate: boolean, subtasks: { done: number, total: number } | null,
  goal: { id: string, title: string } | null, version: number
}
const props = defineProps<{ card: BoardCard, showProject?: boolean }>()
const { t } = useI18n()
const { sheetLink } = useTaskSheet()
const closed = computed(() => props.card.status === 'done' || props.card.status === 'cancelled')
const hours = computed(() => (props.card.estimateMinutes != null ? `${formatMinutes(props.card.loggedMinutes)} / ${formatMinutes(props.card.estimateMinutes)}` : props.card.loggedMinutes ? formatMinutes(props.card.loggedMinutes) : null))
const context = computed(() => [props.showProject ? props.card.projectName : null, props.card.goal ? t('board.goal', { title: props.card.goal.title }) : null].filter(Boolean).join(' · '))
</script>

<template>
  <article :id="`board-card-${card.id}`" tabindex="-1" class="rounded-field border border-[var(--field-line)] bg-base-100 p-3 text-sm flex flex-col gap-2" :aria-labelledby="`board-title-${card.id}`">
    <div class="flex flex-col gap-0.5">
      <div class="flex items-start gap-2">
        <NuxtLink :id="`board-title-${card.id}`" :to="sheetLink(card.id)" class="font-semibold link link-hover flex-1 min-w-0 inline-flex items-center min-h-6 break-words" :class="{ 'line-through muted font-normal': closed }">{{ card.title }}</NuxtLink>
        <PriorityBadge :priority="card.priority" class="mt-0.5" />
      </div>
      <p v-if="context" class="muted text-meta break-words">{{ context }}</p>
    </div>
    <!-- Signals in fixed cells: person · due date, then hours · subtasks (the second row only when either exists); the
         left ones start at the left edge, the right ones end at the right edge, on every card. -->
    <div class="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 text-meta">
      <span class="inline-flex items-center gap-1 min-w-0" :class="{ muted: !card.assigneeName }"><AppIcon name="user" :size="12" class="muted" /><span class="truncate">{{ card.assigneeName ?? t('tasks.unassigned') }}</span></span>
      <span class="justify-self-end text-right"><DueDate v-if="card.dueDate" :date="card.dueDate" :closed="closed" /><span v-else class="muted">{{ t('board.noDue') }}</span></span>
      <template v-if="hours || card.subtasks">
        <span v-if="hours" class="num inline-flex flex-wrap items-center gap-x-1 min-w-0" :class="card.overEstimate ? 'font-bold text-[var(--late)]' : ''" :title="t('board.hoursHelp')">
          <AppIcon :name="card.overEstimate ? 'warn' : 'time'" :size="12" :class="{ muted: !card.overEstimate }" /><span class="sr-only">{{ t('board.hours') }}: </span><span class="whitespace-nowrap">{{ hours }}</span><span v-if="card.overEstimate">{{ t('board.overEstimate') }}</span>
        </span>
        <span v-else />
        <span v-if="card.subtasks" class="num muted justify-self-end text-right">{{ t('board.subtasks', { done: card.subtasks.done, total: card.subtasks.total }) }}</span>
      </template>
    </div>
    <div class="flex items-center gap-1"><slot name="actions" /></div>
  </article>
</template>

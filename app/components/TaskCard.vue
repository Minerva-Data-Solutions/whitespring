<script setup lang="ts">
// One task on the board (task-board 02): the title opens the task sheet; person, due date, priority (high or urgent,
// in words), hours against the estimate (never a share without one), project, subtasks and goal. `actions` holds
// whatever moves the card (task-board 03).
export interface BoardCard {
  id: string, title: string, status: string, priority: string, dueDate: string | null, overdue: boolean, assigneeId: string | null, assigneeName: string | null,
  projectId: string, projectName: string, estimateMinutes: number | null, loggedMinutes: number, subtasks: { done: number, total: number } | null,
  goal: { id: string, title: string } | null, version: number
}
const props = defineProps<{ card: BoardCard, showProject?: boolean }>()
const { t } = useI18n()
const { sheetLink } = useTaskSheet()
const closed = computed(() => props.card.status === 'done' || props.card.status === 'cancelled')
const hours = computed(() => (props.card.estimateMinutes ? `${formatMinutes(props.card.loggedMinutes)} / ${formatMinutes(props.card.estimateMinutes)}` : props.card.loggedMinutes ? formatMinutes(props.card.loggedMinutes) : null))
</script>

<template>
  <article :id="`board-card-${card.id}`" tabindex="-1" class="rounded-field border border-[var(--field-line)] bg-base-100 p-3 text-sm flex flex-col gap-2" :aria-labelledby="`board-title-${card.id}`">
    <div class="flex items-start gap-2">
      <NuxtLink :id="`board-title-${card.id}`" :to="sheetLink(card.id)" class="font-semibold link link-hover flex-1 min-w-0 inline-flex items-center min-h-6 break-words" :class="{ 'line-through muted font-normal': closed }">{{ card.title }}</NuxtLink>
      <span v-if="card.priority === 'urgent' || card.priority === 'high'" class="badge badge-sm shrink-0" :class="card.priority === 'urgent' ? 'badge-error' : 'badge-warning'">{{ t(`tasks.priorities.${card.priority}`) }}</span>
    </div>
    <div class="muted text-meta flex flex-wrap items-center gap-x-3 gap-y-1">
      <span v-if="showProject">{{ card.projectName }}</span>
      <span>{{ card.assigneeName ?? t('tasks.unassigned') }}</span>
      <DueDate v-if="card.dueDate" :date="card.dueDate" :closed="closed" />
      <span v-if="hours" class="num" :title="t('board.hoursHelp')"><AppIcon name="time" :size="12" class="inline -mt-0.5" /> {{ hours }}</span>
      <span v-if="card.subtasks" class="num">{{ t('board.subtasks', { done: card.subtasks.done, total: card.subtasks.total }) }}</span>
      <span v-if="card.goal" class="truncate max-w-full">{{ t('board.goal', { title: card.goal.title }) }}</span>
    </div>
    <div class="flex items-center gap-1"><slot name="actions" /></div>
  </article>
</template>

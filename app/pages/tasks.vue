<script setup lang="ts">
const { t } = useI18n()
const { sheetLink } = useTaskSheet()
useHead({ title: t('tasks.title') })
const me = useMe()
const toasts = useToasts()
const timer = useTimer()
const mine = usePersistedRef('tasks.mine', true)
const status = usePersistedRef('tasks.status', 'pending,ready,in_progress,blocked,in_review')
const q = usePersistedRef('tasks.q', '')
const statuses = TASK_STATUSES
const { data, refresh, error } = await useFetch('/api/v1/tasks', {
  query: computed(() => ({ assigneeId: mine.value ? me.value?.id : undefined, status: status.value || undefined, q: q.value || undefined })),
})

async function setStatus(task: { id: string, version: number }, value: string) {
  let accepted = false
  try {
    await $fetch(`/api/v1/tasks/${task.id}`, { method: 'PATCH', body: { version: task.version, status: value } })
    accepted = true
  }
  catch (e) { toasts.error(e) }
  await refresh() // also puts the select back if the server said no
  // Offering to stop the timer only makes sense once the task really is done or cancelled.
  if (accepted) await timer.afterStatusChange(task.id, value)
}
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('tasks.title')">
      <template #actions><a href="/api/v1/exports/tasks.csv" class="btn btn-sm btn-ghost gap-2"><AppIcon name="download" :size="16" />{{ t('settings.csv') }}</a></template>
    </PageHeader>
    <div class="flex flex-wrap gap-3 items-center">
      <label class="input input-sm w-full sm:w-72"><AppIcon name="search" :size="16" /><span class="sr-only">{{ t('common.search') }}</span><input v-model="q" type="search" :placeholder="t('common.search')"></label>
      <select v-model="status" class="select select-sm w-auto" :aria-label="t('common.status')">
        <option value="pending,ready,in_progress,blocked,in_review">{{ t('tasks.open') }}</option>
        <option value="">{{ t('common.all') }}</option>
        <option v-for="s in statuses" :key="s" :value="s">{{ t(`tasks.status.${s}`) }}</option>
      </select>
      <label class="label cursor-pointer gap-2 text-sm text-base-content"><input v-model="mine" type="checkbox" class="toggle toggle-sm">{{ t('tasks.mine') }}</label>
      <span class="muted text-sm sm:ml-auto num" aria-live="polite">{{ t('tasks.count', { n: data?.length ?? 0 }, data?.length ?? 0) }}</span>
    </div>
    <div class="card bg-base-100 overflow-x-auto">
      <LoadError v-if="error" @retry="refresh()" />
      <EmptyState v-else-if="!data?.length" icon="tasks" :title="t('tasks.emptyTitle')" :text="t('tasks.emptyText')" />
      <!-- Phone: fixed layout (start · task · status) so the table can never be wider than the card. -->
      <table v-else class="table max-md:table-fixed">
        <thead><tr><th class="w-12 max-md:w-14"><span class="sr-only">{{ t('timer.start') }}</span></th><th>{{ t('common.task') }}</th><th class="max-md:w-36">{{ t('common.status') }}</th><th class="max-md:hidden">{{ t('tasks.assignee') }}</th><th class="max-md:hidden">{{ t('common.dueDate') }}</th><th class="w-24 max-md:hidden"><span class="sr-only">{{ t('common.actions') }}</span></th></tr></thead>
        <tbody>
          <tr v-for="task in data" :key="task.id">
            <td class="pr-0"><StartButton :task-id="task.id" :label="task.title" /></td>
            <td class="md:min-w-56">
              <NuxtLink :to="sheetLink(task.id)" class="font-semibold link link-hover inline-flex items-center min-h-6">{{ task.title }}</NuxtLink>
              <div class="muted text-meta flex flex-wrap gap-x-2">
                <NuxtLink :to="`/projects/${task.projectId}`" class="link link-hover inline-flex items-center min-h-6">{{ task.projectName }}</NuxtLink>
                <!-- Narrow screens: due date and assignee move under the title, the row actions under the status. -->
                <DueDate v-if="task.dueDate" class="md:hidden" :date="task.dueDate" :closed="task.status === 'done' || task.status === 'cancelled'" />
                <span v-if="task.assigneeName" class="md:hidden">{{ task.assigneeName }}</span>
              </div>
            </td>
            <td>
              <StatusSelect :status="task.status" :label="task.title" :change="status => setStatus(task, status)" />
              <div class="md:hidden flex justify-end mt-1 -mr-1.5"><PlanButton :task-id="task.id" :label="task.title" :assignee-id="task.assigneeId" /><TalkToAgent type="task" :id="task.id" :label="task.title" compact /></div>
            </td>
            <td class="whitespace-nowrap max-md:hidden">{{ task.assigneeName ?? '—' }}</td>
            <td class="max-md:hidden"><DueDate :date="task.dueDate" :closed="task.status === 'done' || task.status === 'cancelled'" /></td>
            <td class="whitespace-nowrap text-right max-md:hidden"><PlanButton :task-id="task.id" :label="task.title" :assignee-id="task.assigneeId" /><TalkToAgent type="task" :id="task.id" :label="task.title" compact /></td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

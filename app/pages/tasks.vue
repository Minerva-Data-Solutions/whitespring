<script setup lang="ts">
const { t } = useI18n()
useHead({ title: t('tasks.title') })
const me = useMe()
const toasts = useToasts()
const timer = useTimer()
const mine = usePersistedRef('tasks.mine', true)
const status = usePersistedRef('tasks.status', 'pending,ready,in_progress,blocked,in_review')
const q = usePersistedRef('tasks.q', '')
const statuses = ['pending', 'ready', 'in_progress', 'blocked', 'in_review', 'done', 'cancelled'] as const
const { data, refresh } = await useFetch('/api/v1/tasks', {
  query: computed(() => ({ assigneeId: mine.value ? me.value?.id : undefined, status: status.value || undefined, q: q.value || undefined })),
})

async function setStatus(task: { id: string, version: number }, value: string) {
  try { await $fetch(`/api/v1/tasks/${task.id}`, { method: 'PATCH', body: { version: task.version, status: value } }) }
  catch (e) { toasts.error(e) }
  await refresh()
  await timer.afterStatusChange(task.id, value)
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-center gap-2">
      <h1 class="text-2xl font-semibold mr-auto">{{ t('tasks.title') }}</h1>
      <a href="/api/v1/exports/tasks.csv" class="btn btn-ghost btn-sm">{{ t('settings.csv') }}</a>
    </div>
    <div class="flex flex-wrap gap-2 items-center">
      <label class="label cursor-pointer gap-2 text-sm"><input v-model="mine" type="checkbox" class="toggle toggle-sm">{{ t('tasks.mine') }}</label>
      <select v-model="status" class="select select-sm w-auto" :aria-label="t('common.status')">
        <option value="pending,ready,in_progress,blocked,in_review">{{ t('tasks.open') }}</option>
        <option value="">{{ t('common.all') }}</option>
        <option v-for="s in statuses" :key="s" :value="s">{{ t(`tasks.status.${s}`) }}</option>
      </select>
      <label class="input input-sm"><span class="sr-only">{{ t('common.search') }}</span><input v-model="q" type="search" :placeholder="t('common.search')"></label>
    </div>
    <div class="card bg-base-100 border border-base-300 overflow-x-auto">
      <table class="table table-sm">
        <thead><tr><th class="w-16"><span class="sr-only">{{ t('common.actions') }}</span></th><th>{{ t('common.task') }}</th><th>{{ t('common.project') }}</th><th>{{ t('common.status') }}</th><th>{{ t('tasks.assignee') }}</th><th>{{ t('common.dueDate') }}</th></tr></thead>
        <tbody>
          <tr v-if="!data?.length"><td colspan="6" class="opacity-70">{{ t('common.empty') }}</td></tr>
          <tr v-for="task in data" :key="task.id">
            <td class="whitespace-nowrap"><StartButton :task-id="task.id" :label="task.title" /><PlanButton :task-id="task.id" :label="task.title" :assignee-id="task.assigneeId" /><TalkToAgent type="task" :id="task.id" :label="task.title" /></td>
            <td>{{ task.title }}</td>
            <td><NuxtLink :to="`/projects/${task.projectId}`" class="link link-hover">{{ task.projectName }}</NuxtLink></td>
            <td>
              <select class="select select-xs w-36" :value="task.status" :aria-label="`${t('common.status')}: ${task.title}`" @change="setStatus(task, ($event.target as HTMLSelectElement).value)">
                <option v-for="s in statuses" :key="s" :value="s">{{ t(`tasks.status.${s}`) }}</option>
              </select>
            </td>
            <td>{{ task.assigneeName ?? '—' }}</td>
            <td class="font-mono text-xs">{{ task.dueDate ?? '—' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

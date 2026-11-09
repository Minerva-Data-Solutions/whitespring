<script setup lang="ts">
// Native <select> of open tasks grouped by project: keyboard and screen-reader friendly.
const model = defineModel<string>()
defineProps<{ id?: string, required?: boolean }>()
const { t } = useI18n()
const { data } = await useFetch('/api/v1/tasks', { query: { status: 'pending,ready,in_progress,blocked,in_review' }, key: 'open-tasks' })
const groups = computed(() => {
  const map = new Map<string, { name: string, tasks: { id: string, title: string }[] }>()
  for (const task of data.value ?? []) {
    const g = map.get(task.projectId) ?? { name: task.projectName, tasks: [] }
    g.tasks.push({ id: task.id, title: task.title })
    map.set(task.projectId, g)
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name))
})
</script>

<template>
  <select :id="id" v-model="model" class="select select-sm w-full" :required="required">
    <option value="" disabled>{{ t('common.task') }}…</option>
    <optgroup v-for="g in groups" :key="g.name" :label="g.name">
      <option v-for="task in g.tasks" :key="task.id" :value="task.id">{{ task.title }}</option>
    </optgroup>
  </select>
</template>

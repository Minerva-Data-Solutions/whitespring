<script setup lang="ts">
// Native <select> of open tasks grouped by project: keyboard and screen-reader friendly.
// If the tasks cannot be loaded it says so and offers a retry, instead of an empty list that looks like «no tasks».
const model = defineModel<string>()
defineProps<{ id?: string, required?: boolean }>()
const { t } = useI18n()
const { data, error, refresh } = await useFetch('/api/v1/tasks', { query: { status: 'pending,ready,in_progress,blocked,in_review' }, key: 'open-tasks' })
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
  <div class="flex flex-col gap-2 w-full">
    <select :id="id" v-model="model" class="select select-sm w-full" :required="required" :aria-invalid="!!error">
      <option value="" disabled>{{ t('common.task') }}…</option>
      <optgroup v-for="g in groups" :key="g.name" :label="g.name">
        <option v-for="task in g.tasks" :key="task.id" :value="task.id">{{ task.title }}</option>
      </optgroup>
    </select>
    <LoadError v-if="error" compact @retry="refresh()" />
  </div>
</template>

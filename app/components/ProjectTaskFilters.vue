<script setup lang="ts">
// The project's task filters, shared by «Llista» and «Tauler» (the page owns them, so switching views keeps them):
// the search always in sight; person and status behind «Filtres», with the active ones always shown as removable
// chips and counted on the button. The status filter belongs to the list: on the board the statuses are the columns.
const props = defineProps<{ view: 'tasks' | 'board', people: [string, string][], shown?: number, total?: number }>()
const filters = defineModel<{ q: string, person: string, status: string }>({ required: true })
const { t } = useI18n()
const open = ref(false)
const set = (patch: Partial<typeof filters.value>) => { filters.value = { ...filters.value, ...patch } }
const personName = computed(() => (filters.value.person === 'none' ? t('projectView.unassigned') : props.people.find(([id]) => id === filters.value.person)?.[1] ?? ''))
const statusName = computed(() => (filters.value.status === 'all' ? t('projectView.allStatuses') : t(`tasks.status.${filters.value.status}`)))
const statusActive = computed(() => props.view === 'tasks' && filters.value.status !== 'open')
const active = computed(() => (filters.value.person ? 1 : 0) + (statusActive.value ? 1 : 0))
function focusButton() { nextTick(() => document.getElementById('task-filters-toggle')?.focus()) }
</script>

<template>
  <div class="flex flex-col gap-2" role="search" :aria-label="t('projectView.searchTasks')">
    <div class="flex items-center gap-2">
      <label class="input input-sm flex-1 min-w-0"><AppIcon name="search" :size="16" /><span class="sr-only">{{ t('projectView.searchTasks') }}</span><input :value="filters.q" type="search" :placeholder="t('projectView.searchTasks')" @input="set({ q: ($event.target as HTMLInputElement).value })"></label>
      <button id="task-filters-toggle" type="button" class="btn btn-sm gap-1.5 shrink-0" :aria-expanded="open" aria-controls="task-filters" @click="open = !open">
        <AppIcon name="list" :size="16" />{{ t('projectView.filters') }}<span v-if="active" class="badge badge-sm num">{{ active }}<span class="sr-only"> {{ t('projectView.activeFilters') }}</span></span>
      </button>
    </div>
    <div v-show="open" id="task-filters" class="flex flex-wrap items-end gap-3" @keydown.esc.prevent="open = false; focusButton()">
      <label class="form-control flex-1 basis-40 sm:flex-none sm:w-56"><span class="label">{{ t('tasks.assignee') }}</span>
        <select :value="filters.person" class="select select-sm w-full" @change="set({ person: ($event.target as HTMLSelectElement).value })">
          <option value="">{{ t('projectView.anyone') }}</option>
          <option value="none">{{ t('projectView.unassigned') }}</option>
          <option v-for="[id, name] in people" :key="id" :value="id">{{ name }}</option>
        </select>
      </label>
      <label v-if="view === 'tasks'" class="form-control flex-1 basis-40 sm:flex-none sm:w-64"><span class="label">{{ t('common.status') }}</span>
        <select :value="filters.status" class="select select-sm w-full" @change="set({ status: ($event.target as HTMLSelectElement).value })">
          <option value="open">{{ t('projectView.openOnes') }}</option>
          <option value="all">{{ t('projectView.allStatuses') }}</option>
          <option v-for="s in TASK_STATUSES" :key="s" :value="s">{{ t(`tasks.status.${s}`) }}</option>
        </select>
      </label>
      <p v-else class="text-sm muted basis-full sm:basis-auto">{{ t('projectView.boardStatusNote') }}</p>
    </div>
    <!-- Active filters stay visible (and removable) with the panel closed. -->
    <div v-if="active || filters.q.trim()" class="flex flex-wrap items-center gap-2 text-sm">
      <span v-if="view === 'tasks' && total != null && shown != null" class="muted num">{{ t('projectView.shown', { n: shown, total }) }}</span>
      <span v-if="filters.person" class="badge gap-1 h-auto py-0.5">{{ t('tasks.assignee') }}: {{ personName }}<button type="button" class="btn btn-ghost btn-sm btn-circle -my-1 -mr-2" :aria-label="t('projectView.removeFilter', { name: `${t('tasks.assignee')}: ${personName}` })" @click="set({ person: '' }); focusButton()"><AppIcon name="close" :size="12" /></button></span>
      <span v-if="statusActive" class="badge gap-1 h-auto py-0.5">{{ t('common.status') }}: {{ statusName }}<button type="button" class="btn btn-ghost btn-sm btn-circle -my-1 -mr-2" :aria-label="t('projectView.removeFilter', { name: `${t('common.status')}: ${statusName}` })" @click="set({ status: 'open' }); focusButton()"><AppIcon name="close" :size="12" /></button></span>
    </div>
  </div>
</template>

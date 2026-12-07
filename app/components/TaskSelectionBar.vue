<script setup lang="ts">
// The bar of a task list's selection (keyboard-first OR-4, OR-7; `useTaskList`): how many tasks are selected (also said
// to screen readers), the changes that apply to all of them — each button with its letter — and «empty the selection»
// (Esc). Only there while something is selected. Attributes (a class) go to the bar.
import type { TaskAction } from '~/composables/useTaskKeys'

defineOptions({ inheritAttrs: false })
defineProps<{ count: number, busy?: boolean }>()
const emit = defineEmits<{ run: [action: TaskAction], clear: [] }>()
const { t } = useI18n()
const { aria, label } = useShortcutLabel()
const BULK = ['status', 'assignee', 'assignMe', 'due', 'priority'] as const
</script>

<template>
  <p class="sr-only" aria-live="polite">{{ count ? t('taskList.keys.selected', { n: count }, count) : '' }}</p>
  <div v-if="count" v-bind="$attrs" class="flex flex-wrap items-center gap-1 sm:gap-2" role="group" :aria-label="t('taskList.keys.bar')">
    <span class="font-semibold text-sm num mr-1" aria-hidden="true">{{ t('taskList.keys.selected', { n: count }, count) }}</span>
    <button
      v-for="a in BULK" :key="a" type="button" class="btn btn-sm btn-ghost gap-1.5" :aria-keyshortcuts="aria(TASK_ACTION_KEYS[a])"
      :title="`${t(`taskKeys.actions.${a}`, count)} (${label(TASK_ACTION_KEYS[a])})`" :disabled="busy" @click="emit('run', a)"
    >
      {{ t(`taskKeys.actions.${a}`, count) }}<kbd class="kbd kbd-xs max-md:hidden" aria-hidden="true">{{ label(TASK_ACTION_KEYS[a]) }}</kbd>
    </button>
    <button type="button" class="btn btn-sm btn-ghost gap-1.5 sm:ml-auto" aria-keyshortcuts="Escape" @click="emit('clear')">
      {{ t('shortcuts.selectClear') }}<kbd class="kbd kbd-xs max-md:hidden" aria-hidden="true">Esc</kbd>
    </button>
  </div>
</template>

<script setup lang="ts">
// The path of a project (client-portal B36): the shared milestones in order, across on a computer and down on a phone.
// «Ara mateix» is the step the server says is current; state is said in words, never by the dot alone.
import type { PathStep } from '~/utils/portal-home'

defineProps<{ steps: PathStep[], currentId: string | null }>()
const { t } = useI18n()
const { day } = useFormat()
</script>

<template>
  <ol class="flex flex-col sm:grid sm:grid-flow-col sm:auto-cols-fr" :aria-label="t('portal.path.label')">
    <li v-for="(m, i) in steps" :key="m.id" class="relative pl-11 pb-5 min-h-14 last:pb-0 last:min-h-0 sm:pl-0 sm:pt-10 sm:pr-3 sm:pb-0 sm:min-h-0 min-w-0" :aria-current="m.id === currentId ? 'step' : undefined">
      <span v-if="i < steps.length - 1" class="absolute left-[13px] top-0 bottom-0 w-1 sm:left-0 sm:right-0 sm:bottom-auto sm:top-[13px] sm:w-auto sm:h-1" :class="m.done ? 'bg-(--ink)' : 'bg-(--line)'" aria-hidden="true" />
      <span
        class="absolute left-0 top-0 size-7.5 grid place-items-center rounded-full border-2" aria-hidden="true"
        :class="m.done ? 'bg-(--ink) border-(--ink) text-base-100' : m.id === currentId ? 'bg-(--tone-sky) border-(--ink) ring-[5px] ring-[color-mix(in_oklab,var(--tone-sky)_45%,transparent)]' : 'bg-base-100 border-(--field-line)'"
      >
        <AppIcon v-if="m.done" name="check" :size="16" /><span v-else-if="m.id === currentId" class="size-2.5 rounded-full bg-(--ink)" />
      </span>
      <span class="block font-bold leading-snug [overflow-wrap:anywhere]">{{ m.title }}</span>
      <span class="block text-meta muted">{{ m.done ? t('portal.path.done') : m.id === currentId ? t('portal.path.now') : m.dueDate ? day(m.dueDate) : t('portal.path.later') }}</span>
    </li>
  </ol>
</template>

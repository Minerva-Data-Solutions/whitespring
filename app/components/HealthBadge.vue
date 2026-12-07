<script setup lang="ts">
// A project's health level (v0.30.0): words and an icon, never colour alone.
import type { IconName } from '~/utils/icons'
const props = defineProps<{ level: 'on_track' | 'at_risk' | 'off_track' | 'not_evaluable', label?: string }>()
const { t } = useI18n()
const ICON: Record<typeof props.level, IconName> = { on_track: 'check', at_risk: 'warn', off_track: 'warn', not_evaluable: 'help' }
</script>

<template>
  <span class="badge badge-sm status-pill whitespace-nowrap gap-1" :class="[`health-${level}`, { 'font-extrabold': level === 'off_track' }]">
    <AppIcon :name="ICON[level]" :size="12" />
    <span v-if="label" class="sr-only">{{ label }}: </span>{{ t(`health.level.${level}`) }}
  </span>
</template>

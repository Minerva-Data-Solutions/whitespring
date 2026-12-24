<script setup lang="ts">
// One ask as the client reads it: what it is, the detail and the day it is wanted by, and what to do with it. The
// team's dialog uses it as the preview of what the client will see.
import { ASK_ICONS, ASK_TONES, type AskKind } from '~/utils/portal-asks'

defineProps<{ kind: AskKind, title: string, detail: string | null, dueDate: string | null }>()
const { t } = useI18n()
const { day } = useFormat()
</script>

<template>
  <div class="flex flex-wrap items-center gap-3">
    <span class="size-12 shrink-0 grid place-items-center rounded-field border border-(--edge)" :class="ASK_TONES[kind]" aria-hidden="true"><AppIcon :name="ASK_ICONS[kind]" :size="20" /></span>
    <div class="min-w-0 flex-1 basis-40 [overflow-wrap:anywhere]">
      <p class="font-bold">{{ title }}</p>
      <p v-if="detail || dueDate" class="text-meta muted whitespace-pre-line">
        {{ detail }}<template v-if="detail && dueDate"> · </template><strong v-if="dueDate" class="font-semibold">{{ t('portalAsks.by', { date: day(dueDate) }) }}</strong>
      </p>
    </div>
    <div class="flex gap-2 ml-auto max-sm:w-full max-sm:[&>*]:flex-1"><slot /></div>
  </div>
</template>

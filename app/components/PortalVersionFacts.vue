<script setup lang="ts">
// What a version is and asks for, as the team reads it in the review and the history, with «Mira».
import type { VersionFile } from '~/utils/portal-team'

defineProps<{ title: string, url: string | null, file: VersionFile | null, approvalRequested: boolean, dueDate: string | null }>()
const { t } = useI18n()
const due = useDueWords()
const peeking = ref(false)
</script>

<template>
  <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
    <p class="muted min-w-0 [overflow-wrap:anywhere]">
      <span v-if="url" class="block break-all">{{ url }}</span>
      <span v-else-if="file" class="block">{{ file.name }} · {{ fileSize(file.size) }}</span>
      <span class="block">{{ !approvalRequested ? t('portalTeam.onlyInfo') : [t('portalTeam.needsApproval'), dueDate && due(dueDate).text].filter(Boolean).join(' · ') }}</span>
    </p>
    <button v-if="url || file" type="button" class="btn btn-xs pointer-coarse:h-11 relative z-10" @click="peeking = true">{{ t('portalTeam.peek') }}<span class="sr-only">: {{ title }}</span></button>
    <PortalPeekDialog v-if="peeking" :title="title" :url="url" :file="file" @close="peeking = false" />
  </div>
</template>

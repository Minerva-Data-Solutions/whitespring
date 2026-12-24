<script setup lang="ts">
// The entries of a thread, ours on the right and the team's on the left. Bodies arrive as server-rendered, sanitised
// HTML; a decision on a version says what was decided, and whether it still stands.
import type { PortalMessage } from '~/utils/portal-talks'

defineProps<{ items: PortalMessage[] }>()
const { t } = useI18n()
const { when } = useFormat()
</script>

<template>
  <ul class="flex flex-col gap-3">
    <li v-for="m in items" :key="m.id" class="flex items-end gap-2" :class="{ 'flex-row-reverse': !m.fromTeam }">
      <AvatarDot :name="m.authorName" />
      <div class="min-w-0 max-w-[85%] rounded-box border border-(--edge) px-3.5 py-2.5 [overflow-wrap:anywhere]" :class="m.fromTeam ? 'bg-base-100' : 'bg-(--tone-sky)'">
        <template v-if="m.decision">
          <p class="flex items-start gap-1.5 font-bold">
            <AppIcon :name="m.decision.state === 'approved' ? 'check' : 'edit'" :size="16" class="shrink-0 mt-1" />
            {{ t(`portal.review.receipt.${m.mine ? 'mine' : 'other'}.${m.decision.state}`, { n: m.versionNumber, name: m.authorName }) }}
          </p>
          <p v-if="m.decision.replaced || m.decision.withdrawn" class="flex flex-wrap gap-1 py-1">
            <span v-if="m.decision.replaced" class="badge badge-sm">{{ t('portal.thread.replaced') }}</span>
            <span v-if="m.decision.withdrawn" class="badge badge-sm">{{ t('portal.thread.withdrawn') }}</span>
          </p>
        </template>
        <!-- Rendered and sanitised on the server (services/markdown.ts). -->
        <div v-if="m.bodyHtml" class="[&_a]:link" v-html="m.bodyHtml" />
        <p class="text-meta muted">
          {{ m.mine ? when(m.createdAt) : `${m.authorName} · ${when(m.createdAt)}` }}
          <template v-if="m.versionNumber && !m.decision"> · {{ t('portal.thread.version', { n: m.versionNumber }) }}</template>
        </p>
      </div>
    </li>
  </ul>
</template>

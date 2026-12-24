<script setup lang="ts">
// What one draft would send out: the new text and what it replaces, or the file and the version it takes over (B13).
import type { PortalDraft } from '~/utils/portal-team'

defineProps<{ draft: PortalDraft }>()
const { t } = useI18n()
</script>

<template>
  <div class="flex flex-col gap-1 min-w-0 text-sm [overflow-wrap:anywhere]">
    <template v-if="draft.kind === 'info'">
      <p class="font-semibold whitespace-pre-wrap">{{ draft.text ?? t('portalTeam.noSentence') }}</p>
      <p v-if="draft.previous" class="muted">{{ t('portalTeam.nowSays') }} <del class="whitespace-pre-wrap">{{ draft.previous }}</del></p>
    </template>
    <template v-else-if="draft.kind === 'update'">
      <p class="font-semibold">{{ draft.title || t('portalTeam.kinds.update') }}</p>
      <!-- Rendered and sanitised on the server (services/markdown.ts), and drawn as the client's news draws it. -->
      <div v-if="draft.bodyHtml" class="[&_a]:link [&_a]:relative [&_a]:z-10 [&_p+p]:mt-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5" v-html="draft.bodyHtml" />
    </template>
    <template v-else-if="draft.kind === 'version'">
      <p class="font-semibold">{{ t('portalTeam.versionTitle', { title: draft.title, n: draft.number }) }}</p>
      <p v-if="draft.text" class="whitespace-pre-wrap">{{ draft.text }}</p>
      <PortalVersionFacts
        :title="t('portalTeam.versionTitle', { title: draft.title, n: draft.number })" :url="draft.url" :file="draft.file"
        :approval-requested="draft.needsReply" :due-date="draft.dueDate"
      />
      <p v-if="draft.replaces" class="muted">{{ t('portalTeam.replaces', { n: draft.replaces }) }}</p>
    </template>
    <PortalAskRow v-else-if="draft.kind === 'ask'" :kind="draft.askKind!" :title="draft.title" :detail="draft.text" :due-date="draft.dueDate" />
    <template v-else-if="draft.kind === 'milestone'">
      <p class="font-semibold">{{ draft.title }}</p>
      <p class="muted">{{ t(draft.shared ? 'portalTeam.show' : 'portalTeam.hide') }}</p>
    </template>
    <template v-else-if="draft.kind === 'link'">
      <p class="font-semibold">{{ draft.title }}</p>
      <p class="muted">{{ draft.url }}</p>
      <p v-if="draft.previous" class="muted">{{ t('portalTeam.insteadOf', { name: draft.previous }) }}</p>
    </template>
    <template v-else>
      <p class="font-semibold">{{ draft.title || t('portalTeam.noContact') }}</p>
      <p v-if="draft.previous" class="muted">{{ t('portalTeam.insteadOf', { name: draft.previous }) }}</p>
    </template>
  </div>
</template>

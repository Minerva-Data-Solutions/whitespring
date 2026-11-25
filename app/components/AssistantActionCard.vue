<script setup lang="ts">
// A card in an assistant thread (agent-chat 05, 09): what the assistant asked for and waits for me — a destructive call
// or a proposal (amounts, what the client sees). I confirm, review the proposal, or reject; afterwards it says how it ended.
import type { AssistantAction } from '~/composables/useAssistant'
const props = defineProps<{ action: AssistantAction, toolName: string, busy: boolean }>()
defineEmits<{ decide: [how: 'confirm' | 'reject'] }>()
const { t } = useI18n()
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-/i
// What the call touches, by name (the server names what I can see), and its readable values; raw ids and versions say
// nothing to a person.
const shown = computed(() => Object.entries(props.action.args).filter(([k]) => k !== 'version' && k !== 'idempotencyKey')
  .map(([k, v]) => [k, typeof v === 'string' && UUID.test(v) ? props.action.labels?.[k] ?? null : v] as const)
  .filter(([, v]) => v !== null && (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')).slice(0, 6))
</script>

<template>
  <div class="rounded-box border border-base-300 bg-base-100 p-3 flex flex-col gap-2 text-sm" role="group" :aria-labelledby="`act-${action.id}`">
    <p :id="`act-${action.id}`" class="font-semibold">{{ t(`assistant.card.${action.kind}`, { name: toolName }) }}</p>
    <dl v-if="shown.length" class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
      <template v-for="[k, v] in shown" :key="k"><dt class="muted">{{ k }}</dt><dd class="break-all">{{ v }}</dd></template>
    </dl>
    <div v-if="action.status === 'pending'" class="flex flex-wrap gap-2">
      <button type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="$emit('decide', 'confirm')">{{ t('assistant.confirm') }}</button>
      <NuxtLink v-if="action.proposalId" :to="`/proposals/${action.proposalId}`" class="btn btn-sm">{{ t('assistant.edit') }}</NuxtLink>
      <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="$emit('decide', 'reject')">{{ t('assistant.reject') }}</button>
    </div>
    <p v-else class="text-xs"><span class="badge badge-sm">{{ t(`assistant.actionStatus.${action.status}`) }}</span></p>
  </div>
</template>

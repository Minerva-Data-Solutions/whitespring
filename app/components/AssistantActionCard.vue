<script setup lang="ts">
// A card in an assistant thread (agent-chat 05, 09): what the assistant asked for and waits for me — a destructive call
// or a proposal (amounts, what the client sees). I confirm, review the proposal, or reject; afterwards it says how it ended.
import type { AssistantAction } from '~/composables/useAssistant'
const props = defineProps<{ action: AssistantAction, toolName: string, busy: boolean }>()
defineEmits<{ decide: [how: 'confirm' | 'reject'] }>()
const { t } = useI18n()
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-/i
// What the call does, all of it: values by name (the server names what I can see), structured parts (an automation's
// trigger and actions, a list of entries) in full — nothing that runs on «Confirma» is left out. Raw ids and versions
// say nothing to a person.
const shown = computed(() => Object.entries(props.action.args).filter(([k]) => k !== 'version' && k !== 'idempotencyKey')
  .map(([k, v]) => {
    if (typeof v === 'string' && UUID.test(v)) return { k, v: props.action.labels?.[k] ?? null, block: false }
    if (v !== null && typeof v === 'object') return { k, v: JSON.stringify(v, null, 2), block: true }
    return { k, v: v === null || v === undefined ? null : String(v), block: false }
  })
  .filter(x => x.v !== null))
</script>

<template>
  <div class="rounded-box border border-base-300 bg-base-100 p-3 flex flex-col gap-2 text-sm" role="group" :aria-labelledby="`act-${action.id}`">
    <p :id="`act-${action.id}`" class="font-semibold">{{ t(`assistant.card.${action.kind}`, { name: toolName }) }}</p>
    <dl v-if="shown.length" class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
      <template v-for="x in shown" :key="x.k">
        <dt class="muted">{{ x.k }}</dt>
        <dd v-if="x.block"><pre class="whitespace-pre-wrap break-all font-mono text-[0.7rem] max-h-48 overflow-auto rounded bg-base-200 p-1.5" tabindex="0" :aria-label="x.k">{{ x.v }}</pre></dd>
        <dd v-else class="break-all">{{ x.v }}</dd>
      </template>
    </dl>
    <div v-if="action.status === 'pending'" class="flex flex-wrap gap-2">
      <button type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="$emit('decide', 'confirm')">{{ t('assistant.confirm') }}</button>
      <NuxtLink v-if="action.proposalId" :to="`/proposals/${action.proposalId}`" class="btn btn-sm">{{ t('assistant.edit') }}</NuxtLink>
      <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="$emit('decide', 'reject')">{{ t('assistant.reject') }}</button>
    </div>
    <p v-else class="text-xs"><span class="badge badge-sm">{{ t(`assistant.actionStatus.${action.status}`) }}</span></p>
  </div>
</template>

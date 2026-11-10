<script setup lang="ts">
// The client's answer to a published version: approve, or request changes with a comment (portal-client 01).
// It is a registered approval (who and when), not a legal signature.
interface Decision { state: 'pending' | 'approved' | 'changes_requested', decidedAt: string | null, decidedByName: string | null }
const props = defineProps<{ versionId: string, number: number, decision: Decision, canDecide: boolean }>()
const emit = defineEmits<{ decided: [] }>()
const { t } = useI18n()
const toasts = useToasts()
const tz = useTz()
const asking = ref(false)
const comment = ref('')
const busy = ref(false)
const when = (iso: string) => toZoned(iso, tz.value).date

async function decide(decision: 'approved' | 'changes_requested') {
  busy.value = true
  try {
    await $fetch(`/api/v1/portal/deliverable-versions/${props.versionId}/decision`, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { decision, comment: decision === 'changes_requested' ? comment.value : null } })
    toasts.success(t(`decision.done.${decision}`))
    asking.value = false
    comment.value = ''
    emit('decided')
  }
  catch (e) { toasts.error(e) }
  finally { busy.value = false }
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <p class="text-sm">
      <span class="badge badge-sm" :class="{ 'badge-success': decision.state === 'approved', 'badge-warning': decision.state === 'changes_requested', 'badge-ghost': decision.state === 'pending' }">
        <span aria-hidden="true">{{ decision.state === 'approved' ? '✓' : decision.state === 'changes_requested' ? '↺' : '•' }}</span>&nbsp;{{ t(`decision.state.${decision.state}`) }}
      </span>
      <span v-if="decision.decidedAt" class="text-xs opacity-70 ml-1">{{ t('decision.by', { name: decision.decidedByName, date: when(decision.decidedAt) }) }}</span>
    </p>
    <template v-if="canDecide">
      <div v-if="!asking" class="flex flex-wrap gap-2">
        <button type="button" class="btn btn-sm btn-primary" :disabled="busy || decision.state === 'approved'" @click="decide('approved')">{{ t('decision.approve', { n: number }) }}</button>
        <button type="button" class="btn btn-sm" :disabled="busy" @click="asking = true">{{ t('decision.requestChanges') }}</button>
      </div>
      <form v-else class="flex flex-col gap-2" @submit.prevent="decide('changes_requested')">
        <label class="form-control"><span class="label text-sm">{{ t('decision.whatChanges') }}</span>
          <textarea v-model="comment" required maxlength="5000" rows="3" class="textarea textarea-sm w-full" />
        </label>
        <div class="flex gap-2">
          <button class="btn btn-sm btn-primary" :disabled="busy">{{ t('decision.send') }}</button>
          <button type="button" class="btn btn-sm btn-ghost" @click="asking = false">{{ t('common.cancel') }}</button>
        </div>
      </form>
      <p class="text-xs opacity-70">{{ t('decision.notSignature') }}</p>
    </template>
  </div>
</template>

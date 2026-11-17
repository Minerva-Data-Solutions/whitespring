<script setup lang="ts">
// A client's open next steps (clients-pipeline 04) on its record: plan one, close one, turn one into a task.
import type { StepDraft } from './NextStepFields.vue'
import type { NextStep } from './NextStepItem.vue'
const props = defineProps<{ clientId: string, projects: { id: string, name: string, status: string }[] }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const toasts = useToasts()
// Exposed before the first `await` (Vue drops what is exposed after it).
const reload = { list: async () => {} }
defineExpose({ refresh: () => reload.list() })
const { data: steps, refresh, error } = await useFetch<NextStep[]>(`/api/v1/clients/${props.clientId}/next-steps`, { default: () => [] })
const { data: people } = await useFetch<{ id: string, name: string }[]>('/api/v1/users', { default: () => [] })
reload.list = async () => { await refresh() }
const open = ref(false)
const draft = reactive<StepDraft>({ title: '', dueDate: '', dueTime: '', assigneeId: '' })
async function create() {
  try {
    await $fetch(`/api/v1/clients/${props.clientId}/next-steps` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { title: draft.title, dueDate: draft.dueDate, dueTime: draft.dueTime || null, assigneeId: draft.assigneeId || null } })
    Object.assign(draft, { title: '', dueDate: '', dueTime: '', assigneeId: '' })
    open.value = false
    await changed()
  }
  catch (e) { toasts.error(e) }
}
async function changed() { await refresh(); emit('changed') }
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="h-next-steps">
    <div class="card-body gap-3">
      <div class="flex items-center gap-3">
        <h2 id="h-next-steps" class="card-title mr-auto">{{ t('nextStep.title') }}</h2>
        <button type="button" class="btn btn-sm gap-2" :aria-expanded="open" aria-controls="new-next-step" @click="open = !open"><AppIcon name="plus" :size="16" />{{ t('nextStep.add') }}</button>
      </div>
      <form v-if="open" id="new-next-step" class="flex flex-col gap-3 border border-[var(--line)] rounded-box p-3" v-submit="create">
        <NextStepFields v-model="draft" :persons="people" required />
        <div class="flex gap-2"><button class="btn btn-primary btn-sm">{{ t('common.save') }}</button><button type="button" class="btn btn-ghost btn-sm" @click="open = false">{{ t('common.cancel') }}</button></div>
      </form>
      <LoadError v-if="error" @retry="refresh()" />
      <p v-else-if="!steps.length" class="flex items-center gap-2 text-sm muted"><NextStepBadge state="none" /></p>
      <ul v-else class="rows">
        <NextStepItem v-for="s in steps" :key="`${s.id}-${s.version}`" :step="s" :persons="people" :projects="projects" @changed="changed" />
      </ul>
    </div>
  </section>
</template>

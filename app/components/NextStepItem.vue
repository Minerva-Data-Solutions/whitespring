<script setup lang="ts">
// One open next step with what can be done to it: done (with an optional note that goes to the timeline and, if wanted,
// the following step), change it, cancel it, or turn it into a task of one of the client's projects.
import type { StepDraft } from './NextStepFields.vue'
export interface NextStep { id: string, clientId: string, clientName: string, title: string, assigneeId: string, assigneeName: string, dueDate: string, dueTime: string | null, state: 'overdue' | 'today' | 'upcoming' | null, version: number }
const props = defineProps<{ step: NextStep, persons: { id: string, name: string }[], projects?: { id: string, name: string, status: string }[], showClient?: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const toasts = useToasts()
const { ask } = useConfirm()
const mode = ref<'' | 'done' | 'edit' | 'convert'>('')
const blank = (): StepDraft => ({ title: '', dueDate: '', dueTime: '', assigneeId: '' })
const done = reactive({ note: '', next: blank() })
const edit = reactive<StepDraft>(blank())
const projectId = ref('')
const openProjects = computed(() => (props.projects ?? []).filter(p => p.status !== 'completed' && p.status !== 'archived'))
const body = (d: StepDraft) => ({ title: d.title, dueDate: d.dueDate, dueTime: d.dueTime || null, assigneeId: d.assigneeId || null })
const label = computed(() => `${props.step.title} · ${props.step.clientName}`)

function open(m: typeof mode.value) {
  mode.value = mode.value === m ? '' : m
  if (m === 'edit') Object.assign(edit, { title: props.step.title, dueDate: props.step.dueDate, dueTime: props.step.dueTime ?? '', assigneeId: props.step.assigneeId })
  if (m === 'done') Object.assign(done, { note: '', next: blank() })
  if (m === 'convert') projectId.value = openProjects.value[0]?.id ?? ''
}
async function run(fn: () => Promise<unknown>) {
  try { await fn(); mode.value = ''; toasts.success(t('common.saved')); emit('changed') }
  catch (e) { toasts.error(e) }
}
const saveDone = () => run(() => $fetch<unknown>(`/api/v1/next-steps/${props.step.id}/done` as string, { method: 'POST', body: { version: props.step.version, note: done.note || null, next: done.next.title ? body(done.next) : null } }))
const saveEdit = () => run(() => $fetch<unknown>(`/api/v1/next-steps/${props.step.id}` as string, { method: 'PATCH', body: { version: props.step.version, ...body(edit) } }))
const saveConvert = () => run(() => $fetch<unknown>(`/api/v1/next-steps/${props.step.id}/convert` as string, { method: 'POST', body: { version: props.step.version, projectId: projectId.value } }))
async function cancel() {
  const a = await ask({ title: t('nextStep.cancelTitle'), text: props.step.title, confirmLabel: t('nextStep.cancel'), reason: { label: t('nextStep.cancelReason') } })
  if (!a.ok) return
  await run(() => $fetch<unknown>(`/api/v1/next-steps/${props.step.id}/cancel` as string, { method: 'POST', body: { version: props.step.version, reason: a.reason || null } }))
}
</script>

<template>
  <li class="flex flex-col gap-2">
    <div class="min-w-0">
      <p class="font-semibold break-words">{{ step.title }}</p>
      <p class="text-meta flex flex-wrap items-center gap-x-2 gap-y-1">
        <span class="text-sm"><DueDate :date="step.dueDate" /><template v-if="step.dueTime"> · <span class="num">{{ step.dueTime }}</span></template></span>
        <NextStepBadge :state="step.state" />
        <span class="muted"><NuxtLink v-if="showClient" :to="`/clients/${step.clientId}`" class="link link-hover">{{ step.clientName }}</NuxtLink><template v-if="showClient"> · </template>{{ step.assigneeName }}</span>
      </p>
    </div>
    <div class="flex flex-wrap gap-1">
      <button type="button" class="btn btn-xs" :aria-expanded="mode === 'done'" @click="open('done')" :aria-label="`${t('nextStep.done')}: ${label}`"><AppIcon name="check" :size="14" />{{ t('nextStep.done') }}</button>
      <button type="button" class="btn btn-ghost btn-xs" :aria-expanded="mode === 'edit'" @click="open('edit')" :aria-label="`${t('common.edit')}: ${label}`">{{ t('common.edit') }}</button>
      <button v-if="projects" type="button" class="btn btn-ghost btn-xs" :aria-expanded="mode === 'convert'" @click="open('convert')" :aria-label="`${t('nextStep.convert')}: ${label}`">{{ t('nextStep.convert') }}</button>
      <button type="button" class="btn btn-ghost btn-xs" @click="cancel" :aria-label="`${t('nextStep.cancel')}: ${label}`">{{ t('nextStep.cancel') }}</button>
    </div>
    <form v-if="mode === 'done'" class="flex flex-col gap-3 border border-[var(--line)] rounded-box p-3" v-submit="saveDone">
      <label class="form-control"><span class="label">{{ t('nextStep.howWent') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><textarea v-model="done.note" rows="3" maxlength="20000" class="textarea textarea-sm w-full" /></label>
      <fieldset class="flex flex-col gap-2">
        <legend class="label">{{ t('nextStep.following') }} <span class="font-normal muted">({{ t('common.optional') }})</span></legend>
        <NextStepFields v-model="done.next" :persons="persons" />
      </fieldset>
      <div class="flex gap-2"><button class="btn btn-primary btn-sm">{{ t('nextStep.markDone') }}</button><button type="button" class="btn btn-ghost btn-sm" @click="mode = ''">{{ t('common.cancel') }}</button></div>
    </form>
    <form v-else-if="mode === 'edit'" class="flex flex-col gap-3 border border-[var(--line)] rounded-box p-3" v-submit="saveEdit">
      <NextStepFields v-model="edit" :persons="persons" required />
      <div class="flex gap-2"><button class="btn btn-primary btn-sm">{{ t('common.save') }}</button><button type="button" class="btn btn-ghost btn-sm" @click="mode = ''">{{ t('common.cancel') }}</button></div>
    </form>
    <form v-else-if="mode === 'convert'" class="flex flex-col gap-3 border border-[var(--line)] rounded-box p-3" v-submit="saveConvert">
      <p v-if="!openProjects.length" class="text-sm muted">{{ t('nextStep.noProjects') }}</p>
      <template v-else>
        <label class="form-control"><span class="label">{{ t('nextStep.inProject') }}</span>
          <select v-model="projectId" required class="select select-sm w-full"><option v-for="p in openProjects" :key="p.id" :value="p.id">{{ p.name }}</option></select>
        </label>
        <div class="flex gap-2"><button class="btn btn-primary btn-sm">{{ t('nextStep.convert') }}</button><button type="button" class="btn btn-ghost btn-sm" @click="mode = ''">{{ t('common.cancel') }}</button></div>
      </template>
    </form>
  </li>
</template>

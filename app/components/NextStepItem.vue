<script setup lang="ts">
// One open next step: title, client and when, «Complete…» first and the rest in an actions menu (ui-review v0.24.0).
// Completing takes an optional note that goes to the timeline and, if wanted, the following step; it can also be
// changed, cancelled, or turned into a task of one of the client's projects.
import type { StepDraft } from './NextStepFields.vue'
export interface NextStep { id: string, clientId: string, clientName: string, title: string, assigneeId: string, assigneeName: string, dueDate: string, dueTime: string | null, state: 'overdue' | 'today' | 'upcoming' | null, version: number }
const props = defineProps<{ step: NextStep, persons: { id: string, name: string }[], projects?: { id: string, name: string, status: string }[], showClient?: boolean, mine?: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const toasts = useToasts()
const { ask } = useConfirm()
const mode = ref<'' | 'done' | 'edit' | 'convert'>('')
const menu = ref(false)
/** Close the actions menu once focus leaves it (click elsewhere, Tab away). */
function onLeave(e: FocusEvent) { if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) menu.value = false }
const blank = (): StepDraft => ({ title: '', dueDate: '', dueTime: '', assigneeId: '' })
const done = reactive({ note: '', next: blank() })
const edit = reactive<StepDraft>(blank())
const projectId = ref('')
const openProjects = computed(() => (props.projects ?? []).filter(p => p.status !== 'completed' && p.status !== 'archived'))
const body = (d: StepDraft) => ({ title: d.title, dueDate: d.dueDate, dueTime: d.dueTime || null, assigneeId: d.assigneeId || null })
const label = computed(() => `${props.step.title} · ${props.step.clientName}`)

const root = ref<HTMLElement>()
const completeButton = ref<HTMLButtonElement>()
const menuButton = ref<HTMLButtonElement>()
/** Close the form and give the focus back to what opened it. */
function closeForm() {
  const was = mode.value
  mode.value = ''
  void nextTick(() => (was === 'done' ? completeButton.value : menuButton.value)?.focus())
}
function open(m: typeof mode.value) {
  mode.value = mode.value === m ? '' : m
  // A form that opens takes the focus on its first field.
  if (mode.value) void nextTick(() => root.value?.querySelector<HTMLElement>('form input, form textarea, form select')?.focus())
  if (m === 'edit') Object.assign(edit, { title: props.step.title, dueDate: props.step.dueDate, dueTime: props.step.dueTime ?? '', assigneeId: props.step.assigneeId })
  if (m === 'done') Object.assign(done, { note: '', next: blank() })
  if (m === 'convert') projectId.value = openProjects.value[0]?.id ?? ''
}
async function run(fn: () => Promise<unknown>) {
  try { await fn(); closeForm(); toasts.success(t('common.saved')); emit('changed') }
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
  <li ref="root" :data-step="step.id" class="flex flex-col gap-2">
    <div class="flex flex-wrap items-start gap-2">
      <div class="min-w-0 flex-1 basis-full sm:basis-0">
        <p class="font-semibold break-words">{{ step.title }}</p>
        <p class="text-meta muted flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <NuxtLink v-if="showClient" :to="`/clients/${step.clientId}`" class="link link-hover inline-flex items-center min-h-6">{{ step.clientName }}</NuxtLink>
          <span v-if="!mine">{{ step.assigneeName }}</span>
        </p>
        <p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm mt-0.5">
          <DueDate :date="step.dueDate" /><span v-if="step.dueTime" class="num">{{ step.dueTime }}</span>
          <NextStepBadge :state="step.state" />
        </p>
      </div>
      <button ref="completeButton" data-primary type="button" class="btn btn-sm gap-1.5 shrink-0 max-sm:ml-auto" :aria-expanded="mode === 'done'" :aria-label="`${t('nextStep.complete')}: ${label}`" @click="open('done')"><AppIcon name="check" :size="14" />{{ t('nextStep.complete') }}</button>
      <div class="relative shrink-0" @keydown.esc.stop="menu = false; menuButton?.focus()" @focusout="onLeave">
        <button ref="menuButton" type="button" class="btn btn-ghost btn-sm btn-square" aria-haspopup="true" :aria-expanded="menu" :aria-label="t('common.actionsFor', { name: label })" :title="t('common.actions')" @click="menu = !menu"><AppIcon name="dots" :size="18" /></button>
        <ul v-if="menu" class="absolute right-0 z-10 mt-1 w-56 menu bg-base-100 border border-base-300 rounded-box shadow p-1" :aria-label="t('common.actionsFor', { name: label })">
          <li><button type="button" @click="menu = false; open('edit')">{{ t('common.edit') }}</button></li>
          <li v-if="projects"><button type="button" @click="menu = false; open('convert')">{{ t('nextStep.convert') }}</button></li>
          <li><button type="button" @click="menu = false; cancel()">{{ t('nextStep.cancel') }}</button></li>
        </ul>
      </div>
    </div>
    <form v-if="mode === 'done'" class="flex flex-col gap-3 border border-[var(--line)] rounded-box p-3" v-submit="saveDone">
      <label class="form-control"><span class="label">{{ t('nextStep.howWent') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><textarea v-model="done.note" rows="3" maxlength="20000" class="textarea textarea-sm w-full" /></label>
      <fieldset class="flex flex-col gap-2">
        <legend class="label">{{ t('nextStep.following') }} <span class="font-normal muted">({{ t('common.optional') }})</span></legend>
        <NextStepFields v-model="done.next" :persons="persons" />
      </fieldset>
      <div class="flex gap-2"><button class="btn btn-primary btn-sm">{{ t('nextStep.markDone') }}</button><button type="button" class="btn btn-ghost btn-sm" @click="closeForm">{{ t('common.cancel') }}</button></div>
    </form>
    <form v-else-if="mode === 'edit'" class="flex flex-col gap-3 border border-[var(--line)] rounded-box p-3" v-submit="saveEdit">
      <NextStepFields v-model="edit" :persons="persons" required />
      <div class="flex gap-2"><button class="btn btn-primary btn-sm">{{ t('common.save') }}</button><button type="button" class="btn btn-ghost btn-sm" @click="closeForm">{{ t('common.cancel') }}</button></div>
    </form>
    <form v-else-if="mode === 'convert'" class="flex flex-col gap-3 border border-[var(--line)] rounded-box p-3" v-submit="saveConvert">
      <p v-if="!openProjects.length" class="text-sm muted">{{ t('nextStep.noProjects') }}</p>
      <template v-else>
        <label class="form-control"><span class="label">{{ t('nextStep.inProject') }}</span>
          <select v-model="projectId" required class="select select-sm w-full"><option v-for="p in openProjects" :key="p.id" :value="p.id">{{ p.name }}</option></select>
        </label>
        <div class="flex gap-2"><button class="btn btn-primary btn-sm">{{ t('nextStep.convert') }}</button><button type="button" class="btn btn-ghost btn-sm" @click="closeForm">{{ t('common.cancel') }}</button></div>
      </template>
    </form>
  </li>
</template>

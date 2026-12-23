<script setup lang="ts">
// The dialogs of a client's next step (visual-redesign OR-11/12), shared by the Kanban, the list, «Propers passos» and the
// record: plan one, complete it (how it went, and the following step), edit what/when/who, turn it into a task, cancel.
// The day is required to plan; the time is optional, from a 24 h list in quarters (07:00–21:45, plus the saved one if it
// does not fit). Completing, cancelling and editing have «Desfés» in their toast. Rendered once per page.
export interface StepRef { id: string, clientId: string, clientName: string, title: string, assigneeId: string, dueDate: string, dueTime: string | null, version: number }
type Mode = 'plan' | 'complete' | 'edit' | 'convert'
const props = defineProps<{ reload: () => Promise<unknown> }>()
const emit = defineEmits<{ saved: [mode: Mode | 'cancel', clientId: string] }>()
const { t, locale } = useI18n()
const toasts = useToasts()
const { ask } = useConfirm()
const pinUndo = useClientUndo()
const tz = useTz()
const dialog = ref<HTMLDialogElement>()
const mode = ref<Mode>('plan')
const client = ref<{ id: string, name: string }>({ id: '', name: '' })
const step = ref<StepRef | null>(null)
const opener = ref<HTMLElement | null>(null)
const saving = ref(false)
const { data: users } = useRead<{ id: string, name: string, kind: string }[]>('/api/v1/users', { lazy: true, default: () => [] })
const persons = computed(() => users.value.filter(u => u.kind !== 'agent'))
const projects = ref<{ id: string, name: string, status: string }[]>([])

const HOURS = Array.from({ length: (22 - 7) * 4 }, (_, i) => `${String(7 + Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`)
const hoursWith = (saved: string) => (saved && !HOURS.includes(saved) ? [...HOURS, saved].sort() : HOURS)
const blank = () => ({ title: '', dueDate: '', dueTime: '', assigneeId: '' })
const form = reactive(blank())
const next = reactive(blank())
const note = ref('')
const projectId = ref('')
const errors = reactive({ title: false, day: false, nextDay: false, nextTitle: false })
const today = computed(() => todayInTz(tz.value))
/** The next working day (Monday to Friday) after today: what «Planifica» proposes. */
function nextWorkday() {
  let d = addDays(today.value, 1)
  while ([0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay())) d = addDays(d, 1)
  return d
}
const sayDay = (d: string) => (d ? formatDay(d, locale.value, today.value) : '')
const when = (d: string, time: string) => [sayDay(d), time].filter(Boolean).join(' · ')

async function open(m: Mode, c: { id: string, name: string }, s?: StepRef | null) {
  opener.value = document.activeElement as HTMLElement | null
  mode.value = m
  client.value = c
  step.value = s ?? null
  Object.assign(errors, { title: false, day: false, nextDay: false, nextTitle: false })
  Object.assign(next, blank())
  note.value = ''
  if (m === 'plan') Object.assign(form, { ...blank(), dueDate: nextWorkday() })
  if (m === 'edit' && s) Object.assign(form, { title: s.title, dueDate: s.dueDate, dueTime: s.dueTime ?? '', assigneeId: s.assigneeId })
  if (m === 'convert') {
    const r = await $fetch<{ projects: { id: string, name: string, status: string }[] }>(`/api/v1/clients/${c.id}` as string).catch(() => ({ projects: [] }))
    projects.value = r.projects.filter(p => p.status !== 'completed' && p.status !== 'archived')
    projectId.value = projects.value[0]?.id ?? ''
  }
  await nextTick()
  dialog.value?.showModal()
}
function close() { dialog.value?.close() }
function onClose() {
  const el = opener.value
  requestAnimationFrame(() => { if (el?.isConnected) el.focus({ preventScroll: true }) })
}
const body = (d: typeof form) => ({ title: d.title.trim(), dueDate: d.dueDate, dueTime: d.dueTime || null, assigneeId: d.assigneeId || null })

function valid() {
  if (mode.value === 'plan' || mode.value === 'edit') {
    errors.title = !form.title.trim()
    errors.day = !form.dueDate
  }
  if (mode.value === 'complete') {
    errors.nextDay = !!next.title.trim() && !next.dueDate
    errors.nextTitle = !next.title.trim() && !!next.dueDate
  }
  const first = errors.title ? 'step-what' : errors.day ? 'step-day' : errors.nextTitle ? 'step-next-what' : errors.nextDay ? 'step-next-day' : null
  if (first) document.getElementById(first)?.focus()
  return !first
}

async function save() {
  if (!valid()) return
  saving.value = true
  const s = step.value
  const c = client.value
  try {
    if (mode.value === 'plan') {
      await $fetch(`/api/v1/clients/${c.id}/next-steps` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: body(form) })
      toasts.success(t('crm.planned', { when: when(form.dueDate, form.dueTime) }))
    }
    else if (mode.value === 'complete' && s) {
      const r = await $fetch<{ next: { dueDate: string, dueTime: string | null } | null }>(`/api/v1/next-steps/${s.id}/done` as string, { method: 'POST', body: { version: s.version, note: note.value.trim() || null, next: next.title.trim() ? body(next) : null } })
      const revert = await pinUndo(c.id, e => e.action === 'step_done' && e.resourceId === s.id)
      toasts.success(r.next ? t('crm.doneNext', { when: when(r.next.dueDate, r.next.dueTime ?? '') }) : t('crm.done', { title: s.title }), { action: { label: t('crm.undo'), run: () => undo(c.id, revert) } })
    }
    else if (mode.value === 'edit' && s) {
      const r = await $fetch<{ version: number }>(`/api/v1/next-steps/${s.id}` as string, { method: 'PATCH', body: { version: s.version, ...body(form) } })
      const before = { title: s.title, dueDate: s.dueDate, dueTime: s.dueTime, assigneeId: s.assigneeId }
      toasts.success(t('crm.edited', { when: when(form.dueDate, form.dueTime) }), { action: { label: t('crm.undo'), run: () => revert(s.id, r.version, before) } })
    }
    else if (mode.value === 'convert' && s) {
      await $fetch(`/api/v1/next-steps/${s.id}/convert` as string, { method: 'POST', body: { version: s.version, projectId: projectId.value } })
      toasts.success(t('crm.converted', { title: s.title }))
    }
    emit('saved', mode.value, c.id)
    close()
    await props.reload()
  }
  catch (e) { toasts.error(e) }
  finally { saving.value = false }
}
async function undo(clientId: string, revert: () => Promise<void>) {
  try { await revert(); emit('saved', 'complete', clientId); await props.reload() }
  catch (e) { toasts.error(e) }
}
async function revert(id: string, version: number, before: { title: string, dueDate: string, dueTime: string | null, assigneeId: string }) {
  try { await $fetch(`/api/v1/next-steps/${id}` as string, { method: 'PATCH', body: { version, ...before } }); await props.reload() }
  catch (e) { toasts.error(e) }
}
async function cancel(c: { id: string, name: string }, s: StepRef) {
  const a = await ask({ title: t('nextStep.cancelTitle'), text: s.title, confirmLabel: t('nextStep.cancel'), reason: { label: t('nextStep.cancelReason') } })
  if (!a.ok) return
  try {
    await $fetch(`/api/v1/next-steps/${s.id}/cancel` as string, { method: 'POST', body: { version: s.version, reason: a.reason || null } })
    const revert = await pinUndo(c.id, e => e.action === 'step_cancelled' && e.resourceId === s.id)
    toasts.success(t('crm.cancelled', { title: s.title }), { action: { label: t('crm.undo'), run: () => undo(c.id, revert) } })
    emit('saved', 'cancel', c.id)
    await props.reload()
  }
  catch (e) { toasts.error(e) }
}
defineExpose({ open, cancel })
const heading = computed(() => ({ plan: t('crm.planTitle', { name: client.value.name }), complete: t('crm.completeTitle'), edit: t('crm.editTitle'), convert: t('nextStep.convert') })[mode.value])
</script>

<template>
  <dialog ref="dialog" class="modal" aria-labelledby="step-dialog-title" @close="onClose">
    <form class="modal-box max-w-lg flex flex-col gap-4" novalidate @submit.prevent="save">
      <div class="flex flex-col gap-1">
        <h2 id="step-dialog-title" class="text-lg font-semibold">{{ heading }}</h2>
        <p v-if="step && mode !== 'plan'" class="text-sm muted">{{ step.title }} · {{ client.name }} · {{ when(step.dueDate, step.dueTime ?? '') }}</p>
      </div>

      <template v-if="mode === 'plan' || mode === 'edit'">
        <label class="form-control"><span class="label">{{ t('nextStep.what') }}</span>
          <textarea id="step-what" v-model="form.title" rows="2" maxlength="300" class="textarea textarea-sm w-full resize-none" :aria-invalid="errors.title" :aria-describedby="errors.title ? 'step-what-error' : undefined" @keydown.enter.exact.prevent="save" />
          <span v-if="errors.title" id="step-what-error" class="text-sm text-error">{{ t('crm.needWhat') }}</span>
        </label>
        <div class="grid grid-cols-2 gap-3">
          <label class="form-control"><span class="label">{{ t('nextStep.date') }}</span>
            <input id="step-day" v-model="form.dueDate" type="date" class="input input-sm w-full" :aria-invalid="errors.day" :aria-describedby="errors.day ? 'step-day-error' : 'step-day-said'">
            <span v-if="errors.day" id="step-day-error" class="text-sm text-error">{{ t('crm.needDay') }}</span>
            <span v-else id="step-day-said" class="text-meta muted">{{ sayDay(form.dueDate) }}</span>
          </label>
          <label class="form-control"><span class="label">{{ t('nextStep.time') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
            <select v-model="form.dueTime" class="select select-sm w-full"><option value="">{{ t('crm.noTime') }}</option><option v-for="h in hoursWith(form.dueTime)" :key="h" :value="h">{{ h }}</option></select>
          </label>
        </div>
        <label class="form-control"><span class="label">{{ t('nextStep.who') }}</span>
          <select v-model="form.assigneeId" class="select select-sm w-full"><option v-if="mode === 'plan'" value="">{{ t('nextStep.defaultWho') }}</option><option v-for="p in persons" :key="p.id" :value="p.id">{{ p.name }}</option></select>
        </label>
      </template>

      <template v-else-if="mode === 'complete'">
        <label class="form-control"><span class="label">{{ t('nextStep.howWent') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
          <textarea v-model="note" rows="3" maxlength="20000" class="textarea textarea-sm w-full" />
        </label>
        <fieldset class="flex flex-col gap-3 border-t border-(--line) pt-3">
          <legend class="label">{{ t('nextStep.following') }} <span class="font-normal muted">({{ t('common.optional') }})</span></legend>
          <label class="form-control"><span class="label">{{ t('nextStep.what') }}</span>
            <textarea id="step-next-what" v-model="next.title" rows="2" maxlength="300" class="textarea textarea-sm w-full resize-none" :aria-invalid="errors.nextTitle" :aria-describedby="errors.nextTitle ? 'step-next-what-error' : undefined" />
            <span v-if="errors.nextTitle" id="step-next-what-error" class="text-sm text-error">{{ t('crm.needWhat') }}</span>
          </label>
          <div class="grid grid-cols-2 gap-3">
            <label class="form-control"><span class="label">{{ t('nextStep.date') }}</span>
              <input id="step-next-day" v-model="next.dueDate" type="date" class="input input-sm w-full" :aria-invalid="errors.nextDay" :aria-describedby="errors.nextDay ? 'step-next-day-error' : 'step-next-day-said'">
              <span v-if="errors.nextDay" id="step-next-day-error" class="text-sm text-error">{{ t('crm.needDay') }}</span>
              <span v-else id="step-next-day-said" class="text-meta muted">{{ sayDay(next.dueDate) }}</span>
            </label>
            <label class="form-control"><span class="label">{{ t('nextStep.time') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
              <select v-model="next.dueTime" class="select select-sm w-full"><option value="">{{ t('crm.noTime') }}</option><option v-for="h in HOURS" :key="h" :value="h">{{ h }}</option></select>
            </label>
          </div>
          <label class="form-control"><span class="label">{{ t('nextStep.who') }}</span>
            <select v-model="next.assigneeId" class="select select-sm w-full"><option value="">{{ t('nextStep.defaultWho') }}</option><option v-for="p in persons" :key="p.id" :value="p.id">{{ p.name }}</option></select>
          </label>
        </fieldset>
      </template>

      <template v-else-if="mode === 'convert'">
        <p v-if="!projects.length" class="text-sm muted">{{ t('nextStep.noProjects') }}</p>
        <label v-else class="form-control"><span class="label">{{ t('nextStep.inProject') }}</span>
          <select v-model="projectId" required class="select select-sm w-full"><option v-for="p in projects" :key="p.id" :value="p.id">{{ p.name }}</option></select>
        </label>
      </template>

      <div class="modal-action mt-1">
        <button type="button" class="btn btn-sm" @click="close">{{ t('common.cancel') }}</button>
        <button class="btn btn-sm btn-primary" :disabled="saving || (mode === 'convert' && !projects.length)">{{ mode === 'complete' ? t('nextStep.markDone') : mode === 'convert' ? t('nextStep.convert') : mode === 'plan' ? t('nextStep.add') : t('common.save') }}</button>
      </div>
    </form>
    <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
  </dialog>
</template>

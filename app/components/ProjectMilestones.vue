<script setup lang="ts">
// A project's milestones: tick done, rename or change the date, share with the client's portal, delete. «Visible al
// portal» is a state (badge); sharing and withdrawing are actions with their own words. Deleting lives inside the edit
// form, away from the everyday actions. Every change goes through /api/v1 and reloads the project.
interface Milestone { id: string, title: string, dueDate: string | null, status: string, sharedWithClient: boolean }
const props = defineProps<{ projectId: string, milestones: Milestone[], canPublish: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const toasts = useToasts()
const { confirm } = useConfirm()
const base = computed(() => `/api/v1/projects/${props.projectId}/milestones`)

async function run(fn: () => Promise<unknown>) {
  try { await fn(); return true }
  catch (e) { toasts.error(e); return false }
  finally { emit('changed') }
}

const fresh = reactive({ title: '', dueDate: '' })
const add = () => run(async () => {
  await $fetch<unknown>(base.value as string, { method: 'POST', body: { title: fresh.title, dueDate: fresh.dueDate || null } })
  Object.assign(fresh, { title: '', dueDate: '' })
})
const toggle = (m: Milestone) => run(() => $fetch<unknown>(`${base.value}/${m.id}` as string, { method: 'PUT', body: { title: m.title, dueDate: m.dueDate, status: m.status === 'done' ? 'open' : 'done' } }))
const share = (m: Milestone, shared: boolean) => run(() => $fetch<unknown>(`${base.value}/${m.id}/sharing` as string, { method: 'PUT', body: { shared } }))

const editing = ref<string | null>(null)
const form = reactive({ title: '', dueDate: '' })
const editDirty = computed(() => { const m = props.milestones.find(x => x.id === editing.value); return !!m && (form.title !== m.title || form.dueDate !== (m.dueDate ?? '')) })
useUnsavedForm(() => !!fresh.title || !!fresh.dueDate || editDirty.value)
// Another milestone's edit over unsaved changes, or Esc: ask before discarding.
const discard = useDiscard()
async function escEditing(id: string) { if (await discard(editDirty.value)) stopEditing(id) }
async function edit(m: Milestone) {
  if (editing.value && editing.value !== m.id && !await discard(editDirty.value)) return
  editing.value = m.id
  Object.assign(form, { title: m.title, dueDate: m.dueDate ?? '' })
  nextTick(() => document.getElementById(`ms-title-${m.id}`)?.focus())
}
function stopEditing(id: string) {
  editing.value = null
  nextTick(() => document.getElementById(`ms-edit-${id}`)?.focus())
}
async function save(m: Milestone) {
  if (await run(() => $fetch<unknown>(`${base.value}/${m.id}` as string, { method: 'PUT', body: { title: form.title, dueDate: form.dueDate || null, status: m.status } }))) stopEditing(m.id)
}
async function remove(m: Milestone) {
  if (!await confirm({ title: t('projects.deleteMilestoneTitle'), text: m.title, confirmLabel: t('common.delete'), danger: true })) return
  if (await run(() => $fetch<unknown>(`${base.value}/${m.id}` as string, { method: 'DELETE' }))) editing.value = null
}
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="ms-heading">
    <div class="card-body gap-4">
      <h2 id="ms-heading" class="sr-only">{{ t('projects.milestones') }}</h2>
      <p v-if="!milestones.length" class="muted text-sm">{{ t('projects.noMilestones') }}</p>
      <ul v-else class="rows">
        <li v-for="m in milestones" :key="m.id">
          <form v-if="editing === m.id" class="flex flex-col gap-3" v-submit="() => save(m)" @keydown.esc.prevent="escEditing(m.id)">
            <div class="grid gap-3 sm:grid-cols-[minmax(0,1fr)_11rem]">
              <label class="form-control"><span class="label">{{ t('common.name') }}</span><input :id="`ms-title-${m.id}`" v-model="form.title" required maxlength="200" class="input input-sm w-full"></label>
              <label class="form-control"><span class="label">{{ t('common.dueDate') }}</span><input v-model="form.dueDate" type="date" class="input input-sm w-full"></label>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <button class="btn btn-primary btn-sm">{{ t('projectView.saveMilestone') }}</button>
              <button type="button" class="btn btn-ghost btn-sm" @click="stopEditing(m.id)">{{ t('common.cancel') }}</button>
              <button type="button" class="btn btn-ghost btn-sm gap-2 ml-auto text-[var(--late)]" @click="remove(m)"><AppIcon name="trash" :size="16" />{{ t('projectView.deleteMilestone') }}</button>
            </div>
          </form>
          <div v-else class="flex flex-wrap items-center gap-x-3 gap-y-2">
            <input type="checkbox" class="checkbox checkbox-sm" :checked="m.status === 'done'" :aria-label="m.title" @change="askedChecked($event, m.status === 'done'); toggle(m)">
            <span class="flex-1 basis-40 min-w-0 font-semibold break-words" :class="{ 'line-through muted font-normal': m.status === 'done' }">{{ m.title }}</span>
            <DueDate :date="m.dueDate" :closed="m.status === 'done'" class="text-sm" />
            <span v-if="m.sharedWithClient" class="badge badge-sm badge-info gap-1"><AppIcon name="check" :size="12" />{{ t('projectView.visibleOnPortal') }}</span>
            <span class="flex items-center gap-1 max-sm:w-full max-sm:pl-7">
              <button :id="`ms-edit-${m.id}`" type="button" class="btn btn-ghost btn-sm gap-1.5" :aria-label="t('projectView.editMilestone', { title: m.title })" @click="edit(m)"><AppIcon name="edit" :size="16" />{{ t('common.edit') }}</button>
              <button v-if="canPublish" type="button" class="btn btn-ghost btn-sm" :aria-label="t(m.sharedWithClient ? 'projectView.unshareOf' : 'projectView.shareOf', { title: m.title })" @click="share(m, !m.sharedWithClient)">{{ m.sharedWithClient ? t('projectView.unshare') : t('projectView.share') }}</button>
            </span>
          </div>
        </li>
      </ul>
      <form class="flex flex-wrap items-end gap-2 pt-4 border-t border-[var(--line)]" :aria-label="t('projects.newMilestone')" v-submit="add">
        <label class="form-control flex-1 basis-48"><span class="label">{{ t('projectView.milestoneName') }}</span><input v-model="fresh.title" required maxlength="200" class="input input-sm w-full"></label>
        <label class="form-control max-sm:flex-1"><span class="label">{{ t('common.dueDate') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="fresh.dueDate" type="date" class="input input-sm w-full"></label>
        <button class="btn btn-sm">{{ t('common.add') }}</button>
      </form>
    </div>
  </section>
</template>

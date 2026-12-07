<script setup lang="ts">
// «Nova tasca» on Tasks (ui-review B): a small dialog — title and project (required), a person (optional; the page's
// default: me with «Assignades a mi», or the person filtered). The same POST /projects/{id}/tasks as a project's quick
// entry: the server checks the project and the person. `created` lets the page reload what it shows.
const props = defineProps<{
  projects: { id: string, name: string, status?: string }[]
  people: { id: string, name: string }[]
  projectId?: string
  assigneeId?: string
}>()
const emit = defineEmits<{ created: [task: { id: string, title: string }] }>()
const { t } = useI18n()
const toasts = useToasts()
const dialog = ref<HTMLDialogElement>()
const opener = ref<HTMLButtonElement>()
const isOpen = ref(false)
const busy = ref(false)
const form = reactive({ title: '', projectId: '', assigneeId: '' })
// Work can be added to a project that is still open (not completed, not archived).
const open = computed(() => props.projects.filter(p => p.status !== 'archived' && p.status !== 'completed'))

async function show() {
  Object.assign(form, {
    title: '',
    projectId: open.value.some(p => p.id === props.projectId) ? props.projectId : open.value.length === 1 ? open.value[0]!.id : '',
    assigneeId: props.people.some(p => p.id === props.assigneeId) ? props.assigneeId : '',
  })
  isOpen.value = true
  await nextTick()
  dialog.value?.showModal()
}

async function save() {
  if (busy.value) return // a second Enter while the first is on its way would create the task twice
  busy.value = true
  try {
    const task = await $fetch<{ id: string, title: string }>(`/api/v1/projects/${form.projectId}/tasks` as string, {
      method: 'POST', body: { title: form.title.trim(), assigneeId: form.assigneeId || null },
    })
    dialog.value?.close()
    emit('created', task)
  }
  catch (e) { toasts.error(e) }
  finally { busy.value = false }
}
</script>

<template>
  <button ref="opener" type="button" class="btn btn-sm btn-primary gap-2" @click="show"><AppIcon name="plus" :size="16" />{{ t('tasks.new') }}</button>
  <Teleport to="body">
    <dialog ref="dialog" class="modal" aria-labelledby="new-task-title" @close="isOpen = false; opener?.focus()">
      <form v-if="isOpen" class="modal-box flex flex-col gap-4 max-w-md" @submit.prevent="save">
        <h2 id="new-task-title" class="section-title">{{ t('tasks.new') }}</h2>
        <label class="form-control"><span class="label">{{ t('tasks.titleField') }}</span><input v-model="form.title" required maxlength="300" class="input input-sm w-full" :placeholder="t('tasks.newPlaceholder')" autofocus></label>
        <label class="form-control">
          <span class="label">{{ t('board.project') }}</span>
          <select v-model="form.projectId" required class="select select-sm w-full">
            <option value="" disabled>{{ t('tasks.pickProject') }}</option>
            <option v-for="p in open" :key="p.id" :value="p.id">{{ p.name }}</option>
          </select>
        </label>
        <label class="form-control">
          <span class="label">{{ t('tasks.assignee') }} <span class="muted font-normal">({{ t('common.optional') }})</span></span>
          <select v-model="form.assigneeId" class="select select-sm w-full">
            <option value="">{{ t('tasks.unassigned') }}</option>
            <option v-for="u in people" :key="u.id" :value="u.id">{{ u.name }}</option>
          </select>
        </label>
        <div class="modal-action">
          <button type="button" class="btn btn-sm" @click="dialog?.close()">{{ t('common.cancel') }}</button>
          <button class="btn btn-primary btn-sm" :disabled="busy">{{ t('tasks.create') }}</button>
        </div>
      </form>
      <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
    </dialog>
  </Teleport>
</template>

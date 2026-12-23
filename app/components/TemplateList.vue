<script setup lang="ts">
// Projects → «Plantilles» (project-templates OR-5): mine and the team's shared ones, a search and the archived ones on
// request. Each one offers «Crea un projecte» (the new-project form with it chosen, `?template=<id>`) and «Edita» (its
// page). A new template starts blank and opens its page; the page header's «Nova plantilla» opens the form
// (`v-model:show-new`). Saving a project as a template is on the project's «Configuració».
interface Item { id: string, name: string, description: string | null, createdByName: string, mine: boolean, shared: boolean, archived: boolean, roles: string[], tasks: number, milestones: number }
const { t } = useI18n()
const toasts = useToasts()
const q = usePersistedRef('templates.q', '')
const archived = usePersistedRef('templates.archived', false)
const { data, refresh, error } = await useRead<Item[]>('/api/v1/project-templates', { query: computed(() => ({ q: q.value || undefined, archived: archived.value ? 'true' : undefined })), default: () => [] })

const showNew = defineModel<boolean>('showNew', { default: false })
// Opening focuses the name; closing gives the focus back to «Nova plantilla» (the name is kept for next time).
watch(showNew, (v) => { nextTick(() => document.getElementById(v ? 'new-template-name' : 'new-template-open')?.focus()) })
// Kept above the component: switching to «Projectes» and back never loses a name being typed.
const name = useState('templates.newName', () => '')
let key = newKey()
async function create() {
  try {
    const r = await $fetch<{ id: string }>('/api/v1/project-templates' as string, { method: 'POST', headers: { 'Idempotency-Key': key }, body: { name: name.value } })
    key = newKey()
    name.value = ''
    await navigateTo(`/projects/templates/${r.id}`)
  }
  catch (e) { toasts.error(e); key = newKey() }
}
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <form v-if="showNew" id="new-template" class="unfold card raised bg-base-100" v-submit="create">
      <div class="card-body gap-4">
        <h2 class="card-title">{{ t('projectTemplates.new') }}</h2>
        <p class="text-sm muted">{{ t('projectTemplates.newHelp') }}</p>
        <label class="form-control max-w-md"><span class="label">{{ t('common.name') }}</span><input id="new-template-name" v-model="name" required maxlength="200" class="input input-sm w-full"></label>
        <div class="flex gap-2">
          <button class="btn btn-primary btn-sm">{{ t('common.create') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" @click="showNew = false">{{ t('common.cancel') }}</button>
        </div>
      </div>
    </form>
    <div class="flex flex-wrap gap-3 items-center" role="search" :aria-label="t('projectTemplates.tab')">
      <label class="input input-sm w-full sm:w-72"><AppIcon name="search" :size="16" /><span class="sr-only">{{ t('common.search') }}</span><input v-model="q" type="search" :placeholder="t('common.search')"></label>
      <label class="label cursor-pointer gap-2 text-sm"><input v-model="archived" type="checkbox" class="checkbox checkbox-sm">{{ t('projectTemplates.showArchived') }}</label>
    </div>
    <div class="card bg-base-100">
      <h2 class="sr-only">{{ t('projectTemplates.tab') }}</h2>
      <LoadError v-if="error" @retry="refresh()" />
      <EmptyState v-else-if="!data.length" icon="projects" :title="t('projectTemplates.empty')" :text="t('projectTemplates.emptyText')" />
      <ul v-else class="rows px-[1.125rem] sm:px-6 py-2">
        <li v-for="x in data" :key="x.id" class="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-4">
          <div class="flex flex-col gap-1 flex-1 min-w-0">
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h3 class="font-semibold mr-auto break-words">{{ x.name }}</h3>
              <span v-if="x.archived" class="badge badge-sm badge-ghost">{{ t('projectTemplates.archived') }}</span>
              <span class="badge badge-sm" :class="x.shared ? 'badge-outline' : 'badge-ghost'"><AppIcon v-if="!x.shared" name="lock" :size="12" />{{ x.shared ? t('projectTemplates.shared') : t('projectTemplates.private') }}</span>
            </div>
            <p v-if="x.description" class="text-sm line-clamp-2">{{ x.description }}</p>
            <p class="text-meta muted flex flex-wrap gap-x-3">
              <span>{{ t('projectTemplates.tasksN', { n: x.tasks }, x.tasks) }} · {{ t('projectTemplates.milestonesN', { n: x.milestones }, x.milestones) }}</span>
              <span v-if="x.roles.length">{{ t('projectTemplates.roles') }}: {{ x.roles.join(', ') }}</span>
              <span v-if="!x.mine">{{ t('projectTemplates.by', { name: x.createdByName }) }}</span>
            </p>
          </div>
          <div class="flex gap-2 shrink-0">
            <NuxtLink v-if="!x.archived" :to="`/projects?template=${x.id}`" class="btn btn-sm gap-1.5" :aria-label="t('projectView.useTemplateOf', { name: x.name })"><AppIcon name="plus" :size="16" />{{ t('projectView.useTemplate') }}</NuxtLink>
            <NuxtLink :to="`/projects/templates/${x.id}`" class="btn btn-ghost btn-sm gap-1.5" :aria-label="t('projectView.editTemplateOf', { name: x.name })"><AppIcon name="edit" :size="16" />{{ t('projectView.editTemplate') }}</NuxtLink>
          </div>
        </li>
      </ul>
    </div>
  </div>
</template>

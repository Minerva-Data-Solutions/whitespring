<script setup lang="ts">
// Client requests (portal-client 02), internal side: the inbox (all visible projects) or one project's list.
interface Row { id: string, projectId: string, projectName: string, kind: 'question' | 'change' | 'issue', title: string, status: 'new' | 'in_progress' | 'resolved' | 'discarded', createdByName: string, createdByTeam: boolean, updatedAt: string }
const props = defineProps<{ projectId?: string, canPublish?: boolean }>()
const { t } = useI18n()
const toasts = useToasts()
const persisted = usePersistedRef(`requests.status${props.projectId ? '.project' : ''}`, 'new,in_progress')
// On /requests, `?status=` (links from Today) wins over the remembered filter; choosing another one drops it from the
// address and is remembered as usual. Inside a project the address belongs to the project page.
const route = useRoute()
const router = useRouter()
const STATUS_VALUES = ['', 'new,in_progress', 'new', 'in_progress', 'resolved', 'discarded']
const named = computed(() => (!props.projectId && typeof route.query.status === 'string' && STATUS_VALUES.includes(route.query.status) ? route.query.status : null))
const status = computed({
  get: () => named.value ?? persisted.value,
  set: (v: string) => {
    persisted.value = v
    if (named.value !== null) void router.replace({ query: { ...route.query, status: undefined } })
  },
})
const kind = ref('')
const { data: rows, refresh, error } = await useFetch<Row[]>('/api/v1/requests', { query: computed(() => ({ status: status.value || undefined, kind: kind.value || undefined, projectId: props.projectId })), default: () => [] })
const { day } = useFormat()
const badge = { new: 'badge-info', in_progress: 'badge-warning', resolved: 'badge-success', discarded: 'badge-ghost' } as const

const fresh = reactive({ open: false, kind: 'question' as Row['kind'], title: '', body: '' })
// The form opens on demand with the focus in it; closing it (Cancel·la, Esc, created) returns the focus to its button.
function openForm() { fresh.open = true; nextTick(() => document.getElementById('request-kind')?.focus()) }
function closeForm() { fresh.open = false; nextTick(() => document.getElementById('request-new')?.focus()) }
const freshDirty = () => fresh.title !== '' || fresh.body !== '' || fresh.kind !== 'question'
useUnsavedForm(() => fresh.open && freshDirty())
const discard = useDiscard()
async function escForm() { if (await discard(freshDirty())) closeForm() }
async function create() {
  try {
    await $fetch(`/api/v1/projects/${props.projectId}/requests` as string, { method: 'POST', body: { kind: fresh.kind, title: fresh.title, body: fresh.body } })
    Object.assign(fresh, { kind: 'question', title: '', body: '' })
    closeForm()
    toasts.success(t('common.saved'))
    await refresh()
  }
  catch (e) { toasts.error(e) }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap gap-3 items-center">
      <select v-model="status" class="select select-sm w-auto" :aria-label="t('common.status')">
        <option value="new,in_progress">{{ t('requests.openOnes') }}</option>
        <option value="">{{ t('common.all') }}</option>
        <option v-for="s in ['new', 'in_progress', 'resolved', 'discarded']" :key="s" :value="s">{{ t(`requests.status.${s}`) }}</option>
      </select>
      <select v-model="kind" class="select select-sm w-auto" :aria-label="t('requests.kindLabel')">
        <option value="">{{ t('requests.kindLabel') }}: {{ t('common.all') }}</option>
        <option v-for="k in ['question', 'change', 'issue']" :key="k" :value="k">{{ t(`requests.kind.${k}`) }}</option>
      </select>
      <button v-if="projectId && canPublish && !fresh.open" id="request-new" type="button" class="btn btn-sm gap-2 ml-auto" :aria-expanded="false" aria-controls="request-form" @click="openForm"><AppIcon name="plus" :size="16" />{{ t('requests.registerForClient') }}</button>
    </div>
    <form v-if="fresh.open" id="request-form" class="card raised bg-base-100" v-submit="create" @keydown.esc.prevent="escForm">
      <div class="card-body gap-4">
        <div><h2 class="card-title">{{ t('requests.registerForClient') }}</h2><p class="text-sm muted mt-1">{{ t('requests.registerHelp') }}</p></div>
        <div class="grid sm:grid-cols-[10rem_1fr] gap-4">
          <label class="form-control"><span class="label">{{ t('requests.kindLabel') }}</span>
            <select id="request-kind" v-model="fresh.kind" class="select select-sm w-full"><option v-for="k in ['question', 'change', 'issue']" :key="k" :value="k">{{ t(`requests.kind.${k}`) }}</option></select>
          </label>
          <label class="form-control"><span class="label">{{ t('requests.titleLabel') }}</span><input v-model="fresh.title" required maxlength="200" class="input input-sm w-full"></label>
        </div>
        <label class="form-control"><span class="label">{{ t('requests.bodyLabel') }}</span><textarea v-model="fresh.body" required maxlength="5000" rows="3" class="textarea textarea-sm w-full" /></label>
        <div class="flex gap-2"><button class="btn btn-primary btn-sm">{{ t('common.create') }}</button><button type="button" class="btn btn-ghost btn-sm" @click="closeForm">{{ t('common.cancel') }}</button></div>
      </div>
    </form>
    <div class="card bg-base-100">
      <LoadError v-if="error" @retry="refresh()" />
      <EmptyState v-else-if="!rows.length" icon="inbox" :title="t('requests.empty')" :text="t('requests.emptyText')" />
      <template v-else>
        <!-- Wide screens: a table. Phones: the same facts stacked in each item, so nothing needs a sideways scroll. -->
        <div class="max-md:hidden overflow-x-auto">
          <table class="table">
            <thead><tr><th>{{ t('requests.titleLabel') }}</th><th v-if="!projectId">{{ t('common.project') }}</th><th>{{ t('requests.kindLabel') }}</th><th>{{ t('common.status') }}</th><th>{{ t('requests.from') }}</th><th>{{ t('requests.updated') }}</th></tr></thead>
            <tbody>
              <tr v-for="r in rows" :key="r.id">
                <td class="min-w-48"><NuxtLink :to="`/requests/${r.id}`" class="link link-hover font-semibold">{{ r.title }}</NuxtLink></td>
                <td v-if="!projectId"><NuxtLink :to="`/projects/${r.projectId}`" class="link link-hover">{{ r.projectName }}</NuxtLink></td>
                <td>{{ t(`requests.kind.${r.kind}`) }}</td>
                <td><span class="badge badge-sm" :class="badge[r.status]">{{ t(`requests.status.${r.status}`) }}</span></td>
                <td>{{ r.createdByName }}<span v-if="r.createdByTeam" class="text-meta muted"> · {{ t('requests.byTeam') }}</span></td>
                <td class="whitespace-nowrap">{{ day(r.updatedAt) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <ul class="md:hidden rows px-[1.125rem] py-3" :aria-label="t('requests.tab')">
          <li v-for="r in rows" :key="r.id" class="flex flex-col gap-1 text-sm">
            <div class="flex items-start gap-2">
              <NuxtLink :to="`/requests/${r.id}`" class="link link-hover font-semibold flex-1 min-w-0 break-words inline-flex min-h-6">{{ r.title }}</NuxtLink>
              <span class="badge badge-sm shrink-0" :class="badge[r.status]">{{ t(`requests.status.${r.status}`) }}</span>
            </div>
            <p v-if="!projectId"><NuxtLink :to="`/projects/${r.projectId}`" class="link link-hover">{{ r.projectName }}</NuxtLink></p>
            <p class="muted flex flex-wrap gap-x-2">
              <span>{{ t(`requests.kind.${r.kind}`) }}</span><span aria-hidden="true">·</span>
              <span>{{ r.createdByName }}<template v-if="r.createdByTeam"> ({{ t('requests.byTeam') }})</template></span><span aria-hidden="true">·</span>
              <span class="whitespace-nowrap">{{ t('requests.updated') }}: {{ day(r.updatedAt) }}</span>
            </p>
          </li>
        </ul>
      </template>
    </div>
  </div>
</template>

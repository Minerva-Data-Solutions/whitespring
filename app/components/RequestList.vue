<script setup lang="ts">
// Client requests (portal-client 02), internal side: the inbox (all visible projects) or one project's list.
interface Row { id: string, projectId: string, projectName: string, kind: 'question' | 'change' | 'issue', title: string, status: 'new' | 'in_progress' | 'resolved' | 'discarded', createdByName: string, createdByTeam: boolean, updatedAt: string }
const props = defineProps<{ projectId?: string, canPublish?: boolean }>()
const { t } = useI18n()
const toasts = useToasts()
const tz = useTz()
const status = usePersistedRef(`requests.status${props.projectId ? '.project' : ''}`, 'new,in_progress')
const kind = ref('')
const { data: rows, refresh } = await useFetch<Row[]>('/api/v1/requests', { query: computed(() => ({ status: status.value || undefined, kind: kind.value || undefined, projectId: props.projectId })), default: () => [] })
const day = (iso: string) => toZoned(iso, tz.value).date
const badge = { new: 'badge-info', in_progress: 'badge-warning', resolved: 'badge-success', discarded: 'badge-ghost' } as const

const fresh = reactive({ open: false, kind: 'question' as Row['kind'], title: '', body: '' })
async function create() {
  try {
    await $fetch(`/api/v1/projects/${props.projectId}/requests` as string, { method: 'POST', body: { kind: fresh.kind, title: fresh.title, body: fresh.body } })
    Object.assign(fresh, { open: false, title: '', body: '' })
    toasts.success(t('common.saved'))
    await refresh()
  }
  catch (e) { toasts.error(e) }
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap gap-2 items-center">
      <select v-model="status" class="select select-sm w-auto" :aria-label="t('common.status')">
        <option value="new,in_progress">{{ t('requests.openOnes') }}</option>
        <option value="">{{ t('common.all') }}</option>
        <option v-for="s in ['new', 'in_progress', 'resolved', 'discarded']" :key="s" :value="s">{{ t(`requests.status.${s}`) }}</option>
      </select>
      <select v-model="kind" class="select select-sm w-auto" :aria-label="t('requests.kindLabel')">
        <option value="">{{ t('requests.kindLabel') }}: {{ t('common.all') }}</option>
        <option v-for="k in ['question', 'change', 'issue']" :key="k" :value="k">{{ t(`requests.kind.${k}`) }}</option>
      </select>
      <button v-if="projectId && canPublish" type="button" class="btn btn-sm ml-auto" :aria-expanded="fresh.open" @click="fresh.open = !fresh.open">{{ t('requests.registerForClient') }}</button>
    </div>
    <form v-if="fresh.open" class="card bg-base-100 border border-base-300" @submit.prevent="create">
      <div class="card-body p-4 gap-2">
        <p class="text-xs opacity-70">{{ t('requests.registerHelp') }}</p>
        <div class="grid sm:grid-cols-[10rem_1fr] gap-2">
          <label class="form-control"><span class="label text-sm">{{ t('requests.kindLabel') }}</span>
            <select v-model="fresh.kind" class="select select-sm w-full"><option v-for="k in ['question', 'change', 'issue']" :key="k" :value="k">{{ t(`requests.kind.${k}`) }}</option></select>
          </label>
          <label class="form-control"><span class="label text-sm">{{ t('requests.titleLabel') }}</span><input v-model="fresh.title" required maxlength="200" class="input input-sm w-full"></label>
        </div>
        <label class="form-control"><span class="label text-sm">{{ t('requests.bodyLabel') }}</span><textarea v-model="fresh.body" required maxlength="5000" rows="3" class="textarea textarea-sm w-full" /></label>
        <div><button class="btn btn-primary btn-sm">{{ t('common.create') }}</button></div>
      </div>
    </form>
    <div class="card bg-base-100 border border-base-300 overflow-x-auto">
      <table class="table table-sm">
        <thead><tr><th>{{ t('requests.titleLabel') }}</th><th v-if="!projectId">{{ t('common.project') }}</th><th>{{ t('requests.kindLabel') }}</th><th>{{ t('common.status') }}</th><th>{{ t('requests.from') }}</th><th>{{ t('requests.updated') }}</th></tr></thead>
        <tbody>
          <tr v-if="!rows.length"><td :colspan="projectId ? 5 : 6" class="opacity-70">{{ t('requests.empty') }}</td></tr>
          <tr v-for="r in rows" :key="r.id">
            <td class="min-w-48"><NuxtLink :to="`/requests/${r.id}`" class="link link-hover font-medium">{{ r.title }}</NuxtLink></td>
            <td v-if="!projectId"><NuxtLink :to="`/projects/${r.projectId}`" class="link link-hover">{{ r.projectName }}</NuxtLink></td>
            <td>{{ t(`requests.kind.${r.kind}`) }}</td>
            <td><span class="badge badge-sm" :class="badge[r.status]">{{ t(`requests.status.${r.status}`) }}</span></td>
            <td>{{ r.createdByName }}<span v-if="r.createdByTeam" class="text-xs opacity-70"> · {{ t('requests.byTeam') }}</span></td>
            <td class="whitespace-nowrap">{{ day(r.updatedAt) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
// Conversations with agents (agents-actius 02): my threads and a form to open one, optionally about a resource.
interface Row {
  id: string, title: string, archivedAt: string | null, lastMessageAt: string | null, unread: number
  resource: { type: 'project' | 'task' | 'client_request', id: string, label: string | null } | null
  participants: { userId: string, name: string, kind: 'person' | 'agent', active: boolean }[]
}
const { t } = useI18n()
const route = useRoute()
const toasts = useToasts()
const tz = useTz()
useHead({ title: t('conversations.title') })
const archived = ref(false)
const { data: rows } = await useFetch<Row[]>('/api/v1/threads', { query: computed(() => ({ archived: archived.value ? 'true' : undefined })), default: () => [] })
const { data: users } = await useFetch<{ id: string, name: string, kind: string }[]>('/api/v1/users', { query: { kind: 'agent' }, default: () => [] })
const agents = computed(() => users.value.filter(u => u.kind === 'agent'))
const when = (iso: string | null) => { if (!iso) return '—'; const z = toZoned(iso, tz.value); return `${z.date} ${hhmm(z.minutes)}` }

const q = route.query
const resource = q.resourceType && q.resourceId ? { type: String(q.resourceType) as 'project' | 'task' | 'client_request', id: String(q.resourceId) } : null
const form = reactive({ open: q.new === '1', with: '', title: typeof q.title === 'string' ? q.title.slice(0, 200) : '', body: '' })
watch(agents, a => { if (!form.with && a[0]) form.with = a[0].id }, { immediate: true })
async function create() {
  try {
    const th = await $fetch<{ id: string }>('/api/v1/threads', { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { with: form.with, title: form.title, resource, body: form.body || null } })
    await navigateTo(`/conversations/${th.id}`)
  }
  catch (e) { toasts.error(e) }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-center gap-2">
      <h1 class="text-2xl font-semibold mr-auto">{{ t('conversations.title') }}</h1>
      <button type="button" class="btn btn-sm" :aria-expanded="form.open" @click="form.open = !form.open">{{ t('conversations.new') }}</button>
    </div>
    <p class="text-sm opacity-70">{{ t('conversations.help') }}</p>
    <form v-if="form.open" class="card bg-base-100 border border-base-300" @submit.prevent="create">
      <div class="card-body p-4 gap-2">
        <p v-if="!agents.length" class="text-sm">{{ t('conversations.noAgents') }}</p>
        <template v-else>
          <p v-if="resource" class="text-sm">{{ t('conversations.about') }}: <span class="font-medium">{{ t(`conversations.resource.${resource.type}`) }} «{{ form.title }}»</span></p>
          <div class="grid sm:grid-cols-[14rem_1fr] gap-2">
            <label class="form-control"><span class="label text-sm">{{ t('conversations.agent') }}</span>
              <select v-model="form.with" required class="select select-sm w-full"><option v-for="a in agents" :key="a.id" :value="a.id">{{ a.name }}</option></select>
            </label>
            <label class="form-control"><span class="label text-sm">{{ t('conversations.subject') }}</span><input v-model="form.title" required maxlength="200" class="input input-sm w-full"></label>
          </div>
          <label class="form-control"><span class="label text-sm">{{ t('conversations.firstMessage') }}</span><textarea v-model="form.body" maxlength="20000" rows="3" class="textarea textarea-sm w-full" /></label>
          <p class="text-xs opacity-70">{{ t('conversations.privacy') }}</p>
          <div><button class="btn btn-primary btn-sm">{{ t('conversations.open') }}</button></div>
        </template>
      </div>
    </form>
    <label class="label cursor-pointer gap-2 text-sm w-fit"><input v-model="archived" type="checkbox" class="toggle toggle-sm">{{ t('conversations.showArchived') }}</label>
    <div class="card bg-base-100 border border-base-300 overflow-x-auto">
      <table class="table table-sm">
        <thead><tr><th>{{ t('conversations.subject') }}</th><th>{{ t('conversations.agent') }}</th><th>{{ t('conversations.about') }}</th><th>{{ t('conversations.last') }}</th></tr></thead>
        <tbody>
          <tr v-if="!rows.length"><td colspan="4" class="opacity-70">{{ t('conversations.empty') }}</td></tr>
          <tr v-for="r in rows" :key="r.id">
            <td class="min-w-48">
              <NuxtLink :to="`/conversations/${r.id}`" class="link link-hover font-medium">{{ r.title }}</NuxtLink>
              <span v-if="r.unread" class="badge badge-sm badge-primary ml-2">{{ t('conversations.unread', { n: r.unread }) }}</span>
            </td>
            <td>{{ r.participants.filter(p => p.kind === 'agent').map(p => p.name).join(', ') }}</td>
            <td>{{ r.resource ? `${t(`conversations.resource.${r.resource.type}`)}: ${r.resource.label ?? t('conversations.hidden')}` : '—' }}</td>
            <td class="whitespace-nowrap">{{ when(r.lastMessageAt) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

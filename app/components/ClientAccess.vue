<script setup lang="ts">
// Portal access of one client account (publish permission): invite, change scope, revoke, re-grant.
interface AccessUser { userId: string, name: string, email: string, allProjects: boolean, projects: { id: string, name: string }[], grantedAt: string, revokedAt: string | null }
interface Pending { id: string, email: string | null, allProjects: boolean, projectCount: number | null, expiresAt: string }

const props = defineProps<{ clientId: string, projects: { id: string, name: string }[] }>()
const { t } = useI18n()
const toasts = useToasts()
const base = computed(() => `/api/v1/clients/${props.clientId}/access`)
const { data, refresh } = await useFetch<{ users: AccessUser[], invitations: Pending[] }>(base, { default: () => ({ users: [], invitations: [] }) })

const form = reactive({ email: '', allProjects: true, projectIds: [] as string[] })
const link = ref('')

async function invite() {
  try {
    const res = await $fetch<{ token: string, emailed: boolean }>(`${base.value}/invitations` as string, {
      method: 'POST', body: { email: form.email || null, allProjects: form.allProjects, ...(form.allProjects ? {} : { projectIds: form.projectIds }) },
    })
    link.value = `${location.origin}/invite/${res.token}`
    if (res.emailed) toasts.success(t('settings.inviteEmailed'))
    form.email = ''
  }
  catch (e) { toasts.error(e) }
  await refresh()
}
async function call(path: string, method: 'PUT' | 'DELETE', body?: Record<string, unknown>) {
  try { await $fetch(`${base.value}/${path}` as string, { method, body }) }
  catch (e) { toasts.error(e) }
  await refresh()
}
const regrant = (u: AccessUser) => call(u.userId, 'PUT', { allProjects: u.allProjects, ...(u.allProjects ? {} : { projectIds: u.projects.map(p => p.id) }) })
async function copy(text: string) {
  try { await navigator.clipboard.writeText(text); toasts.success(t('common.copied')) }
  catch (e) { console.error('[client-access] clipboard failed', e) }
}
</script>

<template>
  <section class="card bg-base-100 border border-base-300 lg:col-span-2" aria-labelledby="h-access">
    <div class="card-body p-4 gap-3">
      <h2 id="h-access" class="card-title text-base">{{ t('access.title') }}</h2>
      <p class="text-sm opacity-70">{{ t('access.help') }}</p>

      <p v-if="!data.users.length" class="text-sm opacity-70">{{ t('access.noUsers') }}</p>
      <ul v-else class="divide-y divide-base-200">
        <li v-for="u in data.users" :key="u.userId" class="py-2 flex flex-wrap items-center gap-2" :class="{ 'opacity-60': u.revokedAt }">
          <div class="flex-1 min-w-0">
            <div class="font-medium">{{ u.name }} <span v-if="u.revokedAt" class="badge badge-sm">{{ t('access.revoked') }}</span></div>
            <div class="text-xs opacity-70">{{ u.email }} · {{ u.allProjects ? t('access.allProjects') : u.projects.map(p => p.name).join(', ') }}</div>
          </div>
          <button v-if="u.revokedAt" class="btn btn-ghost btn-xs" @click="regrant(u)">{{ t('access.regrant') }}</button>
          <ResetLinkButton v-if="!u.revokedAt" :user-id="u.userId" :name="u.name" />
          <button v-if="!u.revokedAt" class="btn btn-ghost btn-xs" @click="call(u.userId, 'DELETE')">{{ t('access.revoke') }}</button>
        </li>
      </ul>

      <div v-if="data.invitations.length">
        <h3 class="text-sm font-medium">{{ t('access.pending') }}</h3>
        <ul><li v-for="i in data.invitations" :key="i.id" class="py-1 flex gap-2 text-sm items-center">
          <span class="flex-1">{{ i.email ?? '—' }} · {{ i.allProjects ? t('access.allProjects') : t('access.projectsCount', { n: i.projectCount }) }}</span>
          <span class="opacity-60">{{ t('settings.expires') }} {{ String(i.expiresAt).slice(0, 10) }}</span>
          <button class="btn btn-ghost btn-xs" @click="call(`invitations/${i.id}`, 'DELETE')">{{ t('settings.revoke') }}</button>
        </li></ul>
      </div>

      <form class="flex flex-col gap-2 border-t border-base-300 pt-3" @submit.prevent="invite">
        <div class="flex flex-wrap gap-2 items-end">
          <label class="form-control"><span class="label text-sm">{{ t('common.email') }} ({{ t('common.optional') }})</span><input v-model="form.email" type="email" class="input input-sm"></label>
          <fieldset class="flex gap-3 items-center text-sm">
            <legend class="sr-only">{{ t('access.title') }}</legend>
            <label class="flex items-center gap-1"><input v-model="form.allProjects" type="radio" :value="true" class="radio radio-sm">{{ t('access.allProjects') }}</label>
            <label class="flex items-center gap-1"><input v-model="form.allProjects" type="radio" :value="false" class="radio radio-sm">{{ t('access.someProjects') }}</label>
          </fieldset>
          <button class="btn btn-primary btn-sm">{{ t('access.invite') }}</button>
        </div>
        <div v-if="!form.allProjects" class="flex flex-wrap gap-3">
          <label v-for="p in projects" :key="p.id" class="flex items-center gap-1 text-sm"><input v-model="form.projectIds" type="checkbox" :value="p.id" class="checkbox checkbox-sm">{{ p.name }}</label>
        </div>
      </form>
      <div v-if="link" role="alert" class="alert alert-info block">
        <span class="text-sm">{{ t('access.linkHelp') }}</span>
        <div class="flex gap-2 w-full mt-2"><input :value="link" readonly class="input input-sm flex-1 font-mono text-base-content" :aria-label="t('settings.inviteLink')"><button type="button" class="btn btn-sm" @click="copy(link)">{{ t('common.copy') }}</button></div>
      </div>
    </div>
  </section>
</template>

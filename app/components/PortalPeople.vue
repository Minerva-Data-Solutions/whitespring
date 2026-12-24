<script setup lang="ts">
// Who of the client gets in, and the invitations still waiting; with a project, only who covers it. A pending one is
// sent again or cancelled here, never offered twice (client-portal J6). Only for whoever may publish.
import { covers, inviteCovers, scopeText, type ClientAccessData, type ClientInvite, type ClientPerson, type ProjectRef } from '~/utils/portal-access'

const props = defineProps<{ clientId: string, access: ClientAccessData, projects: ProjectRef[], projectId?: string }>()
const emit = defineEmits<{ person: [person: ClientPerson], changed: [] }>()
const { t } = useI18n()
const { day } = useFormat()
const toasts = useToasts()
const base = computed(() => `/api/v1/clients/${props.clientId}/access`)

const people = computed(() => props.access.users.filter(u => (props.projectId ? !u.revokedAt && covers(u, props.projectId) : true))
  .sort((a, b) => Number(!!a.revokedAt) - Number(!!b.revokedAt)))
const invites = computed(() => props.access.invitations.filter(i => !props.projectId || inviteCovers(i, props.projectId)))
const invitedScope = (i: ClientInvite) => scopeText(t, i.allProjects, props.projects.filter(p => i.projectIds?.includes(p.id)).map(p => p.name))
/** Sent again only when the whole of it can be said: an address, and no project out of sight. */
const canResend = (i: ClientInvite) => !!i.email && (i.allProjects || i.projectIds?.length === i.projectCount)

const link = ref('')
const busy = ref('')
async function run(id: string, work: () => Promise<void>) {
  busy.value = id
  try { await work() }
  catch (e) { toasts.error(e) }
  finally { busy.value = '' }
  emit('changed')
}
const cancel = (i: ClientInvite) => run(i.id, () => $fetch<unknown>(`${base.value}/invitations/${i.id}` as string, { method: 'DELETE' }).then(() => {}))
const resend = (i: ClientInvite) => run(i.id, async () => {
  const res = await $fetch<{ token: string, emailed: boolean }>(`${base.value}/invitations` as string, {
    method: 'POST', body: { email: i.email, allProjects: i.allProjects, ...(i.allProjects ? {} : { projectIds: i.projectIds }) },
  })
  link.value = res.emailed ? '' : `${location.origin}/invite/${res.token}`
  if (res.emailed) toasts.success(t('settings.inviteEmailed'))
})
const regrant = (u: ClientPerson) => run(u.userId, () => $fetch<unknown>(`${base.value}/${u.userId}` as string, {
  method: 'PUT', body: { allProjects: u.allProjects, ...(u.allProjects ? {} : { projectIds: u.projects.map(p => p.id) }) },
}).then(() => {}))
const small = 'btn btn-sm pointer-coarse:h-11'
</script>

<template>
  <div class="flex flex-col gap-3 min-w-0">
    <p v-if="!people.length" class="text-sm muted">{{ t('portalTeam.nobody') }}</p>
    <ul v-else class="grid gap-x-8 sm:grid-cols-[repeat(auto-fill,minmax(18rem,1fr))]">
      <li v-for="u in people" :key="u.userId" class="flex items-center gap-3 py-2 min-w-0">
        <AvatarDot :name="u.name" size="md" />
        <div class="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <p class="text-sm font-semibold">{{ u.name }}<span v-if="u.revokedAt" class="badge badge-sm badge-ghost ml-1.5">{{ t('portalAccess.gone') }}</span></p>
          <p class="text-meta muted">{{ scopeText(t, u.allProjects, u.projects.map(p => p.name)) }} · {{ u.email }}</p>
        </div>
        <button v-if="u.revokedAt" type="button" :class="small" :disabled="busy === u.userId || (!u.allProjects && !u.projects.length)" @click="regrant(u)">{{ t('portalAccess.regrant') }}<span class="sr-only">: {{ u.name }}</span></button>
        <button v-else type="button" class="btn btn-ghost btn-sm btn-square pointer-coarse:size-11" :aria-label="t('portalAccess.manage', { name: u.name })" @click="emit('person', u)"><AppIcon name="dots" :size="16" /></button>
      </li>
    </ul>
    <div v-if="invites.length" class="flex flex-col">
      <h3 class="text-meta font-semibold muted">{{ t('portalAccess.pending') }}</h3>
      <ul class="rows">
        <li v-for="i in invites" :key="i.id" class="flex flex-wrap items-center gap-3">
          <span class="size-9 shrink-0 grid place-items-center rounded-full border border-dashed border-(--edge)" aria-hidden="true"><AppIcon name="mail" :size="16" /></span>
          <div class="min-w-0 flex-1 basis-40 [overflow-wrap:anywhere]">
            <p class="text-sm font-semibold">{{ i.email ?? t('portalAccess.byLink') }}</p>
            <p class="text-meta muted">{{ invitedScope(i) }} · {{ t('settings.expires') }} {{ day(i.expiresAt) }}</p>
          </div>
          <button v-if="canResend(i)" type="button" :class="small" :disabled="busy === i.id" @click="resend(i)">{{ t('portalAccess.resend') }}<span class="sr-only">: {{ i.email }}</span></button>
          <button type="button" :class="small" :disabled="busy === i.id" @click="cancel(i)">{{ t('portalAccess.cancelInvite') }}<span class="sr-only">: {{ i.email }}</span></button>
        </li>
      </ul>
    </div>
    <PortalInviteLink v-if="link" :link="link" />
  </div>
</template>

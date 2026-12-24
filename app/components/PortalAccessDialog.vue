<script setup lang="ts">
// «Qui veu aquest portal» on a project: the client's people who cover it, inviting one more, and pausing. One dialog at
// a time: a person or the invitation takes its place and gives it back.
import type { ClientAccessData, ClientPerson, ClientPortalData } from '~/utils/portal-access'

const props = defineProps<{ projectId: string, clientId: string, state: 'open' | 'paused' }>()
const emit = defineEmits<{ close: [], changed: [], switch: [] }>()
const { t } = useI18n()
const { data: access, error, refresh } = useRead<ClientAccessData>(() => `/api/v1/clients/${props.clientId}/access`, { lazy: true })
const { data: client } = useRead<ClientPortalData>(() => `/api/v1/clients/${props.clientId}/portal`, { lazy: true })

const sub = ref<{ person: ClientPerson } | { invite: true } | null>(null)
const waiting = computed(() => access.value?.invitations.flatMap(i => i.email ?? []) ?? [])
async function changed() {
  await refresh()
  emit('changed')
}
</script>

<template>
  <PortalPersonDialog
    v-if="sub && 'person' in sub && client" :client-id="clientId" :client-name="client.name" :person="sub.person" :projects="client.projects"
    @close="sub = null" @changed="changed"
  />
  <PortalInviteDialog v-else-if="sub && client" :client-id="clientId" :projects="client.projects" :preselect="projectId" :waiting="waiting" @close="sub = null" @changed="changed" />
  <PortalDialog v-else :title="t('portalAccess.title')" @close="emit('close')">
    <LoadError v-if="error" @retry="refresh()" />
    <template v-else-if="access && client">
      <PortalPeople :client-id="clientId" :access="access" :projects="client.projects" :project-id="projectId" @person="person => sub = { person }" @changed="changed" />
      <button type="button" class="btn btn-sm pointer-coarse:h-11 gap-1.5" @click="sub = { invite: true }"><AppIcon name="plus" :size="14" />{{ t('portalAccess.inviteHere') }}</button>
    </template>
    <p v-else class="text-sm muted" role="status">{{ t('portalAccess.loading') }}</p>
    <div class="flex flex-wrap items-center gap-3 border-t border-[var(--line)] pt-4">
      <p class="mr-auto basis-56 flex-1">
        <span class="block text-sm font-semibold">{{ t(state === 'paused' ? 'portalTeam.pausedTitle' : 'portalAccess.pauseTitle') }}</span>
        <span class="block text-meta muted">{{ t(state === 'paused' ? 'portalAccess.pausedText' : 'portalAccess.pauseText') }}</span>
      </p>
      <button type="button" class="btn btn-sm gap-1.5 pointer-coarse:h-11" @click="emit('switch')">
        <AppIcon :name="state === 'paused' ? 'play' : 'pause'" :size="14" />{{ t(state === 'paused' ? 'portalTeam.open' : 'portalTeam.pause') }}
      </button>
    </div>
  </PortalDialog>
</template>

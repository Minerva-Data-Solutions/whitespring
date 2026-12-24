<script setup lang="ts">
// One person of the client: what they see, a password link, or taking all of their access away, which is asked about
// by name and scope (client-portal B21).
import { scopeBody, scopeChosen, scopeText, type ClientPerson, type ProjectRef, type Scope } from '~/utils/portal-access'

const props = defineProps<{ clientId: string, clientName: string, person: ClientPerson, projects: ProjectRef[] }>()
const emit = defineEmits<{ close: [], changed: [] }>()
const { t } = useI18n()
const toasts = useToasts()
const { confirm } = useConfirm()

const scope = ref<Scope>({ all: props.person.allProjects, ids: props.person.projects.map(p => p.id) })
const busy = ref(false)
async function call(method: 'PUT' | 'DELETE', done: string, body?: Record<string, unknown>) {
  busy.value = true
  try {
    await $fetch<unknown>(`/api/v1/clients/${props.clientId}/access/${props.person.userId}` as string, { method, body })
    toasts.success(done)
    emit('changed')
    emit('close')
  }
  catch (e) { toasts.error(e) }
  finally { busy.value = false }
}
async function revoke() {
  const { name, allProjects, projects } = props.person
  const where = allProjects ? t('portalAccess.allOf', { client: props.clientName }) : scopeText(t, false, projects.map(p => p.name))
  if (await confirm({ title: t('portalAccess.revokeTitle', { name }), text: t('portalAccess.revokeText', { name, where }), confirmLabel: t('portalAccess.revokeConfirm'), danger: true })) {
    await call('DELETE', t('portalAccess.revoked', { name }))
  }
}
</script>

<template>
  <PortalDialog :title="person.name" :lead="person.email" @close="emit('close')">
    <form class="flex flex-col gap-4" v-submit="() => call('PUT', t('common.saved'), scopeBody(scope))">
      <PortalScopeFields v-model="scope" :projects="projects" />
      <p v-if="person.allProjects && scope.all === false" role="status" class="text-meta font-semibold flex items-start gap-1.5"><AppIcon name="warn" :size="14" class="mt-0.5 shrink-0" />{{ t('portalAccess.noFuture') }}</p>
      <div class="flex flex-wrap items-center justify-end gap-2">
        <button type="button" class="btn btn-sm btn-ghost mr-auto pointer-coarse:h-11" :disabled="busy" @click="revoke">{{ t('portalAccess.revoke') }}</button>
        <button class="btn btn-sm btn-primary pointer-coarse:h-11" :disabled="busy || !scopeChosen(scope)">{{ t('common.save') }}</button>
      </div>
    </form>
    <div class="border-t border-[var(--line)] pt-3"><ResetLinkButton :user-id="person.userId" :name="person.name" /></div>
  </PortalDialog>
</template>

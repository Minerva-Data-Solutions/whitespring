<script setup lang="ts">
// «Convida algú» (client-portal B20, J6): from a project it starts with that one ticked, from the client with nothing
// chosen. An address already waiting is not invited a second time.
import { scopeBody, scopeChosen, type ProjectRef, type Scope } from '~/utils/portal-access'

const props = defineProps<{ clientId: string, projects: ProjectRef[], preselect?: string, waiting: string[] }>()
const emit = defineEmits<{ close: [], changed: [] }>()
const { t } = useI18n()
const toasts = useToasts()

const email = ref('')
const scope = ref<Scope>(props.preselect ? { all: false, ids: [props.preselect] } : { all: null, ids: [] })
const already = computed(() => props.waiting.includes(email.value.trim().toLowerCase()))
const link = ref('')
const sending = ref(false)

async function send() {
  sending.value = true
  try {
    const res = await $fetch<{ token: string, emailed: boolean }>(`/api/v1/clients/${props.clientId}/access/invitations` as string, {
      method: 'POST', body: { email: email.value.trim() || null, ...scopeBody(scope.value) },
    })
    emit('changed')
    if (res.emailed) { toasts.success(t('settings.inviteEmailed')); emit('close') }
    else link.value = `${location.origin}/invite/${res.token}`
  }
  catch (e) { toasts.error(e) }
  finally { sending.value = false }
}
</script>

<template>
  <PortalDialog :title="t('portalAccess.invite')" @close="emit('close')">
    <template v-if="link">
      <PortalInviteLink :link="link" />
      <button type="button" class="btn btn-sm self-end pointer-coarse:h-11" @click="emit('close')">{{ t('common.close') }}</button>
    </template>
    <form v-else class="flex flex-col gap-4" v-submit="send">
      <label class="form-control">
        <span class="label">{{ t('common.email') }} ({{ t('common.optional') }})</span>
        <input v-model="email" type="email" class="input w-full" autocomplete="off" :aria-describedby="already ? 'invite-already' : undefined" autofocus>
      </label>
      <p v-if="already" id="invite-already" role="status" class="text-sm font-semibold flex items-start gap-1.5"><AppIcon name="warn" :size="14" class="mt-0.5 shrink-0" />{{ t('portalAccess.already') }}</p>
      <PortalScopeFields v-model="scope" :projects="projects" />
      <div class="flex flex-wrap items-center justify-end gap-2">
        <p v-if="!scopeChosen(scope)" class="text-meta muted mr-auto">{{ t('portalAccess.choose') }}</p>
        <button type="button" class="btn btn-sm pointer-coarse:h-11" @click="emit('close')">{{ t('common.cancel') }}</button>
        <button class="btn btn-sm btn-primary pointer-coarse:h-11" :disabled="sending || already || !scopeChosen(scope)">{{ t('portalAccess.send') }}</button>
      </div>
    </form>
  </PortalDialog>
</template>

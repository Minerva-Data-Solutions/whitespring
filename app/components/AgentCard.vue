<script lang="ts">
export interface Agent { id: string, name: string, banned: boolean | null, canViewFinance: boolean, canPublish: boolean, canEditOthersTime: boolean, canManageAccounting: boolean, ownerId: string | null }
const PERMISSIONS = [
  { flag: 'canViewFinance', label: 'settings.finance', help: 'api.agentFinanceHelp' },
  { flag: 'canPublish', label: 'settings.publish', help: 'api.agentPublishHelp' },
  { flag: 'canEditOthersTime', label: 'settings.editTime', help: 'api.agentTimeHelp' },
  { flag: 'canManageAccounting', label: 'settings.accounting', help: 'api.agentAccountingHelp' },
] as const
</script>

<script setup lang="ts">
// One agent (admin): who it is and what it may do at a glance; «Configura» opens its name, the person responsible for
// it, its permissions, its tokens and switching it off.
const props = defineProps<{ agent: Agent, people: { id: string, name: string }[], reload: () => Promise<unknown> }>()
const { t } = useI18n()
const toasts = useToasts()
const { confirm } = useConfirm()
const uid = useId()

const open = ref(false)
const name = ref(props.agent.name)
watch(() => props.agent.name, (n) => { name.value = n })
const renamed = computed(() => !!name.value.trim() && name.value.trim() !== props.agent.name)
const owner = computed(() => props.people.find(p => p.id === props.agent.ownerId)?.name ?? t('api.agentOwnerAdmins'))
const allowed = computed(() => PERMISSIONS.filter(p => props.agent[p.flag]).map(p => t(p.label)))

// One change at a time per control, shown as asked while it is on its way (useAsked).
const { ask, shown, busy, saved, anyBusy } = useAsked()
async function patch(body: Partial<Omit<Agent, 'id' | 'banned'>> & { active?: boolean }) {
  let ok = true
  try { await $fetch(`/api/v1/agents/${props.agent.id}` as string, { method: 'PATCH', body }) }
  catch (e) { ok = false; toasts.error(e) }
  await props.reload()
  return ok
}
async function rename() {
  if (renamed.value && await patch({ name: name.value.trim() })) toasts.success(t('common.saved'))
}
async function setActive(active: boolean) {
  if (!active && !await confirm({ title: t('settings.deactivateTitle', { name: props.agent.name }), text: t('api.agentDeactivateText'), confirmLabel: t('settings.deactivate'), danger: true })) return
  await patch({ active })
}
</script>

<template>
  <li class="rounded-box border border-(--edge)" :data-agent="agent.id">
    <div class="flex flex-wrap items-center gap-x-3 gap-y-2 p-4">
      <AvatarDot :name="agent.name" agent size="lg" :class="{ 'opacity-60': agent.banned }" />
      <div class="flex-1 min-w-48">
        <h3 class="font-semibold break-words">{{ agent.name }} <span v-if="agent.banned" class="badge badge-sm font-normal">{{ t('settings.deactivated') }}</span></h3>
        <p class="text-sm muted">{{ t('api.agentOwner') }}: {{ owner }} · {{ allowed.length ? allowed.join(', ') : t('api.agentNoPermissions') }}</p>
      </div>
      <button type="button" class="btn btn-sm" :aria-expanded="open" :aria-controls="`${uid}-panel`" :aria-label="`${open ? t('common.close') : t('api.agentConfigure')}: ${agent.name}`" @click="open = !open">
        {{ open ? t('common.close') : t('api.agentConfigure') }}
      </button>
    </div>
    <div v-if="open" :id="`${uid}-panel`" class="unfold border-t border-(--line) p-4 flex flex-col gap-6">
      <div class="flex flex-wrap gap-x-6 gap-y-4 items-start">
        <form class="form-control max-sm:w-full" v-submit="rename">
          <label class="label" :for="`${uid}-name`">{{ t('common.name') }}</label>
          <span class="flex gap-2">
            <input :id="`${uid}-name`" v-model="name" required maxlength="100" class="input input-sm flex-1 min-w-0 sm:w-56">
            <button class="btn btn-sm" :disabled="!renamed">{{ t('common.save') }}</button>
          </span>
        </form>
        <label class="form-control">
          <span class="label">{{ t('api.agentOwner') }} <AskedState :busy="busy('ownerId')" :saved="saved === 'ownerId'" /></span>
          <select class="select select-sm w-56 max-w-full" :value="shown('ownerId', agent.ownerId ?? '')" :aria-busy="busy('ownerId')" :aria-describedby="`${uid}-owner`" @change="ask($event, 'ownerId', (id: string) => patch({ ownerId: id || null }))">
            <option value="">{{ t('api.agentOwnerAdmins') }}</option>
            <option v-for="p in people" :key="p.id" :value="p.id">{{ p.name }}</option>
          </select>
          <span :id="`${uid}-owner`" class="text-meta muted">{{ t('api.agentOwnerHelp') }}</span>
        </label>
      </div>
      <fieldset>
        <legend class="font-semibold text-sm mb-2">{{ t('api.agentPermissions') }}</legend>
        <div class="grid gap-3 sm:grid-cols-2">
          <label v-for="p in PERMISSIONS" :key="p.flag" class="flex items-start gap-2.5 text-sm" :class="{ 'opacity-60 pointer-events-none': busy(p.flag) }">
            <input type="checkbox" class="checkbox checkbox-sm mt-0.5" :checked="shown(p.flag, agent[p.flag])" :aria-busy="busy(p.flag)" :aria-labelledby="`${uid}-${p.flag}`" :aria-describedby="`${uid}-${p.flag}-help`" @change="ask($event, p.flag, (on: boolean) => patch({ [p.flag]: on }))">
            <span>
              <span :id="`${uid}-${p.flag}`" class="font-medium">{{ t(p.label) }}</span> <AskedState :busy="busy(p.flag)" :saved="saved === p.flag" />
              <span :id="`${uid}-${p.flag}-help`" class="block text-meta muted">{{ t(p.help) }}</span>
            </span>
          </label>
        </div>
      </fieldset>
      <section :aria-labelledby="`${uid}-tokens`" class="flex flex-col gap-2">
        <h4 :id="`${uid}-tokens`" class="font-semibold text-sm">{{ t('api.tokens') }}</h4>
        <p class="text-meta muted">{{ t('api.agentTokensHelp') }}</p>
        <ApiTokens :base="`/api/v1/users/${agent.id}/tokens`" allow-no-expiry :can-create="!agent.banned" />
      </section>
      <div class="flex flex-wrap items-center gap-3 border-t border-(--line) pt-4">
        <p class="text-sm muted flex-1 min-w-60">{{ agent.banned ? t('api.agentReactivateHelp') : t('api.agentDeactivateHelp') }}</p>
        <button type="button" class="btn btn-sm" :class="{ 'text-error': !agent.banned }" @click="setActive(!!agent.banned)">{{ agent.banned ? t('settings.reactivate') : t('settings.deactivate') }}</button>
      </div>
      <p class="sr-only" role="status">{{ anyBusy ? t('common.saving') : saved ? t('common.saved') : '' }}</p>
    </div>
  </li>
</template>

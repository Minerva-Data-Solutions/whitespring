<script setup lang="ts">
// Which notifications also arrive by email (in-app is always on), grouped by what they are about.
interface Pref { kind: string, inApp: true, email: boolean }
// `base`: /api/v1/me for the team, /api/v1/portal for client users (portal-client 05).
// `emailConfigured`: when the caller knows the installation has no e-mail, the card says so (the choice is still saved).
const props = withDefaults(defineProps<{ base?: string, emailConfigured?: boolean | null }>(), { base: '/api/v1/me', emailConfigured: null })
const { t } = useI18n()
const toasts = useToasts()
const { data: prefs, refresh, error } = await useFetch<Pref[]>(`${props.base}/notification-preferences`, { default: () => [] })
// One change at a time per switch: it shows what was asked while the request is on its way, then what the server says.
const { ask, shown, busy, saved, anyBusy } = useAsked()
async function send(p: Pref, email: boolean) {
  let ok = true
  try { await $fetch<unknown>(`${props.base}/notification-preferences/${p.kind}` as string, { method: 'PUT', body: { email } }) }
  catch (e) { ok = false; toasts.error(e) }
  await refresh()
  return ok
}
// Presentation only: which heading each kind sits under. A kind this list does not know goes under «other».
const TOPICS: Record<string, string[]> = {
  work: ['task_assigned', 'due_soon', 'long_session', 'goal_to_close', 'goal_closed', 'project_moved', 'month_close_review', 'month_close_due', 'hour_bank_threshold', 'capacity_overload', 'invoice_overdue'],
  clients: ['next_step', 'next_step_overdue', 'client_comment', 'client_request', 'client_request_reply', 'client_files', 'version_approved', 'version_changes_requested'],
  project: ['update_published', 'version_published', 'request_reply'],
  agents: ['proposal_received', 'proposal_resolved', 'agent_message', 'description_suggestion'],
  calendar: ['calendar_reauth', 'calendar_rejected_move'],
}
const groups = computed(() => {
  const known = new Set(Object.values(TOPICS).flat())
  return [...Object.entries(TOPICS), ['other', prefs.value.filter(p => !known.has(p.kind)).map(p => p.kind)] as [string, string[]]]
    .map(([topic, kinds]) => ({ topic, items: kinds.map(k => prefs.value.find(p => p.kind === k)).filter((p): p is Pref => !!p) }))
    .filter(g => g.items.length)
})
</script>

<template>
  <div class="card bg-base-100">
    <div class="@container card-body gap-5">
      <p class="sr-only" role="status">{{ anyBusy ? t('common.saving') : saved ? t('common.saved') : '' }}</p>
      <div>
        <h2 class="section-title">{{ t('notify.prefs') }}</h2>
        <p class="text-sm muted mt-1">{{ t('notify.prefsHelp') }}</p>
      </div>
      <p v-if="emailConfigured === false" class="flex items-start gap-2 text-sm rounded-field border border-base-300 bg-[var(--tone-sand)] px-3 py-2">
        <AppIcon name="warn" :size="16" class="mt-0.5" /><span>{{ t('notify.noEmail') }}</span>
      </p>
      <LoadError v-if="error" compact @retry="refresh()" />
      <div v-else class="grid gap-x-10 gap-y-6 @2xl:grid-cols-2">
        <fieldset v-for="g in groups" :key="g.topic">
          <legend class="font-semibold text-sm mb-2">{{ t(`notify.topic.${g.topic}`) }}</legend>
          <ul class="flex flex-col gap-2.5">
            <li v-for="p in g.items" :key="p.kind">
              <label class="flex items-start gap-3 text-sm cursor-pointer" :class="{ 'pointer-events-none': busy(p.kind) }">
                <input type="checkbox" class="toggle toggle-sm mt-0.5 shrink-0" :class="{ 'opacity-60': busy(p.kind) }" :checked="shown(p.kind, p.email)" :aria-busy="busy(p.kind)" @change="ask($event, p.kind, (email: boolean) => send(p, email))">
                <span class="flex-1">{{ t(`notify.kind.${p.kind}`) }}</span>
                <AskedState class="shrink-0" :busy="busy(p.kind)" :saved="saved === p.kind" />
              </label>
            </li>
          </ul>
        </fieldset>
      </div>
    </div>
  </div>
</template>

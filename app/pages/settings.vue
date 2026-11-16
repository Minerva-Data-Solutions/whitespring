<script setup lang="ts">
const { t } = useI18n()
const { day } = useFormat()
useHead({ title: t('settings.title') })
const me = useMe()
const settings = useSettings()
const toasts = useToasts()
const isAdmin = computed(() => me.value?.role === 'admin')
const tabs = computed(() => [
  ...(isAdmin.value ? ['general', 'areas', 'people', 'entities'] : ['areas']),
  ...(me.value?.canViewFinance ? ['rates'] : []),
  'notifications', 'calendar', 'import', 'api', 'integrations',
])
const tab = usePersistedRef('settings.tab', 'calendar')
// Coming back from a provider (e.g. Google): open the tab it points to.
const qTab = useRoute().query.tab
if (typeof qTab === 'string') tab.value = qTab
watch(tab, v => { if (!tabs.value.includes(v)) tab.value = 'calendar' }, { immediate: true })

const { data: areas, refresh: refreshAreas } = await useFetch('/api/v1/areas')
const { data: users, refresh: refreshUsers } = await useFetch<{ id: string, name: string, kind?: string, email?: string | null, role?: string, banned?: boolean | null, canViewFinance?: boolean | null, canPublish?: boolean | null, canEditOthersTime?: boolean | null }[]>('/api/v1/users', { query: { kind: 'all' } })
const people = computed(() => users.value?.filter(u => u.kind !== 'agent') ?? [])
const who = (u: { name: string, kind?: string }) => (u.kind === 'agent' ? `${u.name} (${t('api.agent')})` : u.name)
const { data: integrations } = await useFetch('/api/v1/integrations')
const { data: feed, refresh: refreshFeed } = await useFetch('/api/v1/calendar-feed')
const { data: invitations, refresh: refreshInvites } = await useFetch('/api/v1/invitations', { immediate: isAdmin.value, default: () => [] })
const { data: entities, refresh: refreshEntities } = await useFetch('/api/v1/legal-entities', { immediate: isAdmin.value, default: () => [] })

// ---- general
const general = reactive({ companyName: '', brandName: '', logoUrl: '', primaryColor: '#4d5575', timezone: '', currency: 'EUR', longSessionMinutes: 600, legalText: '', quotaGb: 1 })
watchEffect(() => settings.value && Object.assign(general, { ...settings.value, logoUrl: settings.value.logoUrl ?? '', legalText: settings.value.legalText ?? '', quotaGb: (settings.value.clientFileQuotaBytes ?? 1e9) / 1e9 }))
async function saveGeneral() {
  try {
    settings.value = await $fetch<Settings>('/api/v1/settings' as string, { method: 'PATCH', body: (({ quotaGb, ...g }) => ({ ...g, logoUrl: g.logoUrl || null, legalText: g.legalText.trim() || null, clientFileQuotaBytes: Math.round(quotaGb * 1e9) }))(general) })
    toasts.success(t('common.saved'))
  }
  catch (e) { toasts.error(e) }
}

// ---- areas
const newArea = reactive({ name: '', visibility: 'members' as 'members' | 'all_internal' })
async function createArea() {
  try { await $fetch('/api/v1/areas', { method: 'POST', body: newArea }); newArea.name = ''; await refreshAreas() }
  catch (e) { toasts.error(e) }
}
async function patchArea(id: string, body: Record<string, unknown>) {
  try { await $fetch(`/api/v1/areas/${id}`, { method: 'PATCH', body }); await refreshAreas() }
  catch (e) { toasts.error(e) }
}
async function setAreaMember(areaId: string, userId: string, member: boolean) {
  try { await $fetch(`/api/v1/areas/${areaId}/members/${userId}`, { method: member ? 'PUT' : 'DELETE' }); await refreshAreas() }
  catch (e) { toasts.error(e) }
}
const addTo = reactive<Record<string, string>>({})

// ---- people
const invite = reactive({ email: '', role: 'member' as 'member' | 'admin' })
const inviteLink = ref('')
async function createInvite() {
  try {
    const res = await $fetch<{ token: string, emailed: boolean }>('/api/v1/invitations', { method: 'POST', body: { email: invite.email || null, role: invite.role } })
    inviteLink.value = `${location.origin}/invite/${res.token}`
    if (res.emailed) toasts.success(t('settings.inviteEmailed'))
    invite.email = ''
    await refreshInvites()
  }
  catch (e) { toasts.error(e) }
}
async function revokeInvite(id: string) {
  try { await $fetch(`/api/v1/invitations/${id}`, { method: 'DELETE' }); await refreshInvites() }
  catch (e) { toasts.error(e) }
}
async function patchUser(id: string, body: Record<string, unknown>) {
  try { await $fetch(`/api/v1/users/${id}`, { method: 'PATCH', body }) }
  catch (e) { toasts.error(e) }
  await refreshUsers()
}

// ---- entities
const entity = reactive({ name: '', taxId: '', country: 'AD', currency: 'EUR' })
async function addEntity() {
  try { await $fetch('/api/v1/legal-entities', { method: 'POST', body: { ...entity, taxId: entity.taxId || null } }); entity.name = ''; entity.taxId = ''; await refreshEntities() }
  catch (e) { toasts.error(e) }
}

// ---- calendar
const feedUrl = ref('')
async function rotateFeed() {
  try { feedUrl.value = (await $fetch<{ url: string }>('/api/v1/calendar-feed', { method: 'POST' })).url; await refreshFeed() }
  catch (e) { toasts.error(e) }
}
async function revokeFeed() {
  try { await $fetch('/api/v1/calendar-feed', { method: 'DELETE' }); feedUrl.value = ''; await refreshFeed() }
  catch (e) { toasts.error(e) }
}
async function copy(text: string) {
  try { await navigator.clipboard.writeText(text); toasts.success(t('common.copied')) }
  catch (e) { console.error('[settings] clipboard failed', e) }
}
const tabLabel: Record<string, string> = { general: 'settings.general', areas: 'settings.areas', people: 'settings.people', entities: 'settings.entities', calendar: 'settings.calendar', notifications: 'notify.title', import: 'imports.tab', rates: 'rates.tab', api: 'settings.api', integrations: 'settings.integrations' }
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader :title="t('settings.title')" />
    <div role="tablist" class="tabs tabs-border" @keydown="tabKeydown($event, tabs, tab, k => (tab = k))">
      <button v-for="k in tabs" :key="k" role="tab" class="tab" :class="{ 'tab-active': tab === k }" :aria-selected="tab === k" :tabindex="tab === k ? 0 : -1" @click="tab = k">{{ t(tabLabel[k]!) }}</button>
    </div>

    <form v-if="tab === 'general' && isAdmin" class="card bg-base-100 max-w-4xl" @submit.prevent="saveGeneral">
      <div class="card-body gap-8">
        <!-- A <legend> is laid out on the fieldset's border, outside its grid: floated and full width it becomes the first row. -->
        <fieldset class="grid sm:grid-cols-2 gap-4">
          <legend class="section-title mb-3 float-left w-full sm:col-span-2">{{ t('settings.sectionBrand') }}</legend>
          <label class="form-control"><span class="label">{{ t('settings.companyName') }}</span><input v-model="general.companyName" required class="input input-sm w-full"></label>
          <label class="form-control"><span class="label">{{ t('settings.brandName') }}</span><input v-model="general.brandName" required class="input input-sm w-full"></label>
          <label class="form-control"><span class="label">{{ t('settings.logoUrl') }}</span><input v-model="general.logoUrl" type="url" class="input input-sm w-full" placeholder="https://"></label>
          <label class="form-control"><span class="label">{{ t('settings.primaryColor') }}</span><input v-model="general.primaryColor" type="color" class="input input-sm w-24 p-1"></label>
        </fieldset>
        <fieldset class="grid sm:grid-cols-2 gap-4 border-t border-[var(--line)] pt-6">
          <legend class="section-title mb-3 float-left w-full sm:col-span-2">{{ t('settings.sectionRegion') }}</legend>
          <label class="form-control"><span class="label">{{ t('settings.timezone') }}</span><input v-model="general.timezone" required class="input input-sm w-full"></label>
          <label class="form-control"><span class="label">{{ t('settings.currency') }}</span><input v-model="general.currency" required pattern="[A-Z]{3}" class="input input-sm w-24"></label>
        </fieldset>
        <fieldset class="grid sm:grid-cols-2 gap-4 border-t border-[var(--line)] pt-6">
          <legend class="section-title mb-3 float-left w-full sm:col-span-2">{{ t('settings.sectionLimits') }}</legend>
          <label class="form-control"><span class="label">{{ t('settings.clientQuota') }}</span><input v-model.number="general.quotaGb" type="number" min="0" step="0.1" class="input input-sm w-32"></label>
          <label class="form-control"><span class="label">{{ t('settings.longSession') }}</span><input v-model.number="general.longSessionMinutes" type="number" min="30" max="1440" class="input input-sm w-32"></label>
        </fieldset>
        <fieldset class="border-t border-[var(--line)] pt-6">
          <legend class="section-title mb-3 float-left w-full">{{ t('settings.sectionLegal') }}</legend>
          <label class="form-control clear-both"><span class="label">{{ t('legal.settingLabel') }}</span>
            <textarea v-model="general.legalText" rows="8" maxlength="20000" class="textarea textarea-sm w-full font-mono" :placeholder="t('legal.placeholder')" />
            <span class="text-meta muted">{{ t('legal.settingHelp') }} <NuxtLink to="/legal" target="_blank" class="link">/legal</NuxtLink></span>
          </label>
        </fieldset>
        <div><button class="btn btn-primary btn-sm">{{ t('common.save') }}</button></div>
      </div>
    </form>

    <section v-else-if="tab === 'areas'" class="flex flex-col gap-4">
      <p v-if="isAdmin" class="text-sm muted">{{ t('settings.adminNote') }}</p>
      <div v-for="a in areas" :key="a.id" class="card bg-base-100">
        <div class="card-body gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <h2 class="section-title mr-auto">{{ a.kind === 'personal' ? t('settings.personal') : a.name }} <span v-if="a.archivedAt" class="badge badge-sm">{{ t('settings.archive') }}</span></h2>
            <template v-if="isAdmin && a.kind === 'business'">
              <select :value="a.visibility" class="select select-sm w-auto" :aria-label="t('settings.visibility')" @change="patchArea(a.id, { visibility: askedValue($event, a.visibility) })">
                <option value="members">{{ t('settings.visibilityMembers') }}</option><option value="all_internal">{{ t('settings.visibilityAll') }}</option>
              </select>
              <button v-if="!a.isMember" class="btn btn-sm" @click="setAreaMember(a.id, me!.id, true)">{{ t('settings.join') }}</button>
              <button class="btn btn-ghost btn-sm" @click="patchArea(a.id, { archived: !a.archivedAt })">{{ a.archivedAt ? t('settings.unarchive') : t('settings.archive') }}</button>
            </template>
          </div>
          <div v-if="a.kind === 'business'" class="flex flex-wrap gap-1 items-center text-sm">
            <span class="muted">{{ t('settings.members') }}:</span>
            <span v-for="m in a.members" :key="m.userId" class="badge gap-1">{{ m.name }}<button v-if="isAdmin" class="text-xs" :aria-label="`${t('common.remove')} ${m.name}`" @click="setAreaMember(a.id, m.userId, false)">✕</button></span>
            <form v-if="isAdmin" class="flex gap-1" @submit.prevent="addTo[a.id] && setAreaMember(a.id, addTo[a.id]!, true)">
              <select v-model="addTo[a.id]" class="select select-sm w-44" :aria-label="t('common.add')"><option value="">—</option><option v-for="u in users?.filter(u => !u.banned && !a.members.some(m => m.userId === u.id))" :key="u.id" :value="u.id">{{ who(u) }}</option></select>
              <button class="btn btn-sm">{{ t('common.add') }}</button>
            </form>
          </div>
        </div>
      </div>
      <form v-if="isAdmin" class="flex flex-wrap gap-2" @submit.prevent="createArea">
        <input v-model="newArea.name" required class="input input-sm" :placeholder="t('settings.newArea')" :aria-label="t('settings.newArea')">
        <select v-model="newArea.visibility" class="select select-sm w-auto" :aria-label="t('settings.visibility')"><option value="members">{{ t('settings.visibilityMembers') }}</option><option value="all_internal">{{ t('settings.visibilityAll') }}</option></select>
        <button class="btn btn-sm">{{ t('common.create') }}</button>
      </form>
    </section>

    <section v-else-if="tab === 'people' && isAdmin" class="flex flex-col gap-4">
      <form class="card bg-base-100" @submit.prevent="createInvite">
        <div class="card-body flex flex-row flex-wrap gap-2 items-end">
          <label class="form-control"><span class="label">{{ t('common.email') }} ({{ t('common.optional') }})</span><input v-model="invite.email" type="email" class="input input-sm"></label>
          <label class="form-control"><span class="label">{{ t('settings.inviteRole') }}</span>
            <select v-model="invite.role" class="select select-sm"><option value="member">{{ t('settings.roleMember') }}</option><option value="admin">{{ t('settings.roleAdmin') }}</option></select>
          </label>
          <button class="btn btn-primary btn-sm">{{ t('settings.invite') }}</button>
        </div>
      </form>
      <div v-if="inviteLink" role="alert" class="alert alert-info block">
        <span class="text-sm">{{ t('settings.inviteLinkHelp') }}</span>
        <div class="flex gap-2 w-full mt-2"><input :value="inviteLink" readonly class="input input-sm flex-1 font-mono text-base-content" :aria-label="t('settings.inviteLink')"><button class="btn btn-sm" @click="copy(inviteLink)">{{ t('common.copy') }}</button></div>
      </div>
      <div v-if="invitations?.length" class="card bg-base-100">
        <div class="card-body">
          <h2 class="section-title">{{ t('settings.invitations') }}</h2>
          <ul class="rows"><li v-for="i in invitations" :key="i.id" class="flex gap-3 text-sm items-center"><span class="flex-1">{{ i.email ?? '—' }} · {{ i.role === 'admin' ? t('settings.roleAdmin') : t('settings.roleMember') }}</span><span class="muted">{{ t('settings.expires') }} {{ day(i.expiresAt) }}</span><button class="btn btn-ghost btn-sm" @click="revokeInvite(i.id)">{{ t('settings.revoke') }}</button></li></ul>
        </div>
      </div>
      <div class="card bg-base-100 overflow-x-auto">
        <table class="table">
          <thead><tr><th>{{ t('common.name') }}</th><th>{{ t('settings.inviteRole') }}</th><th>{{ t('settings.finance') }}</th><th>{{ t('settings.publish') }}</th><th>{{ t('settings.editTime') }}</th><th>{{ t('common.status') }}</th></tr></thead>
          <tbody>
            <tr v-for="u in people" :key="u.id" :class="{ 'opacity-70': u.banned }">
              <td><div class="font-semibold">{{ u.name }}</div><div class="text-meta muted">{{ u.email }}</div></td>
              <td><select :value="u.role" class="select select-sm field-quiet w-auto" :aria-label="`${t('settings.inviteRole')}: ${u.name}`" @change="patchUser(u.id, { role: askedValue($event, u.role) })"><option value="member">{{ t('settings.roleMember') }}</option><option value="admin">{{ t('settings.roleAdmin') }}</option></select></td>
              <td><input type="checkbox" class="checkbox checkbox-sm" :checked="!!u.canViewFinance" :aria-label="`${t('settings.finance')}: ${u.name}`" @change="patchUser(u.id, { canViewFinance: askedChecked($event, !!u.canViewFinance) })"></td>
              <td><input type="checkbox" class="checkbox checkbox-sm" :checked="!!u.canPublish" :aria-label="`${t('settings.publish')}: ${u.name}`" @change="patchUser(u.id, { canPublish: askedChecked($event, !!u.canPublish) })"></td>
              <td><input type="checkbox" class="checkbox checkbox-sm" :checked="!!u.canEditOthersTime" :aria-label="`${t('settings.editTime')}: ${u.name}`" @change="patchUser(u.id, { canEditOthersTime: askedChecked($event, !!u.canEditOthersTime) })"></td>
              <td class="flex flex-wrap gap-1 items-start"><button class="btn btn-ghost btn-sm" @click="patchUser(u.id, { active: !!u.banned })">{{ u.banned ? t('settings.reactivate') : t('settings.deactivate') }}</button><ResetLinkButton v-if="!u.banned" :user-id="u.id" :name="u.name" /></td>
            </tr>
          </tbody>
        </table>
      </div>
      <CalendarConnections />
    </section>

    <section v-else-if="tab === 'entities' && isAdmin" class="card bg-base-100">
      <div class="card-body">
        <ul class="rows"><li v-for="e in entities" :key="e.id" class="text-sm"><span class="font-semibold">{{ e.name }}</span> <span class="muted">{{ [e.taxId, e.country, e.currency].filter(Boolean).join(' · ') }}</span></li></ul>
        <form class="flex flex-wrap gap-2 mt-2" @submit.prevent="addEntity">
          <input v-model="entity.name" required class="input input-sm" :placeholder="t('common.name')" :aria-label="t('common.name')">
          <input v-model="entity.taxId" class="input input-sm w-36" :placeholder="t('settings.taxId')" :aria-label="t('settings.taxId')">
          <input v-model="entity.country" pattern="[A-Z]{2}" class="input input-sm w-20" :aria-label="t('settings.country')">
          <input v-model="entity.currency" pattern="[A-Z]{3}" class="input input-sm w-20" :aria-label="t('settings.currency')">
          <button class="btn btn-sm">{{ t('common.add') }}</button>
        </form>
      </div>
    </section>

    <NotificationPrefs v-else-if="tab === 'notifications'" />
    <CsvImport v-else-if="tab === 'import'" />

    <section v-else-if="tab === 'calendar'" class="flex flex-col gap-4">
      <MyCalendar />
      <div class="card bg-base-100">
        <div class="card-body gap-2">
          <h2 class="section-title">{{ t('settings.feedTitle') }}</h2>
          <p class="text-sm">{{ t('settings.feedHelp') }}</p>
          <p v-if="feed?.active" class="text-sm">{{ t('settings.feedActive', { date: day(feed.createdAt) }) }}</p>
          <div v-if="feedUrl" role="alert" class="alert alert-warning block">
            <span class="text-sm">{{ t('settings.feedSecret') }}</span>
            <div class="flex gap-2 w-full mt-2"><input :value="feedUrl" readonly class="input input-sm flex-1 font-mono text-base-content" :aria-label="t('settings.feedTitle')"><button class="btn btn-sm" @click="copy(feedUrl)">{{ t('common.copy') }}</button></div>
          </div>
          <div class="flex gap-2">
            <button class="btn btn-sm btn-primary" @click="rotateFeed">{{ feed?.active ? t('settings.feedRotate') : t('settings.feedCreate') }}</button>
            <button v-if="feed?.active" class="btn btn-sm btn-ghost" @click="revokeFeed">{{ t('settings.feedRevoke') }}</button>
          </div>
        </div>
      </div>
      <div class="card bg-base-100">
        <div class="card-body gap-2">
          <h2 class="section-title">{{ t('settings.downloads') }}</h2>
          <p class="text-sm muted">{{ t('settings.downloadsHelp') }}</p>
          <div class="flex flex-wrap gap-2">
            <a href="/api/v1/exports/planned-blocks.ics" class="btn btn-sm">{{ t('settings.downloadPlan') }}</a>
            <a href="/api/v1/exports/time-entries.ics" class="btn btn-sm">{{ t('settings.downloadTime') }}</a>
            <a href="/api/v1/exports/data.json" class="btn btn-sm">{{ t('settings.downloadAll') }}</a>
          </div>
        </div>
      </div>
    </section>

    <CostRates v-else-if="tab === 'rates' && me?.canViewFinance" :people="people.filter(p => !p.banned)" :default-currency="settings?.currency ?? 'EUR'" />

    <section v-else-if="tab === 'api'" class="flex flex-col gap-4">
      <div class="card bg-base-100">
        <div class="card-body gap-2">
          <h2 class="section-title">{{ t('api.myTokens') }}</h2>
          <p class="text-sm">{{ t('api.help') }} <a href="/api/docs" class="link">{{ t('api.docs') }}</a></p>
          <ApiTokens base="/api/v1/me/tokens" />
        </div>
      </div>
      <ConnectModel />
      <ApiGrants />
      <div v-if="isAdmin" class="card bg-base-100">
        <div class="card-body gap-2">
          <h2 class="section-title">{{ t('api.agents') }}</h2>
          <p class="text-sm">{{ t('api.agentsHelp') }}</p>
          <ApiAgents />
        </div>
      </div>
    </section>

    <section v-else-if="tab === 'integrations'" class="card bg-base-100">
      <ul class="card-body rows">
        <li v-for="i in integrations" :key="i.key" class="py-2">
          <div class="font-medium">{{ t(`settings.integration.${i.key}`) }}</div>
          <div class="text-sm muted">{{ t(`settings.integration.${i.status}`) }}</div>
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
const { t } = useI18n()
const { day } = useFormat()
const me = useMe()
const settings = useSettings()
const toasts = useToasts()
const isAdmin = computed(() => me.value?.role === 'admin')
const { label: keyLabel } = useShortcutLabel()
// Sections, in two groups: what is this person's own, and what belongs to the company (by role). Each has its own
// address (`?tab=`), so it can be linked to, and the browser's back button returns to the section before.
import type { IconName } from '~/utils/icons'
const route = useRoute()
const router = useRouter()
const { confirm } = useConfirm()
const section = (key: string, icon: IconName) => ({ key, icon, label: t(`settings.section.${key}.title`), hint: t(`settings.section.${key}.hint`) })
const groups = computed(() => [
  { label: t('settings.groupMine'), items: [section('notifications', 'bell'), section('time', 'time'), section('appearance', 'palette'), section('keyboard', 'sliders'), section('calendar', 'week'), section('assistant', 'spark'), section('api', 'key')] },
  { label: t('settings.groupCompany'), items: [
    ...(isAdmin.value ? [section('general', 'settings')] : []),
    section('areas', 'grid'),
    ...(isAdmin.value ? [section('people', 'clients'), section('entities', 'building')] : []),
    ...(me.value?.canViewFinance ? [section('prices', 'money'), section('rates', 'money')] : []),
    ...(isAdmin.value ? [section('health', 'warn'), section('agents', 'robot'), section('automations', 'swap'), section('webhooks', 'upload')] : []),
    section('import', 'upload'), section('integrations', 'plug'),
  ] },
])
const sections = computed(() => groups.value.flatMap(g => g.items))
const tabs = computed(() => sections.value.map(x => x.key))
// The address says which section is on screen. Without one (the menu's «Settings»), it is the section last used,
// and the address is completed in place — so every history entry names its section and «back» and «forward» return
// to what was on screen there.
const remembered = usePersistedRef('settings.tab', 'notifications')
const named = computed(() => { const q = route.query.tab; return typeof q === 'string' && tabs.value.includes(q) ? q : null })
const tab = computed(() => named.value ?? (tabs.value.includes(remembered.value) ? remembered.value : tabs.value[0]!))
const current = computed(() => sections.value.find(x => x.key === tab.value) ?? sections.value[0]!)
const settle = () => {
  if (named.value) remembered.value = named.value
  else if (route.path === '/settings') void router.replace({ query: { ...route.query, tab: tab.value } })
}
onMounted(() => nextTick(settle))
watch(named, () => { if (import.meta.client) settle() })
const go = (key: string) => router.push({ query: { ...route.query, tab: key } })
useHead({ title: () => `${current.value.label} · ${t('settings.title')}` })

// One change at a time per control, shown as asked while it is on its way (useAsked).
const { ask, shown, busy, busyUnder, saved, anyBusy } = useAsked()
const { data: areas, refresh: refreshAreas, error: areasError } = await useFetch('/api/v1/areas')
const { data: users, refresh: refreshUsers, error: usersError } = await useFetch<{ id: string, name: string, kind?: string, email?: string | null, role?: string, banned?: boolean | null, canViewFinance?: boolean | null, canPublish?: boolean | null, canEditOthersTime?: boolean | null, canManageAccounting?: boolean | null }[]>('/api/v1/users', { query: { kind: 'all' } })
const people = computed(() => users.value?.filter(u => u.kind !== 'agent') ?? [])
/** Whose schedule and absences «Temps» shows: one's own; the admin may pick anyone (capacity, v0.19.0). */
const capacityWho = ref(me.value?.id ?? '')
const who = (u: { name: string, kind?: string }) => (u.kind === 'agent' ? `${u.name} (${t('api.agent')})` : u.name)
const { data: integrations, refresh: refreshIntegrations, error: integrationsError } = await useFetch('/api/v1/integrations')
const { data: feed, refresh: refreshFeed } = await useFetch('/api/v1/calendar-feed')
const { data: invitations, refresh: refreshInvites, error: invitationsError } = await useFetch('/api/v1/invitations', { immediate: isAdmin.value, default: () => [] })
const { data: entities, refresh: refreshEntities, error: entitiesError } = await useFetch('/api/v1/legal-entities', { immediate: isAdmin.value, default: () => [] })

// ---- general
const general = reactive({ companyName: '', brandName: '', appShortName: '', logoUrl: '', primaryColor: '#4d5575', timezone: '', currency: 'EUR', longSessionMinutes: 600, workdayStart: '09:00', legalText: '', quotaGb: 1, defaultTheme: 'auto' })
watchEffect(() => settings.value && Object.assign(general, { ...settings.value, appShortName: settings.value.appShortName ?? '', logoUrl: settings.value.logoUrl ?? '', legalText: settings.value.legalText ?? '', quotaGb: (settings.value.clientFileQuotaBytes ?? 1e9) / 1e9, defaultTheme: settings.value.defaultTheme ?? 'auto' }))
/** The installation's theme (themes OR-1, OR-3): the presets and every theme shared with the team. */
const { data: themeList } = await useThemes()
const sharedThemes = computed(() => (themeList.value ?? []).filter(x => !x.preset && x.shared))
const defaultThemes = computed(() => [
  ...THEME_PRESET_IDS.map(id => ({ value: id as string, label: t(`settings.appearance.preset.${id}`) })),
  ...sharedThemes.value.map(x => ({ value: x.id, label: x.name })),
  ...(isThemePresetId(general.defaultTheme) || sharedThemes.value.some(x => x.id === general.defaultTheme) ? [] : [{ value: general.defaultTheme, label: t('settings.appearance.custom') }]),
])
async function saveGeneral() {
  // The theme goes only when it changes: an unchanged shared theme is not checked again.
  const themeChanged = general.defaultTheme !== (settings.value?.defaultTheme ?? 'auto')
  try {
    settings.value = await $fetch<Settings>('/api/v1/settings' as string, { method: 'PATCH', body: (({ quotaGb, defaultTheme, ...g }) => ({ ...g, appShortName: g.appShortName.trim() || null, logoUrl: g.logoUrl || null, legalText: g.legalText.trim() || null, clientFileQuotaBytes: Math.round(quotaGb * 1e9), ...(themeChanged ? { defaultTheme } : {}) }))(general) })
    // Whoever has no theme of their own (the admin too) sees the new default: read again which one applies.
    if (themeChanged) me.value = await $fetch<Me>('/api/v1/me')
    toasts.success(t('common.saved'))
  }
  catch (e) { toasts.error(e) }
}

// ---- my time: my own workday start, or the installation's
const ownStart = reactive({ useOwn: false, value: '09:00' })
watchEffect(() => {
  ownStart.useOwn = !!me.value?.workdayStart
  ownStart.value = me.value?.workdayStart ?? settings.value?.workdayStart ?? '09:00'
})
async function saveOwnStart() {
  try {
    me.value = await $fetch<Me>('/api/v1/me/preferences' as string, { method: 'PATCH', body: { workdayStart: ownStart.useOwn ? ownStart.value : null } })
    toasts.success(t('common.saved'))
  }
  catch (e) { toasts.error(e) }
}

// ---- «L'arbre de la feina» on my Today (work-tree, v0.42.0): shown unless I hide it. Saved at once.
const treeSaving = ref(false)
async function saveWorkTree(e: Event) {
  const box = e.target as HTMLInputElement
  const on = box.checked
  treeSaving.value = true
  try {
    me.value = await $fetch<Me>('/api/v1/me/preferences' as string, { method: 'PATCH', body: { showWorkTree: on } })
    toasts.success(t(on ? 'settings.workTreeOn' : 'settings.workTreeOff'))
  }
  catch (err) {
    box.checked = me.value?.showWorkTree !== false
    toasts.error(err)
  }
  finally { treeSaving.value = false }
}

// ---- my keyboard: «Dreceres d'una tecla» (keyboard-first OR-9, WCAG 2.1.4). Saved at once; the shortcut registry reads
// `me`, so it applies the moment the server answers.
const singleKeySaving = ref(false)
async function saveSingleKey(e: Event) {
  const box = e.target as HTMLInputElement
  const on = box.checked
  singleKeySaving.value = true
  try {
    me.value = await $fetch<Me>('/api/v1/me/preferences' as string, { method: 'PATCH', body: { singleKeyShortcuts: on } })
    toasts.success(t(on ? 'settings.singleKeyShortcutsOn' : 'settings.singleKeyShortcutsOff'))
  }
  catch (err) {
    box.checked = me.value?.singleKeyShortcuts !== false
    toasts.error(err)
  }
  finally { singleKeySaving.value = false }
}

// ---- areas
const newArea = reactive({ name: '', visibility: 'members' as 'members' | 'all_internal' })
async function createArea() {
  try { await $fetch('/api/v1/areas', { method: 'POST', body: newArea }); newArea.name = ''; await refreshAreas() }
  catch (e) { toasts.error(e) }
}
/** Resolves to whether the server accepted the change; either way the list is read again. */
async function patchArea(id: string, body: Record<string, unknown>) {
  let ok = true
  try { await $fetch(`/api/v1/areas/${id}` as string, { method: 'PATCH', body }) }
  catch (e) { ok = false; toasts.error(e) }
  await refreshAreas()
  return ok
}
async function setAreaMember(areaId: string, userId: string, member: boolean) {
  try { await $fetch(`/api/v1/areas/${areaId}/members/${userId}` as string, { method: member ? 'PUT' : 'DELETE' }); await refreshAreas() }
  catch (e) { toasts.error(e) }
}
const addTo = reactive<Record<string, string>>({})

// ---- people
const invite = reactive({ email: '', role: 'member' as 'member' | 'admin', canManageAccounting: false })
const inviteLink = ref('')
// An admin always has accounting: the box shows it ticked and locked.
watch(() => invite.role, (r) => { if (r === 'admin') invite.canManageAccounting = true })
async function createInvite() {
  try {
    const res = await $fetch<{ token: string, emailed: boolean }>('/api/v1/invitations', { method: 'POST', body: { email: invite.email || null, role: invite.role, canManageAccounting: invite.canManageAccounting } })
    inviteLink.value = `${location.origin}/invite/${res.token}`
    if (res.emailed) toasts.success(t('settings.inviteEmailed'))
    invite.email = ''
    invite.canManageAccounting = false
    await refreshInvites()
  }
  catch (e) { toasts.error(e) }
}
async function revokeInvite(id: string) {
  try { await $fetch(`/api/v1/invitations/${id}` as string, { method: 'DELETE' }); await refreshInvites() }
  catch (e) { toasts.error(e) }
}
/** Taking someone's access away is asked first: it signs them out everywhere. Giving it back is not. */
async function setActive(u: { id: string, name: string, banned?: boolean | null }) {
  if (!u.banned && !await confirm({ title: t('settings.deactivateTitle', { name: u.name }), text: t('settings.deactivateText'), confirmLabel: t('settings.deactivate'), danger: true })) return
  await patchUser(u.id, { active: !!u.banned })
}
async function patchUser(id: string, body: Record<string, unknown>) {
  let ok = true
  try { await $fetch(`/api/v1/users/${id}` as string, { method: 'PATCH', body }) }
  catch (e) { ok = false; toasts.error(e) }
  await refreshUsers()
  return ok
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
/** The server's status code as one of three states, for the badge (the sentence under it is the server's code, translated). */
const integrationState = (status: string) => (status.startsWith('configured') || status.startsWith('calendar_') ? 'on' : status === 'export_only' || status === 'available_assistant' ? 'partial' : 'off')
// E-mail is how notifications leave the app: the preferences say so when the installation has none. Not known
// (the list did not load) is not «none»: then nothing is said.
const emailOn = computed(() => (integrations.value ? integrations.value.find(i => i.key === 'email')?.status === 'configured' : null))
// Push per kind is only offered where the installation sends push (PushDevices reads it; installable-app 06).
const pushConfig = usePush().config
const pushOn = computed(() => pushConfig.value?.enabled === true)
</script>

<template>
  <!-- Widths here follow the room this page really has (container queries), not the window: the main menu can be
       wide or a rail, and the section list takes its own column. -->
  <div class="@container flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('settings.title')" />
    <p class="sr-only" role="status">{{ anyBusy ? t('common.saving') : saved ? t('common.saved') : '' }}</p>
    <div class="grid gap-x-10 gap-y-5 @4xl:grid-cols-[14rem_minmax(0,1fr)] items-start">
      <!-- Sections: a list beside the content when there is room, one menu above it when there is not. -->
      <nav class="@max-4xl:hidden sticky top-24 flex flex-col gap-5" :aria-label="t('settings.sections')">
        <div v-for="(g, gi) in groups" :key="gi" role="group" :aria-labelledby="`set-group-${gi}`">
          <p :id="`set-group-${gi}`" class="px-3 pb-1 text-xs font-semibold muted">{{ g.label }}</p>
          <ul class="flex flex-col gap-0.5">
            <li v-for="x in g.items" :key="x.key">
              <NuxtLink :to="{ query: { ...route.query, tab: x.key } }" class="nav-item nav-sub" :aria-current="tab === x.key ? 'page' : undefined"><AppIcon :name="x.icon" /><span class="truncate">{{ x.label }}</span></NuxtLink>
            </li>
          </ul>
        </div>
      </nav>
      <label class="@4xl:hidden form-control"><span class="label">{{ t('settings.sections') }}</span>
        <select class="select w-full" :value="tab" @change="go(($event.target as HTMLSelectElement).value)">
          <optgroup v-for="(g, gi) in groups" :key="gi" :label="g.label"><option v-for="x in g.items" :key="x.key" :value="x.key">{{ x.label }}</option></optgroup>
        </select>
      </label>

      <div class="@container flex flex-col gap-5 min-w-0 max-w-4xl">
        <header>
          <h2 class="text-xl font-extrabold tracking-tight">{{ current.label }}</h2>
          <p class="muted mt-1">{{ current.hint }}</p>
        </header>

    <div v-if="tab === 'general' && isAdmin" class="flex flex-col gap-4">
    <form class="card bg-base-100" v-submit="saveGeneral">
      <div class="card-body gap-8">
        <!-- A <legend> is laid out on the fieldset's border, outside its grid: floated and full width it becomes the first row. -->
        <fieldset class="grid @lg:grid-cols-2 gap-4">
          <legend class="section-title mb-3 float-left w-full @lg:col-span-2">{{ t('settings.sectionBrand') }}</legend>
          <label class="form-control"><span class="label">{{ t('settings.companyName') }}</span><input v-model="general.companyName" required class="input input-sm w-full"></label>
          <label class="form-control"><span class="label">{{ t('settings.brandName') }}</span><input v-model="general.brandName" required class="input input-sm w-full"></label>
          <label class="form-control"><span class="label">{{ t('settings.logoUrl') }}</span><input v-model="general.logoUrl" type="url" class="input input-sm w-full" placeholder="https://"></label>
          <label class="form-control"><span class="label">{{ t('settings.primaryColor') }}</span><input v-model="general.primaryColor" type="color" class="input input-sm w-24 p-1"></label>
          <label class="form-control"><span class="label">{{ t('settings.appShortName') }}</span><input v-model="general.appShortName" maxlength="12" class="input input-sm w-48" :placeholder="general.brandName" aria-describedby="app-short-name-help"><span id="app-short-name-help" class="text-meta muted">{{ t('settings.appShortNameHelp') }}</span></label>
          <label class="form-control"><span class="label">{{ t('settings.appearance.defaultTheme') }}</span>
            <select v-model="general.defaultTheme" class="select select-sm w-56" aria-describedby="default-theme-help"><option v-for="o in defaultThemes" :key="o.value" :value="o.value">{{ o.label }}</option></select>
            <span id="default-theme-help" class="text-meta muted">{{ t('settings.appearance.defaultThemeHelp') }}</span>
          </label>
        </fieldset>
        <fieldset class="grid @lg:grid-cols-2 gap-4 border-t border-[var(--line)] pt-6">
          <legend class="section-title mb-3 float-left w-full @lg:col-span-2">{{ t('settings.sectionRegion') }}</legend>
          <label class="form-control"><span class="label">{{ t('settings.timezone') }}</span><input v-model="general.timezone" required class="input input-sm w-full"></label>
          <label class="form-control"><span class="label">{{ t('settings.currency') }}</span><input v-model="general.currency" required pattern="[A-Z]{3}" class="input input-sm w-24"></label>
          <label class="form-control"><span class="label">{{ t('settings.workdayStart') }}</span><input v-model="general.workdayStart" type="time" required class="input input-sm w-32" aria-describedby="workday-start-help"><span id="workday-start-help" class="text-meta muted">{{ t('settings.workdayStartHelp') }}</span></label>
        </fieldset>
        <fieldset class="grid @lg:grid-cols-2 gap-4 border-t border-[var(--line)] pt-6">
          <legend class="section-title mb-3 float-left w-full @lg:col-span-2">{{ t('settings.sectionLimits') }}</legend>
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
    <AppIconField />
    </div>

    <section v-else-if="tab === 'areas'" class="flex flex-col gap-4">
      <p v-if="isAdmin" class="text-sm muted">{{ t('settings.adminNote') }}</p>
      <div v-if="areasError" class="card bg-base-100"><LoadError @retry="refreshAreas()" /></div>
      <div v-for="a in areas" :key="a.id" class="card bg-base-100">
        <div class="card-body gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <h2 class="section-title mr-auto">{{ a.kind === 'personal' ? t('settings.personal') : a.name }} <span v-if="a.archivedAt" class="badge badge-sm">{{ t('settings.archive') }}</span></h2>
            <template v-if="isAdmin && a.kind === 'business'">
              <AskedState :busy="busyUnder(a.id)" :saved="!!saved?.startsWith(a.id)" />
              <select :value="shown(`${a.id}:visibility`, a.visibility)" class="select select-sm w-auto" :class="{ 'opacity-60 pointer-events-none': busy(`${a.id}:visibility`) }" :aria-busy="busy(`${a.id}:visibility`)" :aria-label="`${t('settings.visibility')}: ${a.name}`" @change="ask($event, `${a.id}:visibility`, (visibility: string) => patchArea(a.id, { visibility }))">
                <option value="members">{{ t('settings.visibilityMembers') }}</option><option value="all_internal">{{ t('settings.visibilityAll') }}</option>
              </select>
              <button v-if="!a.isMember" class="btn btn-sm" @click="setAreaMember(a.id, me!.id, true)">{{ t('settings.join') }}</button>
              <button class="btn btn-ghost btn-sm" @click="patchArea(a.id, { archived: !a.archivedAt })">{{ a.archivedAt ? t('settings.unarchive') : t('settings.archive') }}</button>
            </template>
          </div>
          <p v-if="a.kind === 'personal'" class="text-sm muted">{{ t('settings.personalHelp') }}</p>
          <div v-if="a.kind === 'business'" class="flex flex-wrap gap-1.5 items-center text-sm">
            <span class="muted mr-1">{{ t('settings.members') }}</span>
            <span v-for="m in a.members" :key="m.userId" class="badge gap-1">{{ m.name }}<button v-if="isAdmin" type="button" class="grid place-items-center size-6 -mr-1.5 rounded-full hover:bg-[var(--hover)]" :aria-label="`${t('common.remove')} ${m.name}`" :title="`${t('common.remove')} ${m.name}`" @click="setAreaMember(a.id, m.userId, false)"><AppIcon name="close" :size="12" /></button></span>
            <form v-if="isAdmin" class="flex gap-1.5 ml-auto" v-submit="() => addTo[a.id] && setAreaMember(a.id, addTo[a.id]!, true)">
              <select :value="addTo[a.id] ?? ''" class="select select-sm w-48" @change="addTo[a.id] = ($event.target as HTMLSelectElement).value" :aria-label="`${t('settings.addMember')}: ${a.name}`"><option value="">{{ t('settings.addMember') }}…</option><option v-for="u in users?.filter(u => !u.banned && !a.members.some(m => m.userId === u.id))" :key="u.id" :value="u.id">{{ who(u) }}</option></select>
              <button class="btn btn-sm">{{ t('common.add') }}</button>
            </form>
          </div>
        </div>
      </div>
      <form v-if="isAdmin" class="card bg-base-100" v-submit="createArea">
        <div class="card-body gap-4">
        <h2 class="section-title">{{ t('settings.newAreaTitle') }}</h2>
        <div class="flex flex-wrap gap-3 items-end">
        <label class="form-control flex-1 min-w-48"><span class="label">{{ t('common.name') }}</span><input v-model="newArea.name" required class="input input-sm w-full"></label>
        <label class="form-control"><span class="label">{{ t('settings.visibility') }}</span><select v-model="newArea.visibility" class="select select-sm w-auto"><option value="members">{{ t('settings.visibilityMembers') }}</option><option value="all_internal">{{ t('settings.visibilityAll') }}</option></select></label>
        <button class="btn btn-primary btn-sm">{{ t('common.create') }}</button>
        </div>
        </div>
      </form>
    </section>

    <section v-else-if="tab === 'people' && isAdmin" class="flex flex-col gap-4">
      <form class="card bg-base-100" v-submit="createInvite">
        <div class="card-body gap-4">
          <div><h2 class="section-title">{{ t('settings.inviteTitle') }}</h2><p class="text-sm muted mt-1">{{ t('settings.inviteHelp') }}</p></div>
          <div class="flex flex-wrap gap-3 items-end">
          <label class="form-control flex-1 min-w-56"><span class="label">{{ t('common.email') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="invite.email" type="email" class="input input-sm w-full"></label>
          <label class="form-control"><span class="label">{{ t('settings.inviteRole') }}</span>
            <select v-model="invite.role" class="select select-sm"><option value="member">{{ t('settings.roleMember') }}</option><option value="admin">{{ t('settings.roleAdmin') }}</option></select>
          </label>
          <!-- Admins always get accounting; a member only when ticked (accounting 14). -->
          <label class="flex items-center gap-2 cursor-pointer text-sm min-h-8"><input v-model="invite.canManageAccounting" type="checkbox" class="checkbox checkbox-sm" :disabled="invite.role === 'admin'">{{ t('settings.accounting') }}</label>
          <button class="btn btn-primary btn-sm">{{ t('settings.invite') }}</button>
          </div>
        </div>
      </form>
      <div v-if="inviteLink" role="alert" class="alert alert-info block">
        <span class="text-sm">{{ t('settings.inviteLinkHelp') }}</span>
        <div class="flex gap-2 w-full mt-2"><input :value="inviteLink" readonly class="input input-sm flex-1 font-mono text-base-content" :aria-label="t('settings.inviteLink')"><button class="btn btn-sm" @click="copy(inviteLink)">{{ t('common.copy') }}</button></div>
      </div>
      <div v-if="invitationsError" class="card bg-base-100"><div class="card-body"><LoadError compact :text="t('settings.invitationsFailed')" @retry="refreshInvites()" /></div></div>
      <div v-else-if="invitations?.length" class="card bg-base-100">
        <div class="card-body">
          <h2 class="section-title">{{ t('settings.invitations') }}</h2>
          <ul class="rows"><li v-for="i in invitations" :key="i.id" class="flex gap-3 text-sm items-center"><span class="flex-1">{{ i.email ?? '—' }} · {{ i.role === 'admin' ? t('settings.roleAdmin') : t('settings.roleMember') }}<template v-if="i.role !== 'admin' && i.canManageAccounting"> · {{ t('settings.accounting') }}</template></span><span class="muted">{{ t('settings.expires') }} {{ day(i.expiresAt) }}</span><button class="btn btn-ghost btn-sm" @click="revokeInvite(i.id)">{{ t('settings.revoke') }}</button></li></ul>
        </div>
      </div>
      <!-- The team as rows, not a table: every permission carries its name, and a row wraps on a narrow screen
           instead of scrolling sideways. -->
      <div class="card bg-base-100">
        <div class="card-body gap-3">
          <div><h2 class="section-title">{{ t('settings.peopleTitle') }}</h2><p class="text-sm muted mt-1">{{ t('settings.permHelp') }}</p></div>
          <LoadError v-if="usersError" compact @retry="refreshUsers()" />
          <ul v-else class="rows">
            <li v-for="u in people" :key="u.id" class="flex flex-wrap items-center gap-x-6 gap-y-3" :class="{ 'opacity-70': u.banned }">
              <div class="min-w-48 flex-1">
                <div class="font-semibold">{{ u.name }} <span v-if="u.id === me?.id" class="badge badge-sm ml-1 align-middle">{{ t('settings.you') }}</span> <span v-if="u.banned" class="badge badge-sm status-pill pstatus-archived ml-1 align-middle">{{ t('settings.deactivated') }}</span></div>
                <div class="text-meta muted break-all">{{ u.email }}</div>
                <!-- What happened to the last change on this row, where the eye is (the page's status region says it too). -->
                <div class="min-h-5"><AskedState :busy="busyUnder(u.id)" :saved="!!saved?.startsWith(u.id)" /></div>
              </div>
              <select :value="shown(`${u.id}:role`, u.role ?? 'member')" class="select select-sm w-auto" :class="{ 'opacity-60 pointer-events-none': busy(`${u.id}:role`) }" :aria-busy="busy(`${u.id}:role`)" :aria-label="`${t('settings.inviteRole')}: ${u.name}`" @change="ask($event, `${u.id}:role`, (role: string) => patchUser(u.id, { role }))"><option value="member">{{ t('settings.roleMember') }}</option><option value="admin">{{ t('settings.roleAdmin') }}</option></select>
              <fieldset class="flex flex-wrap gap-x-4 gap-y-2 text-sm">
                <legend class="sr-only">{{ t('settings.permissions') }}: {{ u.name }}</legend>
                <label class="flex items-center gap-2 cursor-pointer" :class="{ 'opacity-60 pointer-events-none': busy(`${u.id}:canViewFinance`) }"><input type="checkbox" class="checkbox checkbox-sm" :checked="shown(`${u.id}:canViewFinance`, !!u.canViewFinance)" :aria-busy="busy(`${u.id}:canViewFinance`)" @change="ask($event, `${u.id}:canViewFinance`, (canViewFinance: boolean) => patchUser(u.id, { canViewFinance }))">{{ t('settings.finance') }}</label>
                <label class="flex items-center gap-2 cursor-pointer" :class="{ 'opacity-60 pointer-events-none': busy(`${u.id}:canPublish`) }"><input type="checkbox" class="checkbox checkbox-sm" :checked="shown(`${u.id}:canPublish`, !!u.canPublish)" :aria-busy="busy(`${u.id}:canPublish`)" @change="ask($event, `${u.id}:canPublish`, (canPublish: boolean) => patchUser(u.id, { canPublish }))">{{ t('settings.publish') }}</label>
                <label class="flex items-center gap-2 cursor-pointer" :class="{ 'opacity-60 pointer-events-none': busy(`${u.id}:canEditOthersTime`) }"><input type="checkbox" class="checkbox checkbox-sm" :checked="shown(`${u.id}:canEditOthersTime`, !!u.canEditOthersTime)" :aria-busy="busy(`${u.id}:canEditOthersTime`)" @change="ask($event, `${u.id}:canEditOthersTime`, (canEditOthersTime: boolean) => patchUser(u.id, { canEditOthersTime }))">{{ t('settings.editTime') }}</label>
                <label class="flex items-center gap-2 cursor-pointer" :class="{ 'opacity-60 pointer-events-none': busy(`${u.id}:canManageAccounting`) }"><input type="checkbox" class="checkbox checkbox-sm" :checked="shown(`${u.id}:canManageAccounting`, !!u.canManageAccounting)" :aria-busy="busy(`${u.id}:canManageAccounting`)" @change="ask($event, `${u.id}:canManageAccounting`, (canManageAccounting: boolean) => patchUser(u.id, { canManageAccounting }))">{{ t('settings.accounting') }}</label>
              </fieldset>
              <div class="flex flex-wrap gap-1 ml-auto">
                <ResetLinkButton v-if="!u.banned" :user-id="u.id" :name="u.name" />
                <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${u.banned ? t('settings.reactivate') : t('settings.deactivate')}: ${u.name}`" @click="setActive(u)">{{ u.banned ? t('settings.reactivate') : t('settings.deactivate') }}</button>
              </div>
            </li>
          </ul>
        </div>
      </div>
      <CalendarConnections />
    </section>

    <section v-else-if="tab === 'entities' && isAdmin" class="flex flex-col gap-4">
      <div class="card bg-base-100">
        <div class="card-body">
          <LoadError v-if="entitiesError" compact @retry="refreshEntities()" />
          <p v-else-if="!entities.length" class="text-sm muted">{{ t('settings.noEntities') }}</p>
          <ul v-else class="rows">
            <li v-for="e in entities" :key="e.id" class="flex flex-wrap items-baseline gap-x-4 gap-y-0.5"><span class="font-semibold flex-1 min-w-40">{{ e.name }}</span><span class="text-sm muted">{{ [e.taxId, e.country, e.currency].filter(Boolean).join(' · ') }}</span></li>
          </ul>
        </div>
      </div>
      <form class="card bg-base-100" v-submit="addEntity">
        <div class="card-body gap-4">
          <h2 class="section-title">{{ t('settings.newEntityTitle') }}</h2>
          <!-- Wraps by the room there is: the two long fields never go under a readable width. -->
          <div class="flex flex-wrap gap-3 items-end">
            <label class="form-control flex-[2] min-w-56"><span class="label">{{ t('common.name') }}</span><input v-model="entity.name" required class="input input-sm w-full"></label>
            <label class="form-control flex-1 min-w-52"><span class="label">{{ t('settings.taxId') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="entity.taxId" class="input input-sm w-full"></label>
            <label class="form-control w-24"><span class="label">{{ t('settings.country') }}</span><input v-model="entity.country" required pattern="[A-Z]{2}" maxlength="2" class="input input-sm w-full uppercase"></label>
            <label class="form-control w-40"><span class="label whitespace-nowrap">{{ t('settings.currency') }}</span><input v-model="entity.currency" required pattern="[A-Z]{3}" maxlength="3" class="input input-sm w-full uppercase"></label>
            <button class="btn btn-primary btn-sm">{{ t('common.add') }}</button>
          </div>
        </div>
      </form>
    </section>

    <HealthThresholdsSettings v-else-if="tab === 'health' && isAdmin" />
    <AutomationRules v-else-if="tab === 'automations' && isAdmin" :project-id="null" can-manage />
    <WebhookDestinations v-else-if="tab === 'webhooks' && isAdmin" />
    <div v-else-if="tab === 'notifications'" class="flex flex-col gap-4">
      <PushDevices />
      <NotificationPrefs :email-configured="emailOn" :push="pushOn" />
    </div>
    <CsvImport v-else-if="tab === 'import'" />

    <AppearanceSettings v-else-if="tab === 'appearance'" />
    <section v-else-if="tab === 'keyboard'" class="card bg-base-100" aria-labelledby="single-key-title">
      <div class="card-body gap-3">
        <h2 id="single-key-title" class="section-title">{{ t('settings.singleKeyShortcuts') }}</h2>
        <label class="label cursor-pointer justify-start gap-3 min-h-6">
          <input type="checkbox" role="switch" class="toggle toggle-sm" :checked="me?.singleKeyShortcuts !== false" :disabled="singleKeySaving" :aria-busy="singleKeySaving" aria-describedby="single-key-help" @change="saveSingleKey">
          <span>{{ t('settings.singleKeyShortcuts') }}</span>
        </label>
        <p id="single-key-help" class="text-sm">{{ t('settings.singleKeyShortcutsHelp', { palette: keyLabel('mod+k') }) }}</p>
        <NuxtLink to="/shortcuts" class="link text-sm w-fit">{{ t('shortcuts.seeAll') }}</NuxtLink>
      </div>
    </section>

    <section v-else-if="tab === 'time'" class="flex flex-col gap-4">
      <form class="card bg-base-100" v-submit="saveOwnStart">
        <fieldset class="card-body gap-3">
          <legend class="section-title float-left w-full">{{ t('settings.myWorkdayStart') }}</legend>
          <p class="text-sm clear-both">{{ t('settings.myWorkdayStartHelp') }}</p>
          <label class="label cursor-pointer justify-start gap-2 min-h-6"><input v-model="ownStart.useOwn" type="radio" :value="false" class="radio radio-sm"><span>{{ t('settings.workdayStartCompany', { time: settings?.workdayStart ?? '09:00' }) }}</span></label>
          <label class="label cursor-pointer justify-start gap-2 min-h-6"><input v-model="ownStart.useOwn" type="radio" :value="true" class="radio radio-sm"><span>{{ t('settings.workdayStartOwn') }}</span></label>
          <label v-if="ownStart.useOwn" class="form-control ml-7"><span class="label">{{ t('settings.workdayStart') }}</span><input v-model="ownStart.value" type="time" required class="input input-sm w-32"></label>
          <div><button class="btn btn-primary btn-sm">{{ t('common.save') }}</button></div>
        </fieldset>
      </form>
      <section class="card bg-base-100" aria-labelledby="work-tree-title">
        <div class="card-body gap-3">
          <h2 id="work-tree-title" class="section-title">{{ t('settings.workTree') }}</h2>
          <label class="label cursor-pointer justify-start gap-3 min-h-6">
            <input type="checkbox" role="switch" class="toggle toggle-sm" :checked="me?.showWorkTree !== false" :disabled="treeSaving" :aria-busy="treeSaving" aria-describedby="work-tree-help" @change="saveWorkTree">
            <span>{{ t('settings.workTreeShow') }}</span>
          </label>
          <p id="work-tree-help" class="text-sm">{{ t('settings.workTreeHelp') }}</p>
        </div>
      </section>
      <!-- Capacity (v0.19.0): what one can work. The admin may pick anyone; everyone else sees their own. -->
      <label v-if="isAdmin" class="form-control max-w-xs"><span class="label">{{ t('capacity.person') }}</span>
        <select v-model="capacityWho" class="select select-sm w-full">
          <option v-for="u in people" :key="u.id" :value="u.id">{{ u.name }}</option>
        </select>
      </label>
      <section class="card bg-base-100" aria-labelledby="my-schedule-title">
        <div class="card-body gap-3">
          <h2 id="my-schedule-title" class="section-title">{{ capacityWho === me?.id ? t('capacity.schedule.mine') : t('capacity.schedule.of', { name: people.find(u => u.id === capacityWho)?.name ?? '' }) }}</h2>
          <p class="text-sm">{{ t('capacity.schedule.ownHelp') }}</p>
          <WeeklySchedule :key="`own-${capacityWho}`" :user-id="capacityWho" editable />
        </div>
      </section>
      <section class="card bg-base-100" aria-labelledby="absences-title">
        <div class="card-body gap-3">
          <h2 id="absences-title" class="section-title">{{ capacityWho === me?.id ? t('capacity.absence.mine') : t('capacity.absence.of', { name: people.find(u => u.id === capacityWho)?.name ?? '' }) }}</h2>
          <p class="text-sm">{{ t('capacity.absence.help') }}</p>
          <AbsenceList :key="`abs-${capacityWho}`" :user-id="capacityWho" />
        </div>
      </section>
      <section class="card bg-base-100" aria-labelledby="company-schedule-title">
        <div class="card-body gap-3">
          <h2 id="company-schedule-title" class="section-title">{{ t('capacity.schedule.company') }}</h2>
          <p class="text-sm">{{ t('capacity.schedule.companyHelp') }}</p>
          <WeeklySchedule :user-id="null" :editable="isAdmin" />
        </div>
      </section>
      <section class="card bg-base-100" aria-labelledby="holidays-title">
        <div class="card-body gap-3">
          <h2 id="holidays-title" class="section-title">{{ t('capacity.holiday.title') }}</h2>
          <HolidayList v-if="isAdmin" />
          <p v-else class="text-sm muted">{{ t('capacity.holiday.adminOnly') }}</p>
        </div>
      </section>
    </section>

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

    <HourlyPrices v-else-if="tab === 'prices' && me?.canViewFinance" />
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
      <DesktopApp />
    </section>

    <section v-else-if="tab === 'agents' && isAdmin" class="card bg-base-100">
      <div class="card-body gap-3">
        <ApiAgents />
      </div>
    </section>

    <section v-else-if="tab === 'assistant'" class="flex flex-col gap-4">
      <AssistantMine />
    </section>

    <section v-else-if="tab === 'integrations'" class="flex flex-col gap-4">
      <AssistantSettings v-if="isAdmin" />
      <div class="card bg-base-100">
      <LoadError v-if="integrationsError" @retry="refreshIntegrations()" />
      <ul v-else class="card-body rows">
        <li v-for="i in integrations" :key="i.key" class="flex flex-wrap items-start gap-x-4 gap-y-1">
          <div class="flex-1 min-w-56">
            <div class="font-semibold">{{ t(`settings.integration.${i.key}`) }}</div>
            <div class="text-sm muted mt-0.5">{{ t(`settings.integration.${i.status}`, { version: i.version ?? '' }) }}</div>
          </div>
          <span class="badge badge-sm status-pill whitespace-nowrap" :class="integrationState(i.status) === 'on' ? 'pstatus-active' : integrationState(i.status) === 'partial' ? 'pstatus-on_hold' : 'pstatus-draft'">{{ t(`settings.integrationState.${integrationState(i.status)}`) }}</span>
        </li>
      </ul>
      </div>
    </section>
      </div>
    </div>
    <!-- Which Whitespring this installation runs (v0.31.1): from `GET /settings`, the same for everyone. -->
    <p v-if="settings?.appVersion" class="text-xs muted mt-6" data-app-version>{{ t('settings.appVersion', { v: settings.appVersion }) }}</p>
  </div>
</template>

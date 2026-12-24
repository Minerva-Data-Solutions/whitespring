<script setup lang="ts">
// A project's portal before its first opening (client-portal B22): the sentence, what will be there and who will see
// it, beside the client's view (the slot). No milestone and no link starts ticked, nor a colleague's draft (J10).
import type { ClientAccessData, ClientPortalData } from '~/utils/portal-access'
import { covers, inviteCovers, scopeText } from '~/utils/portal-access'
import { listNames, type PortalDraft, type PortalKind, type ProjectPortalView } from '~/utils/portal-team'
import { draftKey } from '#shared/utils/portal-drafts'

const props = defineProps<{ projectId: string, clientId: string, portal: ProjectPortalView, canPublish: boolean, published: number, ticks: DraftTicks, reload: () => Promise<void> }>()
const emit = defineEmits<{ write: [kind: 'info' | 'update'], add: [dialog: 'link' | 'contact' | 'version' | 'ask'], edit: [draft: PortalDraft], changed: [], opened: [], history: [] }>()
const { t } = useI18n()
const { day } = useFormat()
const toasts = useToasts()

interface Milestone { id: string, title: string, dueDate: string | null, sharedWithClient: boolean, status: string }
const { data: project } = useRead<{ milestones: Milestone[] }>(() => `/api/v1/projects/${props.projectId}`, { lazy: true })
const milestones = computed(() => project.value?.milestones ?? [])

// ---- what is ticked
const drafts = computed(() => props.portal.drafts.filter(d => d.kind !== 'milestone' && !d.newerPublished))
const of = (...kinds: PortalKind[]) => drafts.value.filter(d => kinds.includes(d.kind))
props.ticks.start(drafts.value.filter(d => d.mine && d.kind !== 'link'))
// What is prepared from here on starts ticked.
watch(drafts, (now, before) => {
  const known = new Set(before.map(draftKey))
  for (const d of now) if (d.mine && !known.has(draftKey(d))) props.ticks.set(d, true)
})
const moved = computed(() => drafts.value.filter(d => props.ticks.moved.value.has(draftKey(d))).map(d => d.title || t(`portalTeam.kinds.${d.kind}`)))

/** Ticking a milestone prepares it, so the preview shows it; only the ones ticked here go out. */
const stones = ref(new Set<string>())
const saving = ref(0)
async function share(m: Milestone, shared: boolean) {
  if (shared) stones.value.add(m.id)
  else stones.value.delete(m.id)
  saving.value++
  try { await $fetch<unknown>(`/api/v1/projects/${props.projectId}/milestones/${m.id}/share-draft` as string, { method: 'PUT', body: { shared } }) }
  catch (e) {
    toasts.error(e)
    stones.value.delete(m.id)
  }
  finally { saving.value-- }
  emit('changed')
}
const unshared = computed(() => milestones.value.filter(m => !m.sharedWithClient))
async function shareAll() {
  for (const m of unshared.value.filter(m => !stones.value.has(m.id))) await share(m, true)
}
const pickAllLinks = () => { for (const d of of('link')) props.ticks.set(d, true) }
const items = computed(() => props.portal.drafts.filter(d => (d.kind === 'milestone' ? stones.value.has(d.id) && d.mine : props.ticks.has(d) && !d.newerPublished)))

// ---- the sentence
const sentence = ref(props.portal.info.objective ?? '')
watch(() => props.portal.info.objective, (v) => { sentence.value = v ?? '' })
async function saveSentence() {
  if (sentence.value.trim() === (props.portal.info.objective ?? '')) return
  saving.value++
  try {
    await $fetch<unknown>(`/api/v1/projects/${props.projectId}/portal` as string, { method: 'PATCH', body: { version: props.portal.version, clientObjective: sentence.value.trim() || null } })
    if (info.value) props.ticks.set(info.value, true)
  }
  catch (e) { toasts.error(e) }
  finally { saving.value-- }
  await props.ticks.keeping(d => d.kind === 'info', props.reload)
}
const info = computed(() => of('info')[0])
const contact = computed(() => of('contact')[0])

// ---- who will see it
const { data: access, refresh: refreshAccess } = useRead<ClientAccessData>(() => `/api/v1/clients/${props.clientId}/access`, { lazy: true, immediate: props.canPublish })
const { data: client } = useRead<ClientPortalData>(() => `/api/v1/clients/${props.clientId}/portal`, { lazy: true, immediate: props.canPublish })
const people = computed(() => (access.value?.users ?? []).filter(u => !u.revokedAt))
const invites = computed(() => (access.value?.invitations ?? []).filter(i => inviteCovers(i, props.projectId)))
const inviting = ref(false)
async function accessChanged() {
  await refreshAccess()
  emit('changed')
}
const granting = ref('')
async function grant(userId: string, projectIds: string[]) {
  granting.value = userId
  try { await $fetch<unknown>(`/api/v1/clients/${props.clientId}/access/${userId}` as string, { method: 'PUT', body: { allProjects: false, projectIds: [...projectIds, props.projectId] } }) }
  catch (e) { toasts.error(e) }
  finally { granting.value = '' }
  await accessChanged()
}

const reviewing = ref(false)
const readers = computed(() => props.portal.readers.map(r => r.name))
async function opened() {
  reviewing.value = false
  toasts.success(readers.value.length ? t('portalSetup.openedSeen', { names: listNames(readers.value) }, readers.value.length) : t('portalSetup.openedNobody'))
  emit('opened')
}

const ADD: { dialog: 'version' | 'ask', label: string }[] = [{ dialog: 'version', label: 'portalTeam.file' }, { dialog: 'ask', label: 'portalTeam.kinds.ask' }]
const small = 'btn btn-sm self-start gap-1.5 pointer-coarse:h-11'
const row = 'flex items-start gap-3 py-1.5 min-h-11 cursor-pointer min-w-0 flex-1'
const tile = 'size-9 shrink-0 grid place-items-center rounded-field border border-(--edge)'
const step = 'size-8 shrink-0 grid place-items-center rounded-full border border-(--edge) text-sm font-bold'
</script>

<template>
  <div class="flex flex-col gap-3 sm:gap-4">
    <div>
      <h2 class="section-title">{{ t('portalSetup.title') }}</h2>
      <p class="text-sm muted">{{ t('portalSetup.lead') }}</p>
      <!-- What was published before there was anything to open can still be seen and withdrawn. -->
      <button v-if="published" type="button" class="link text-sm inline-flex items-center min-h-11" @click="emit('history')">{{ t('portalTeam.history') }}</button>
    </div>
    <div class="grid grid-cols-[minmax(0,1fr)] gap-3 sm:gap-4 items-start xl:grid-cols-[25rem_minmax(0,1fr)]">
      <div class="flex flex-col gap-3 sm:gap-4 min-w-0">
        <section class="card bg-base-100" aria-labelledby="setup-say">
          <div class="card-body !flex-row gap-3">
            <span :class="[step, 'bg-(--tone-sage)']" aria-hidden="true">1</span>
            <div class="flex flex-col gap-2 min-w-0 flex-1">
              <h3 id="setup-say" class="font-bold">{{ t('portalSetup.say') }}</h3>
              <textarea v-model="sentence" class="textarea w-full" rows="3" maxlength="2000" aria-labelledby="setup-say" :placeholder="t('portalTeam.sayPlaceholder')" @change="saveSentence" />
              <label v-if="info && (!info.mine || !ticks.has(info))" :class="row">
                <input type="checkbox" class="checkbox checkbox-sm mt-0.5" :checked="ticks.has(info)" @change="ticks.set(info, ($event.target as HTMLInputElement).checked)">
                <span class="text-sm">{{ t('portalSetup.include') }}<template v-if="!info.mine"> · {{ t('portalTeam.checkFirst', { name: info.authorName }) }}</template></span>
              </label>
            </div>
          </div>
        </section>

        <section class="card bg-base-100" aria-labelledby="setup-what">
          <div class="card-body !flex-row gap-3">
            <span :class="[step, 'bg-(--tone-sky)']" aria-hidden="true">2</span>
            <div class="flex flex-col min-w-0 flex-1 divide-y divide-[var(--line)] [&>div]:py-3 [&>div:first-of-type]:pt-2">
              <h3 id="setup-what" class="font-bold !border-0">{{ t('portalSetup.what') }}</h3>

              <div class="flex flex-col gap-2">
                <p class="flex items-center gap-3">
                  <span :class="[tile, 'bg-(--tone-sky)']" aria-hidden="true"><AppIcon name="flag" :size="16" /></span>
                  <span class="min-w-0"><span class="block text-sm font-semibold">{{ t('portalTeam.milestonesForm.title') }}</span><span class="block text-meta muted">{{ milestones.length ? t('portalSetup.count', { n: stones.size + milestones.length - unshared.length, m: milestones.length }) : t('portalSetup.noMilestones') }}</span></span>
                </p>
                <ul v-if="milestones.length" class="flex flex-col pl-2">
                  <li v-for="m in milestones" :key="m.id" class="flex">
                    <label :class="row">
                      <input type="checkbox" class="checkbox checkbox-sm mt-0.5" :checked="m.sharedWithClient || stones.has(m.id)" :disabled="m.sharedWithClient" @change="share(m, ($event.target as HTMLInputElement).checked)">
                      <span class="min-w-0 [overflow-wrap:anywhere]"><span class="block text-sm font-semibold">{{ m.title }}</span><span class="block text-meta muted">{{ m.sharedWithClient ? t('portalTeam.milestonesForm.seen') : m.dueDate ? day(m.dueDate) : '' }}</span></span>
                    </label>
                  </li>
                </ul>
                <button v-if="unshared.length > 1" type="button" :class="small" :disabled="!!saving" @click="shareAll">{{ t('portalSetup.allMilestones') }}</button>
              </div>

              <div class="flex flex-col gap-2">
                <p class="flex items-center gap-3">
                  <span :class="[tile, 'bg-(--tone-teal)']" aria-hidden="true"><AppIcon name="link" :size="16" /></span>
                  <span class="min-w-0"><span class="block text-sm font-semibold">{{ t('portalSetup.links') }}</span><span class="block text-meta muted">{{ t('portalSetup.count', { n: of('link').filter(d => ticks.has(d)).length, m: of('link').length }) }}</span></span>
                </p>
                <ul v-if="of('link').length" class="flex flex-col pl-2">
                  <li v-for="d in of('link')" :key="d.id" class="flex items-center gap-2">
                    <label :class="row">
                      <input type="checkbox" class="checkbox checkbox-sm mt-0.5" :checked="ticks.has(d)" @change="ticks.set(d, ($event.target as HTMLInputElement).checked)">
                      <span class="min-w-0 [overflow-wrap:anywhere]"><span class="block text-sm font-semibold">{{ d.title }}</span><span class="block text-meta muted">{{ d.url }}<template v-if="!d.mine && d.authorName"> · {{ t('portalTeam.checkFirst', { name: d.authorName }) }}</template></span></span>
                    </label>
                    <button type="button" class="btn btn-ghost btn-sm pointer-coarse:h-11" @click="emit('edit', d)">{{ t('common.edit') }}<span class="sr-only">: {{ d.title }}</span></button>
                  </li>
                </ul>
                <div class="flex flex-wrap gap-2">
                  <button v-if="of('link').length > 1" type="button" :class="small" @click="pickAllLinks">{{ t('portalSetup.allLinks') }}</button>
                  <button type="button" :class="small" @click="emit('add', 'link')"><AppIcon name="plus" :size="14" />{{ t('portalSetup.addLink') }}</button>
                </div>
              </div>

              <div class="flex flex-col gap-2">
                <p class="flex items-center gap-3">
                  <span :class="[tile, 'bg-(--tone-sage)']" aria-hidden="true"><AppIcon name="chat" :size="16" /></span>
                  <span class="text-sm font-semibold">{{ t('portalSetup.news') }}</span>
                </p>
                <ul v-if="of('update').length" class="flex flex-col pl-2">
                  <li v-for="d in of('update')" :key="d.id" class="flex items-center gap-2">
                    <label :class="row">
                      <input type="checkbox" class="checkbox checkbox-sm mt-0.5" :checked="ticks.has(d)" @change="ticks.set(d, ($event.target as HTMLInputElement).checked)">
                      <span class="min-w-0 [overflow-wrap:anywhere]"><span class="block text-sm font-semibold">{{ d.title || t('portalTeam.kinds.update') }}</span><span v-if="!d.mine && d.authorName" class="block text-meta muted">{{ t('portalTeam.checkFirst', { name: d.authorName }) }}</span></span>
                    </label>
                    <button type="button" class="btn btn-ghost btn-sm pointer-coarse:h-11" @click="emit('edit', d)">{{ t('common.edit') }}<span class="sr-only">: {{ d.title }}</span></button>
                  </li>
                </ul>
                <button type="button" :class="small" @click="emit('write', 'update')"><AppIcon name="plus" :size="14" />{{ t(of('update').length ? 'portalSetup.moreNews' : 'portalSetup.firstNews') }}</button>
              </div>

              <div class="flex flex-wrap items-center gap-3">
                <span :class="[tile, 'bg-(--tone-lilac)']" aria-hidden="true"><AppIcon name="user" :size="16" /></span>
                <label v-if="contact" :class="[row, 'basis-32']">
                  <input type="checkbox" class="checkbox checkbox-sm mt-0.5" :checked="ticks.has(contact)" @change="ticks.set(contact, ($event.target as HTMLInputElement).checked)">
                  <span class="min-w-0 [overflow-wrap:anywhere]"><span class="block text-sm font-semibold">{{ t('portalTeam.contactForm.title') }}</span><span class="block text-meta muted">{{ contact.title || t('portalTeam.noContact') }}<template v-if="!contact.mine && contact.authorName"> · {{ t('portalTeam.checkFirst', { name: contact.authorName }) }}</template></span></span>
                </label>
                <p v-else class="min-w-0 flex-1 basis-32"><span class="block text-sm font-semibold">{{ t('portalTeam.contactForm.title') }}</span><span class="block text-meta muted">{{ portal.contact.published?.valid ? portal.contact.published.name : t('portalTeam.noContact') }}</span></p>
                <button type="button" class="btn btn-ghost btn-sm ml-auto pointer-coarse:h-11" @click="emit('add', 'contact')">{{ t('portalSetup.choose') }}</button>
              </div>

              <div class="flex flex-col gap-2">
                <p class="flex items-center gap-3">
                  <span :class="[tile, 'bg-(--tone-sand)']" aria-hidden="true"><AppIcon name="upload" :size="16" /></span>
                  <span class="text-sm font-semibold">{{ t('portalSetup.files') }}</span>
                </p>
                <ul v-if="of('version', 'ask').length" class="flex flex-col pl-2">
                  <li v-for="d in of('version', 'ask')" :key="draftKey(d)" class="flex items-center gap-2">
                    <label :class="row">
                      <input type="checkbox" class="checkbox checkbox-sm mt-0.5" :checked="ticks.has(d)" @change="ticks.set(d, ($event.target as HTMLInputElement).checked)">
                      <span class="min-w-0 [overflow-wrap:anywhere]"><span class="block text-sm font-semibold">{{ d.kind === 'version' ? t('portalTeam.versionTitle', { title: d.title, n: d.number }) : d.title }}</span><span v-if="!d.mine && d.authorName" class="block text-meta muted">{{ t('portalTeam.checkFirst', { name: d.authorName }) }}</span></span>
                    </label>
                    <button type="button" class="btn btn-ghost btn-sm pointer-coarse:h-11" @click="emit('edit', d)">{{ t('common.edit') }}<span class="sr-only">: {{ d.title }}</span></button>
                  </li>
                </ul>
                <div class="flex flex-wrap gap-2">
                  <button v-for="a in ADD" :key="a.dialog" type="button" :class="small" @click="emit('add', a.dialog)"><AppIcon name="plus" :size="14" />{{ t(a.label) }}</button>
                </div>
              </div>
              <p class="text-meta muted !pb-0">{{ t('portalSetup.always') }}</p>
            </div>
          </div>
        </section>

        <section class="card bg-base-100" aria-labelledby="setup-who">
          <div class="card-body !flex-row gap-3">
            <span :class="[step, 'bg-(--tone-sand)']" aria-hidden="true">3</span>
            <div class="flex flex-col gap-2 min-w-0 flex-1">
              <h3 id="setup-who" class="font-bold">{{ t('portalSetup.who') }}</h3>
              <template v-if="canPublish">
                <p v-if="access && !people.length && !invites.length" class="text-sm muted">{{ t('portalTeam.nobody') }}</p>
                <ul class="rows">
                  <li v-for="u in people" :key="u.userId" class="flex flex-wrap items-center gap-3">
                    <AvatarDot :name="u.name" size="md" />
                    <div class="min-w-0 flex-1 basis-32 [overflow-wrap:anywhere]">
                      <p class="text-sm font-semibold">{{ u.name }}</p>
                      <p class="text-meta muted">{{ u.allProjects ? t('portalAccess.all') : covers(u, projectId) ? t('portalSetup.thisOne') : scopeText(t, false, u.projects.map(p => p.name)) }}</p>
                    </div>
                    <span v-if="covers(u, projectId)" class="badge badge-success gap-1"><AppIcon name="check" :size="12" />{{ t('common.yes') }}</span>
                    <button v-else type="button" :class="small" :disabled="granting === u.userId" @click="grant(u.userId, u.projects.map(p => p.id))">{{ t('portalSetup.grant') }}<span class="sr-only">: {{ u.name }}</span></button>
                  </li>
                  <li v-for="i in invites" :key="i.id" class="flex items-center gap-3">
                    <span class="size-9 shrink-0 grid place-items-center rounded-full border border-dashed border-(--edge)" aria-hidden="true"><AppIcon name="mail" :size="16" /></span>
                    <span class="min-w-0 [overflow-wrap:anywhere]"><span class="block text-sm font-semibold">{{ i.email ?? t('portalAccess.byLink') }}</span><span class="block text-meta muted">{{ t('portalSetup.whenAccepted') }}</span></span>
                  </li>
                </ul>
                <button type="button" :class="small" :disabled="!client" @click="inviting = true"><AppIcon name="plus" :size="14" />{{ t('portalSetup.inviteMore') }}</button>
              </template>
              <template v-else>
                <p class="text-sm">{{ readers.length ? listNames(readers) : t('portalTeam.nobody') }}</p>
                <p class="text-meta muted">{{ t('portalAccess.onlyPublishers') }}</p>
              </template>
            </div>
          </div>
        </section>
      </div>

      <div class="flex flex-col gap-2 min-w-0 xl:sticky xl:top-20">
        <p class="text-meta muted">{{ t('portalSetup.previewNote') }}</p>
        <slot />
      </div>
    </div>

    <div class="stuck-bar rounded-box bg-base-content text-base-100 px-4 py-3 flex flex-wrap items-center gap-3 max-xl:sticky max-xl:bottom-3 max-sm:bottom-20 max-xl:z-10">
      <p class="mr-auto basis-56 flex-1 text-sm [overflow-wrap:anywhere]" role="status">
        <b>{{ t('portalSetup.private') }}</b>
        <template v-if="moved.length">{{ t('portalSetup.moved', { names: listNames(moved) }) }}</template>
        {{ !canPublish ? t('portalSetup.opensPublisher') : readers.length ? t('portalSetup.willSee', { names: listNames(readers) }, readers.length) : t('portalTeam.nobody') }}
      </p>
      <button v-if="canPublish" type="button" class="btn btn-sm btn-primary pointer-coarse:h-11" :disabled="!!saving" @click="reviewing = true">{{ t('portalSetup.review') }}</button>
    </div>

    <PortalOpenDialog v-if="reviewing" :project-id="projectId" :portal="portal" :items="items" @close="reviewing = false" @opened="opened" @stale="emit('changed')" />
    <PortalInviteDialog
      v-if="inviting && client" :client-id="clientId" :projects="client.projects" :preselect="projectId" :waiting="(access?.invitations ?? []).flatMap(i => i.email ?? [])"
      @close="inviting = false" @changed="accessChanged"
    />
  </div>
</template>

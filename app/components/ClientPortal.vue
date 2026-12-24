<script setup lang="ts">
// The client record's «Portal» tab (client-portal B3): who of the client gets in, and each of its projects with whose
// turn it is. Managing access is for whoever may publish.
import { inviteCovers, type ClientAccessData, type ClientPerson, type ClientPortalData, type ClientPortalProject } from '~/utils/portal-access'
import { listNames } from '~/utils/portal-team'

const props = defineProps<{ clientId: string, portal: ClientPortalData, canPublish: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const dueWords = useDueWords()
const { data: access, error, refresh } = useRead<ClientAccessData>(() => `/api/v1/clients/${props.clientId}/access`, { lazy: true, immediate: props.canPublish })

const open = ref<{ person: ClientPerson } | { invite: true } | null>(null)
const waiting = computed(() => access.value?.invitations.flatMap(i => i.email ?? []) ?? [])
const names = computed(() => [...new Set(props.portal.projects.flatMap(p => p.readers))])
async function changed() {
  await refresh()
  emit('changed')
}

function turnTitle({ kind, title }: NonNullable<ClientPortalProject['firstOurs']>) {
  if (kind === 'reply' || kind === 'changes' || kind === 'undelivered') return t(`portalTeam.turn.${kind}`, { title })
  return title
}
function waitingText({ kind, title, dueDate }: NonNullable<ClientPortalProject['firstWaiting']>) {
  const what = kind === 'approval' ? t('portalTeam.waiting.approve', { title }) : title
  const due = dueDate ? dueWords(dueDate) : null
  return { text: due ? `${what}. ${due.text}` : what, late: !!due?.late }
}
/** Nobody can come in to answer: what we wait for is access first, and none of it is late yet. */
const blocked = (p: ClientPortalProject) => p.state === 'open' && !p.closed && !p.readers.length && p.waiting > 0
const rows = computed(() => props.portal.projects.map(p => ({
  p, next: p.firstWaiting ? waitingText(p.firstWaiting) : null,
  blocked: blocked(p), invited: !!access.value?.invitations.some(i => inviteCovers(i, p.id)),
  quiet: p.state === 'open' && !p.closed && !p.ours && !p.waiting && !p.drafts,
})))
const badge = 'badge badge-sm shrink-0 min-w-24 justify-center border-(--edge)'
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-5">
    <section class="card bg-base-100" aria-labelledby="h-people">
      <div class="card-body gap-3">
        <div class="flex flex-wrap items-center gap-2">
          <h2 id="h-people" class="card-title mr-auto">{{ t('portalAccess.who') }}</h2>
          <button v-if="canPublish && access" type="button" class="btn btn-sm gap-1.5 pointer-coarse:h-11" @click="open = { invite: true }"><AppIcon name="plus" :size="14" />{{ t('portalAccess.invite') }}</button>
        </div>
        <template v-if="canPublish">
          <LoadError v-if="error" @retry="refresh()" />
          <PortalPeople v-else-if="access" :client-id="clientId" :access="access" :projects="portal.projects" @person="person => open = { person }" @changed="changed" />
          <p v-else class="text-sm muted" role="status">{{ t('portalAccess.loading') }}</p>
        </template>
        <template v-else>
          <p class="text-sm">{{ names.length ? t('portalTeam.enters', { names: listNames(names) }, names.length) : t('portalTeam.nobody') }}</p>
          <p class="text-meta muted">{{ t('portalAccess.onlyPublishers') }}</p>
        </template>
      </div>
    </section>

    <section class="flex flex-col gap-3" aria-labelledby="h-portals">
      <h2 id="h-portals" class="text-lg font-bold">{{ t('clientPortal.projects') }}</h2>
      <p v-if="!rows.length" class="rounded-box border border-dashed border-(--edge) p-4 text-sm muted">{{ t('clientPortal.none') }}</p>
      <ul v-else class="flex flex-col gap-3">
        <li v-for="{ p, next, quiet, blocked: noOne, invited } in rows" :key="p.id" class="rounded-box border border-(--edge) bg-base-100 p-4 grid gap-x-4 gap-y-3 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_auto] items-center">
          <div class="min-w-0 flex flex-col gap-1.5">
            <NuxtLink :to="`/projects/${p.id}?tab=portal`" class="link link-hover font-bold [overflow-wrap:anywhere]">{{ p.name }}</NuxtLink>
            <span v-if="p.milestones.length" class="flex gap-1" aria-hidden="true">
              <span v-for="(done, i) in p.milestones" :key="i" class="h-1.5 flex-1 max-w-14 rounded-full border border-(--edge)" :class="done ? 'bg-base-content' : 'bg-base-100'" />
            </span>
            <p class="text-meta muted">
              <template v-if="p.closed">{{ t('clientPortal.closed') }}</template>
              <template v-else-if="p.currentMilestone">{{ p.currentMilestone }}</template>
              <template v-if="p.state === 'open' && !p.closed"><span v-if="p.currentMilestone"> · </span>{{ p.readers.length ? t('portalTeam.enters', { names: listNames(p.readers) }, p.readers.length) : t('portalTeam.nobody') }}</template>
            </p>
          </div>
          <ul class="flex flex-col gap-1.5 min-w-0 text-sm [overflow-wrap:anywhere]">
            <li v-if="p.state === 'not_open'" class="flex flex-wrap items-center gap-2">
              <span :class="[badge, 'badge-ghost']">{{ t('clientPortal.noPortal') }}</span><span>{{ t('clientPortal.noPortalText') }}</span>
            </li>
            <li v-else-if="p.state === 'paused'" class="flex flex-wrap items-center gap-2">
              <span :class="[badge, 'badge-error gap-1']"><AppIcon name="pause" :size="12" />{{ t('portalTeam.state.paused') }}</span><span>{{ t('portalAccess.pausedText') }}</span>
            </li>
            <li v-if="p.ours" class="flex flex-wrap items-center gap-2">
              <span :class="[badge, 'bg-(--tone-rose)']">{{ t('clientPortal.ours', { n: p.ours }) }}</span><span class="min-w-0 flex-1 basis-40">{{ turnTitle(p.firstOurs!) }}</span>
            </li>
            <li v-if="noOne" class="flex flex-wrap items-center gap-2">
              <span :class="[badge, 'bg-(--tone-sand)']">{{ t('clientPortal.noAccess', { n: p.waiting }) }}</span>
              <span class="min-w-0 flex-1 basis-40">
                {{ t(invited ? 'clientPortal.acceptFirst' : 'clientPortal.grantFirst') }}
                <a href="#h-people" class="link inline-flex items-center pointer-coarse:min-h-11">{{ t('portalAccess.who') }}</a>
              </span>
            </li>
            <li v-else-if="p.waiting" class="flex flex-wrap items-center gap-2">
              <span :class="[badge, 'bg-(--tone-sand)']">{{ t('clientPortal.waiting', { n: p.waiting }) }}</span>
              <span class="min-w-0 flex-1 basis-40" :class="{ 'font-semibold text-[var(--late)]': next?.late }"><AppIcon v-if="next?.late" name="warn" :size="13" class="inline mr-1" />{{ next?.text }}</span>
            </li>
            <li v-if="p.drafts && p.state !== 'not_open'" class="flex flex-wrap items-center gap-2">
              <span :class="[badge, 'badge-primary']">{{ t('clientPortal.drafts', { n: p.drafts }, p.drafts) }}</span><span>{{ t('clientPortal.unseen') }}</span>
            </li>
            <li v-if="p.closed && p.state === 'open'" class="flex flex-wrap items-center gap-2"><span :class="[badge, 'bg-(--tone-sage)']">{{ t('clientPortal.done') }}</span><span>{{ t('clientPortal.doneText') }}</span></li>
            <li v-else-if="quiet" class="flex flex-wrap items-center gap-2"><span :class="[badge, 'bg-(--tone-sage)']">{{ t('clientPortal.upToDate') }}</span></li>
          </ul>
          <div class="flex items-center gap-3 justify-end">
            <span v-if="p.ownerName" :title="p.ownerName"><AvatarDot :name="p.ownerName" size="md" /><span class="sr-only">{{ t('common.owner') }}: {{ p.ownerName }}</span></span>
            <NuxtLink :to="`/projects/${p.id}?tab=portal`" class="btn btn-sm min-w-24 pointer-coarse:h-11">{{ t(p.state === 'not_open' && !p.closed ? 'clientPortal.prepare' : 'portalTeam.turn.open') }}<span class="sr-only">: {{ p.name }}</span></NuxtLink>
          </div>
        </li>
      </ul>
    </section>

    <PortalPersonDialog
      v-if="open && 'person' in open" :client-id="clientId" :client-name="portal.name" :person="open.person" :projects="portal.projects"
      @close="open = null" @changed="changed"
    />
    <PortalInviteDialog v-else-if="open" :client-id="clientId" :projects="portal.projects" :waiting="waiting" @close="open = null" @changed="changed" />
  </div>
</template>

<script setup lang="ts">
// «Converses» of a project (client-portal OR-5): what the client wrote, the threads of the files and a new message.
// The open one lives in the address (`?c=type:id`), so a notice, a reload or «back» land on it.
import { talkKey, type PortalTalk } from '~/utils/portal-talks'

definePageMeta({ layout: 'portal' })
const { t } = useI18n()
const { day } = useFormat()
const route = useRoute()
const pid = String(route.params.id)
const [{ data: p, error, refresh }, { data: talks, error: talksError, refresh: refreshTalks }] = await Promise.all([
  usePortalRead(`/api/v1/portal/projects/${pid}`),
  usePortalTalks(pid),
])
useHead({ title: () => (p.value ? `${t('portal.nav.chat')} · ${p.value.name}` : t('portal.title')) })

// Beside the list there is room for a thread: the first one opens. On a phone the list is its own screen.
const wide = ref(false)
onMounted(() => {
  const media = window.matchMedia('(min-width: 768px)')
  const set = () => { wide.value = media.matches }
  set()
  media.addEventListener('change', set)
  onBeforeUnmount(() => media.removeEventListener('change', set))
})
const picked = computed(() => talks.value.find(c => talkKey(c) === route.query.c))
const open = computed(() => picked.value ?? (wide.value ? talks.value[0] : undefined))
const to = (c: PortalTalk) => ({ query: { c: talkKey(c) } })

const readTalk = useReadTalk(pid)
onMounted(() => watch(() => [open.value && talkKey(open.value), open.value?.unread], () => {
  if (open.value?.unread) void readTalk(open.value.type, open.value.id)
}, { immediate: true }))

// On a phone the thread replaces the list: the focus follows, there and back.
const heading = useTemplateRef<HTMLElement>('heading')
watch(() => picked.value && talkKey(picked.value), async (now, before) => {
  if (wide.value) return
  await nextTick()
  if (now) heading.value?.focus()
  else if (before) document.querySelector<HTMLElement>(`[data-talk="${before}"]`)?.focus()
})

const pill = (c: PortalTalk) => {
  if (c.status === 'resolved') return { label: t('portal.chat.resolved'), tone: 'bg-(--tone-sage)', icon: true }
  if (c.status === 'discarded') return { label: t('portal.chat.discarded'), tone: '' }
  if (c.unread && c.last.fromTeam) return { label: t('portal.chat.replied'), tone: 'bg-(--tone-sky)' }
  if (c.type === 'deliverable') return { label: t('portal.chat.aboutFile'), tone: '' }
  return c.last.fromTeam ? undefined : { label: t('portal.chat.sent'), tone: '' }
}
const fileDrafts = ref<Record<string, string>>({})

// «Escriu-nos» on the project's home arrives with the box already open.
const writing = ref<{ follows?: { id: string, title: string } } | undefined>(route.query.new === '1' && !p.value?.closed ? {} : undefined)
async function sent(id: string) {
  writing.value = undefined
  await refreshTalks()
  await navigateTo({ query: { c: `client_request:${id}` } })
}
function closeWrite() {
  writing.value = undefined
  if (route.query.new) void navigateTo({ query: { ...route.query, new: undefined } }, { replace: true })
}
</script>

<template>
  <div class="flex flex-col gap-4.5 sm:gap-6">
    <PageError v-if="error" :error="error" :back="{ to: '/portal', label: t('portal.back') }" @retry="refresh()" />
    <template v-else-if="p">
      <PageHeader :title="t('portal.nav.chat')" :subtitle="p.name">
        <template v-if="!p.closed" #actions>
          <button type="button" class="btn btn-primary gap-2 pointer-coarse:h-11" :class="{ 'max-md:hidden': picked }" @click="writing = {}"><AppIcon name="plus" :size="16" />{{ t('portal.contact.write') }}</button>
        </template>
      </PageHeader>

      <LoadError v-if="talksError" compact @retry="refreshTalks()" />
      <p v-else-if="!talks.length" class="card bg-base-100 px-5 py-6 muted">{{ t(p.closed ? 'portal.chat.nothing' : 'portal.chat.empty') }}</p>
      <div v-else class="card bg-base-100 overflow-hidden grid md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] md:min-h-[32rem]">
        <nav class="min-w-0 md:border-r border-(--edge)" :class="{ 'max-md:hidden': picked }" :aria-label="t('portal.nav.chat')">
          <ul class="divide-y divide-(--line)">
            <li v-for="c in talks" :key="talkKey(c)">
              <NuxtLink :to="to(c)" :data-talk="talkKey(c)" class="flex flex-col items-start gap-1 px-4 py-3.5 min-h-11 hover:bg-base-200" :class="{ 'pick-on': open && talkKey(open) === talkKey(c) }" :aria-current="open && talkKey(open) === talkKey(c) ? 'true' : undefined">
                <span class="flex w-full items-baseline gap-2">
                  <b class="flex-1 min-w-0 truncate">{{ c.title }}</b>
                  <span class="text-meta muted shrink-0">{{ day(c.at) }}</span>
                  <span v-if="c.unread" class="badge badge-sm bg-(--tone-rose) text-base-content num shrink-0">{{ c.unread }}<span class="sr-only"> {{ t('portal.chat.unread') }}</span></span>
                </span>
                <span class="w-full truncate text-meta muted">
                  <template v-if="c.decision">{{ t(`portal.review.receipt.${c.last.mine ? 'mine' : 'other'}.${c.decision.state}`, { n: c.decision.versionNumber, name: c.last.name }) }}<template v-if="c.decision.withdrawn"> · {{ t('portal.thread.withdrawn') }}</template></template>
                  <template v-else>{{ c.last.mine ? t('portal.chat.you') : c.last.name }}: {{ c.excerpt }}</template>
                </span>
                <span v-if="pill(c)" class="badge badge-sm gap-1" :class="pill(c)!.tone"><AppIcon v-if="pill(c)!.icon" name="check" :size="11" />{{ pill(c)!.label }}</span>
              </NuxtLink>
            </li>
          </ul>
        </nav>

        <section v-if="open" class="flex flex-col min-w-0" :class="{ 'max-md:hidden': !picked }" aria-labelledby="h-talk">
          <header class="flex flex-wrap items-center gap-2 px-3 sm:px-5 py-2.5 border-b border-(--line) min-h-14">
            <NuxtLink :to="{ query: {} }" class="btn btn-ghost btn-square md:hidden pointer-coarse:size-11" :aria-label="t('portal.chat.back')"><AppIcon name="back" /></NuxtLink>
            <h2 id="h-talk" ref="heading" tabindex="-1" class="section-title flex-1 min-w-0 basis-40 [overflow-wrap:anywhere]">{{ open.title }}</h2>
            <span v-if="open.status === 'resolved' || open.status === 'discarded'" class="badge gap-1" :class="pill(open)!.tone"><AppIcon v-if="pill(open)!.icon" name="check" :size="12" />{{ pill(open)!.label }}</span>
            <NuxtLink v-if="open.type === 'deliverable'" :to="`/portal/projects/${pid}/files/${open.id}`" class="btn btn-sm pointer-coarse:h-11">{{ t('portal.chat.openFile') }}</NuxtLink>
          </header>
          <div v-if="open.type === 'deliverable'" class="flex flex-col flex-1 p-4 sm:p-5">
            <PortalComments :key="open.id" v-model="fileDrafts[open.id]!" :deliverable-id="open.id" :writable="!p.closed" :names="p.alsoSeenBy" />
          </div>
          <PortalThread v-else :key="open.id" :request-id="open.id" :project-id="pid" :project-closed="p.closed" :names="p.alsoSeenBy" @changed="refreshTalks" @again="writing = { follows: $event }" />
        </section>
      </div>

      <PortalWrite v-if="writing" :project-id="pid" :project-name="p.name" :names="p.alsoSeenBy" :follows="writing.follows" @close="closeWrite" @sent="sent" />
    </template>
  </div>
</template>

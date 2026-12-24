<script setup lang="ts">
// Whose turn it is on the team's Portal tab (client-portal B2): what is ours to do, with one button each; what we wait
// for from the client; and what is done. The slot, what to add, sits between. The page around opens the dialogs.
import type { DoneItem, ProjectPortalView, TeamTurn, WaitingTurn } from '~/utils/portal-team'
import type { IconName } from '~/utils/icons'

const props = defineProps<{ portal: ProjectPortalView }>()
const emit = defineEmits<{ act: [turn: TeamTurn], open: [item: DoneItem], manage: [turn: WaitingTurn], file: [id: string], documents: [], requests: [] }>()
const { t } = useI18n()
const { day, when } = useFormat()
const due = useDueWords()

const readers = computed(() => props.portal.readers.map(r => r.name))
const ANSWER: Record<string, { icon: IconName, tone: string, button: string }> = {
  photos: { icon: 'image', tone: 'bg-(--tone-teal)', button: 'seePhotos' },
  files: { icon: 'clip', tone: 'bg-(--tone-sand)', button: 'seeFiles' },
  text: { icon: 'edit', tone: 'bg-(--tone-lilac)', button: 'read' },
  answer: { icon: 'edit', tone: 'bg-(--tone-lilac)', button: 'read' },
}
function ours(x: TeamTurn): { icon: IconName, tone: string, title: string, meta: string, warn?: string, button: string } {
  const who = `${x.by} · ${when(x.at)}`
  if (x.kind === 'reply') return { icon: 'chat', tone: 'bg-(--tone-sky)', title: t('portalTeam.turn.reply', { title: x.title }), meta: who, warn: x.gone ? t('portalTeam.turn.gone', { name: x.gone }) : undefined, button: t('portalTeam.turn.answer') }
  if (x.kind === 'undelivered') return { icon: 'mail', tone: 'bg-(--tone-rose)', title: t('portalTeam.turn.undelivered', { title: x.title }), meta: t('portalTeam.turn.saved'), warn: readers.value.length ? undefined : t('portalTeam.nobody'), button: t('portalTeam.turn.open') }
  if (x.kind === 'changes') return { icon: 'edit', tone: 'bg-(--tone-sand)', title: t('portalTeam.turn.changes', { title: x.title }), meta: who, button: x.draft ? t('portalTeam.turn.reviewDraft') : t('portalTeam.nextVersion', { n: x.number }) }
  if (x.kind === 'documents') return { icon: 'clip', tone: 'bg-(--tone-sand)', title: x.ids.length > 1 ? t('portalTeam.turn.files', { n: x.ids.length }) : t('portalTeam.turn.file', { title: x.title }), meta: who, button: t(x.ids.length > 1 ? 'portalTeam.turn.seeFiles' : 'portalTeam.turn.see') }
  const a = ANSWER[x.askKind]!
  return { icon: a.icon, tone: a.tone, title: x.title, meta: x.files ? `${t('portalTeam.turn.attached', { n: x.files }, x.files)} · ${who}` : who, button: t(`portalTeam.turn.${a.button}`) }
}
const turns = computed(() => props.portal.ours.map(x => ({ x, ...ours(x) })))

const blocked = computed(() => (!props.portal.waiting.length ? null
  : props.portal.state === 'paused' ? t('portalTeam.waiting.pausedNow') : !readers.value.length ? t('portalTeam.waiting.nobodyNow') : null))
const waitingTitle = (w: WaitingTurn) => (w.kind === 'approval' ? t('portalTeam.waiting.approve', { title: w.title }) : w.title)
const waitingMeta = (w: WaitingTurn) => [w.dueDate ? due(w.dueDate).text : t('portalTeam.versionForm.noDue'), w.number ? t('portalTeam.waiting.version', { n: w.number }) : ''].filter(Boolean).join(' · ')

const showDone = ref(false)
const DONE_ICONS: Record<DoneItem['kind'], IconName> = { thread: 'chat', answer: 'check', document: 'clip', file: 'upload' }
function doneMeta(d: DoneItem) {
  const state = d.kind === 'thread' ? t(`portalTeam.done.${d.state}`)
    : d.kind === 'answer' ? t('portalTeam.done.answer', { name: d.by })
      : d.kind === 'document' ? `${t(d.archived ? 'portalTeam.done.archived' : 'portalTeam.done.looked')} · ${d.by}`
        : [t(`portalTeam.done.${d.state}`), d.number ? t('portalTeam.waiting.version', { n: d.number }) : ''].filter(Boolean).join(' · ')
  return `${state} · ${day(d.at)}`
}
const nic = 'size-9 shrink-0 grid place-items-center rounded-field border border-(--edge)'
</script>

<template>
  <div class="flex flex-col gap-3 sm:gap-4 min-w-0">
    <section class="card bg-base-100" aria-labelledby="portal-ours">
      <div class="card-body gap-1">
        <h2 id="portal-ours" class="card-title">{{ t('portalTeam.ours') }}<span v-if="turns.length" class="muted font-normal">· {{ t('portalAsks.things', { n: turns.length }, turns.length) }}</span></h2>
        <p v-if="!turns.length" class="text-sm muted">{{ t('portalTeam.nothingOurs') }}</p>
        <ul v-else class="rows">
          <li v-for="(o, i) in turns" :key="`${o.x.kind}-${o.x.id}`" class="flex items-start gap-3">
            <span :class="[nic, o.tone]" aria-hidden="true"><AppIcon :name="o.icon" :size="17" /></span>
            <div class="min-w-0 flex-1 [overflow-wrap:anywhere]">
              <p class="text-sm font-semibold">{{ o.title }}</p>
              <p class="text-meta muted">{{ o.meta }}</p>
              <p v-if="o.warn" class="text-meta flex items-start gap-1.5 font-semibold"><AppIcon name="warn" :size="14" class="mt-0.5 shrink-0" />{{ o.warn }}</p>
              <!-- One clear next action: publishing what is prepared, or else the one that has waited longest. -->
              <button type="button" class="btn btn-sm mt-2 pointer-coarse:h-11" :class="{ 'btn-primary': i === 0 && !portal.drafts.length }" @click="emit('act', o.x)">{{ o.button }}<span class="sr-only">: {{ o.x.title }}</span></button>
              <!-- What the file already has (versions, comments, its description) stays one press away. -->
              <button v-if="o.x.kind === 'changes'" type="button" class="btn btn-sm btn-ghost mt-2 ml-1 pointer-coarse:h-11" @click="emit('file', o.x.id)">{{ t('portalTeam.manage.details') }}<span class="sr-only">: {{ o.x.title }}</span></button>
            </div>
          </li>
        </ul>
        <button v-if="portal.done.length" type="button" class="btn btn-ghost btn-sm self-start gap-1 -ml-2 pointer-coarse:h-11" :aria-expanded="showDone" aria-controls="portal-done" @click="showDone = !showDone">
          {{ t('portalTeam.alreadyDone', { n: portal.done.length }) }}<AppIcon name="right" :size="14" :class="{ 'rotate-90': showDone }" />
        </button>
        <ul v-if="showDone" id="portal-done" class="rows">
          <li v-for="d in portal.done" :key="`${d.kind}-${d.id}`" class="flex items-center gap-3">
            <span :class="[nic, 'bg-base-200']" aria-hidden="true"><AppIcon :name="DONE_ICONS[d.kind]" :size="16" /></span>
            <span class="min-w-0 flex-1 [overflow-wrap:anywhere]"><span class="block text-sm font-semibold">{{ d.title }}</span><span class="block text-meta muted">{{ doneMeta(d) }}</span></span>
            <button type="button" class="btn btn-sm shrink-0 pointer-coarse:h-11" @click="emit('open', d)">{{ t('portalTeam.turn.open') }}<span class="sr-only">: {{ d.title }}</span></button>
          </li>
        </ul>
        <p class="flex flex-wrap gap-x-4 text-meta">
          <button type="button" class="link inline-flex items-center min-h-11" @click="emit('documents')">{{ t('clientDocs.title') }}</button>
          <button type="button" class="link inline-flex items-center min-h-11" @click="emit('requests')">{{ t('portalTeam.requests') }}</button>
        </p>
      </div>
    </section>

    <slot />

    <section class="card bg-base-100" aria-labelledby="portal-waiting">
      <div class="card-body gap-1">
        <h2 id="portal-waiting" class="card-title">{{ t('portalTeam.waiting.title') }}<span v-if="portal.waiting.length" class="muted font-normal">· {{ t('portalAsks.things', { n: portal.waiting.length }, portal.waiting.length) }}</span></h2>
        <p v-if="blocked" class="text-meta flex items-start gap-1.5"><AppIcon name="warn" :size="14" class="mt-0.5 shrink-0" />{{ blocked }}</p>
        <p v-if="!portal.waiting.length" class="text-sm muted">{{ t('portalTeam.waiting.none') }}</p>
        <ul v-else class="rows">
          <li v-for="w in portal.waiting" :key="w.id" class="flex items-center gap-2">
            <div class="min-w-0 flex-1 [overflow-wrap:anywhere]">
              <p class="text-sm font-semibold">{{ waitingTitle(w) }}</p>
              <p class="text-meta muted">{{ waitingMeta(w) }}</p>
            </div>
            <button type="button" class="btn btn-ghost btn-sm btn-square pointer-coarse:size-11" :aria-label="t('portalTeam.manage.of', { title: waitingTitle(w) })" @click="emit('manage', w)"><AppIcon name="dots" :size="18" /></button>
          </li>
        </ul>
      </div>
    </section>
  </div>
</template>

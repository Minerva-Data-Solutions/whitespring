<script setup lang="ts">
// «Et toca a tu» (client-portal B1): what waits for the client, the soonest first, with one thing to do on each. The
// same box on «Els teus projectes», where each row names its project, and on a project's home.
import { ASK_ICONS, ASK_TONES, takesFiles, type PortalAsk } from '~/utils/portal-asks'
import type { Waiting } from '~/utils/portal-home'

const props = defineProps<{ items: Waiting[], projectName?: (id: string) => string | undefined }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const due = useDueWords()
const fileUrl = usePortalFile()

const key = (w: Waiting) => (w.type === 'ask' ? w.ask.id : w.versionId)
const rows = computed(() => props.items.map((w) => {
  const day = (w.type === 'ask' ? w.ask.dueDate : w.dueDate)
  return { w, key: key(w), day: day ? due(day) : null, project: props.projectName?.(w.projectId) }
}))
const action = (a: PortalAsk) => {
  if (takesFiles(a.kind) && a.draft?.files.length) return t('portalAsks.continue')
  if (a.kind === 'photos') return t('portalAsks.pickPhotos')
  if (a.kind === 'files') return t('portalAsks.pickFiles')
  return t(a.kind === 'text' ? 'portalAsks.write' : 'portalAsks.reply')
}

// The ask being answered stays in hand after it leaves the list, so that its receipt can be read.
const held = ref<{ ask: PortalAsk, projectId: string }>()
const opened = computed(() => held.value && {
  ...held.value,
  ask: props.items.flatMap(w => (w.type === 'ask' ? [w.ask] : [])).find(a => a.id === held.value!.ask.id) ?? held.value.ask,
})
</script>

<template>
  <section v-if="rows.length" class="rounded-box border-[1.5px] border-(--edge) bg-[color-mix(in_oklab,var(--tone-sand)_42%,var(--color-base-100))] shadow-[4px_4px_0_var(--shadow-ink)] px-4 pt-4 pb-1 sm:px-6 sm:pt-5 sm:pb-2" aria-labelledby="h-turn">
    <h2 id="h-turn" class="text-xl font-extrabold">{{ t('portalAsks.yourTurn') }} <span class="muted font-medium">· {{ t('portalAsks.things', { n: rows.length }, rows.length) }}</span></h2>
    <ul class="divide-y divide-(--line)">
      <li v-for="({ w, day, project }, i) in rows" :key="rows[i]!.key" class="team-host grid grid-cols-[4.5rem_minmax(0,1fr)] sm:grid-cols-[7rem_minmax(0,1fr)_auto] items-center gap-x-3 sm:gap-x-4 gap-y-3 py-4">
        <span class="h-15 sm:h-20 rounded-field border border-(--edge) overflow-hidden grid place-items-center" :class="w.type === 'ask' ? ASK_TONES[w.ask.kind] : 'bg-base-100'" aria-hidden="true">
          <img v-if="w.type === 'version' && w.view === 'image'" :src="`${fileUrl('deliverable-versions', w.versionId)}?view=1`" alt="" loading="lazy" class="size-full object-cover">
          <AppIcon v-else :name="w.type === 'ask' ? ASK_ICONS[w.ask.kind] : w.url ? 'external' : w.view === 'pdf' ? 'invoice' : 'upload'" :size="28" />
        </span>
        <div class="min-w-0 [overflow-wrap:anywhere]">
          <p v-if="project" class="text-meta font-bold muted">{{ project }}</p>
          <p class="font-bold sm:text-[1.0625rem] leading-snug">{{ w.type === 'ask' ? w.ask.title : t('portal.home.approve', { title: w.title }) }}</p>
          <p class="text-meta muted whitespace-pre-line">
            <template v-if="w.type === 'version'">{{ t('portal.review.version', { n: w.number }) }}</template>
            <template v-else>{{ w.ask.detail }}</template>
            <template v-if="day"><template v-if="w.type === 'version' || w.ask.detail"> · </template><strong class="font-semibold" :class="{ 'text-(--late)': day.late }">{{ day.text }}</strong></template>
          </p>
        </div>
        <div class="max-sm:col-span-2 flex items-center gap-2">
          <NuxtLink v-if="w.type === 'version'" :to="`/portal/projects/${w.projectId}/files/${w.deliverableId}`" class="btn max-sm:flex-1 max-sm:h-12 pointer-coarse:min-h-11" :class="{ 'btn-primary': i === 0 }">{{ t('portal.home.review') }}<span class="sr-only">: {{ w.title }}</span></NuxtLink>
          <button v-else type="button" class="btn max-sm:flex-1 max-sm:h-12 pointer-coarse:min-h-11" :class="{ 'btn-primary': i === 0 }" @click="held = { ask: w.ask, projectId: w.projectId }">{{ action(w.ask) }}<span class="sr-only">: {{ w.ask.title }}</span></button>
          <PortalMark :kind="w.type === 'ask' ? 'ask' : 'version'" :id="rows[i]!.key" :name="w.type === 'ask' ? w.ask.title : w.title" manage />
        </div>
      </li>
    </ul>
  </section>
  <PortalAnswerDialog v-if="opened" :key="opened.ask.id" :ask="opened.ask" :project-id="opened.projectId" @close="held = undefined" @changed="emit('changed')" />
</template>

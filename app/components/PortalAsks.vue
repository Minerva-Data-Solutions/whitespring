<script setup lang="ts">
// What the team asks this client for, at the top of a project: first what waits for them, then what they already sent.
// The new portal home (OR-4) places the same rows and dialog.
import { takesFiles, type PortalAsk } from '~/utils/portal-asks'

const props = defineProps<{ projectId: string }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const { data: asks, refresh, error } = await useRead<PortalAsk[]>(() => `/api/v1/portal/projects/${props.projectId}/asks`, { default: () => [] })

const waiting = computed(() => asks.value.filter(a => a.canAnswer))
const sent = computed(() => asks.value.filter(a => a.answer))
const openId = ref<string>()
const opened = computed(() => asks.value.find(a => a.id === openId.value))
async function changed() {
  await refresh()
  emit('changed')
}
const action = (a: PortalAsk) => {
  if (takesFiles(a.kind) && a.draft?.files.length) return t('portalAsks.continue')
  if (a.kind === 'photos') return t('portalAsks.pickPhotos')
  if (a.kind === 'files') return t('portalAsks.pickFiles')
  return t(a.kind === 'text' ? 'portalAsks.write' : 'portalAsks.reply')
}
</script>

<template>
  <LoadError v-if="error" compact @retry="refresh()" />
  <template v-else>
    <section v-if="waiting.length" class="card bg-(--tone-sand)/40 border-2 border-(--edge)" aria-labelledby="h-asks">
      <div class="card-body gap-2">
        <h2 id="h-asks" class="card-title">{{ t('portalAsks.yourTurn') }}<span class="muted font-normal">· {{ t('portalAsks.things', { n: waiting.length }, waiting.length) }}</span></h2>
        <ul class="rows">
          <li v-for="a in waiting" :key="a.id">
            <PortalAskRow :kind="a.kind" :title="a.title" :detail="a.detail" :due-date="a.dueDate">
              <button type="button" class="btn btn-sm btn-primary pointer-coarse:h-11" @click="openId = a.id">{{ action(a) }}<span class="sr-only">: {{ a.title }}</span></button>
            </PortalAskRow>
          </li>
        </ul>
      </div>
    </section>
    <section v-if="sent.length" class="card bg-base-100" aria-labelledby="h-sent">
      <div class="card-body gap-2">
        <h2 id="h-sent" class="card-title">{{ t('portalAsks.alreadySent') }}</h2>
        <ul class="rows">
          <li v-for="a in sent" :key="a.id" class="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
            <span class="min-w-0 flex-1 basis-40 font-semibold [overflow-wrap:anywhere]">{{ a.title }}</span>
            <span class="badge" :class="a.state === 'reviewed' ? 'badge-success' : 'badge-ghost'"><AppIcon name="check" :size="12" />{{ t(a.state === 'reviewed' ? 'portalAsks.reviewedBadge' : 'portalAsks.sentBadge') }}</span>
            <button type="button" class="btn btn-sm pointer-coarse:h-11" @click="openId = a.id">{{ t('portalAsks.look') }}<span class="sr-only">: {{ a.title }}</span></button>
          </li>
        </ul>
      </div>
    </section>
    <PortalAnswerDialog v-if="opened" :key="opened.id" :ask="opened" :project-id="projectId" @close="openId = undefined" @changed="changed" />
  </template>
</template>

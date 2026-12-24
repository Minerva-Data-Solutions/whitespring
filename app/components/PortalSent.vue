<script setup lang="ts">
// What this account already sent for the team's asks, with its receipt: look at it, or take it back while the team has
// not looked (client-portal B16). What still waits is in «Et toca a tu».
import type { PortalAsk } from '~/utils/portal-asks'

const props = defineProps<{ projectId: string }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const { data: asks, refresh, error } = await useRead<PortalAsk[]>(() => `/api/v1/portal/projects/${props.projectId}/asks`, { default: () => [] })

const sent = computed(() => asks.value.filter(a => a.answer))
const openId = ref<string>()
const opened = computed(() => asks.value.find(a => a.id === openId.value))
async function changed() {
  await refresh()
  emit('changed')
}
</script>

<template>
  <LoadError v-if="error" compact @retry="refresh()" />
  <section v-else-if="sent.length" class="card bg-base-100" aria-labelledby="h-sent">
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
  <PortalAnswerDialog v-if="opened" :key="opened.id" :ask="opened" @close="openId = undefined" @changed="changed" />
</template>

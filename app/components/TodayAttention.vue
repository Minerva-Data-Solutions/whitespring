<script setup lang="ts">
// «Necessita atenció» on Today (v0.31.0): what waits on me, in the server's order (proposals and new requests, then
// blocked work; v0.30.0: my projects off track first, at risk with the proposals). On a phone the first two and «Show N
// more: …» saying what is folded; on a wide screen the first six. Projects at risk beyond the five go to the portfolio.
import type { TodayAttention } from '~/utils/today'
const props = defineProps<{ items: TodayAttention[], total: number, atRisk?: number }>()
const { t } = useI18n()
const { sheetLink } = useTaskSheet()
const wide = ref(true)
let mq: MediaQueryList | undefined
const onWidth = () => { wide.value = !!mq?.matches }
onMounted(() => { mq = window.matchMedia('(min-width: 640px)'); onWidth(); mq.addEventListener('change', onWidth) })
onBeforeUnmount(() => mq?.removeEventListener('change', onWidth))
const open = ref(false)
const limit = computed(() => (wide.value ? 6 : 2))
const shown = computed(() => (open.value ? props.items : props.items.slice(0, limit.value)))
const rest = computed(() => props.items.slice(limit.value))
const restLabel = computed(() => {
  const by = new Map<string, number>()
  for (const x of rest.value) by.set(x.kind, (by.get(x.kind) ?? 0) + 1)
  return [...by].map(([k, n]) => t(`today.att.kindCount.${k}`, { n }, n)).join(', ')
})
const icon = { project_health: 'projects', proposal: 'proposal', request: 'inbox', blocked: 'warn' } as const
const link = (x: TodayAttention) => (x.kind === 'project_health' ? `/projects/${x.id}?tab=summary` : x.kind === 'proposal' ? `/proposals/${x.id}` : x.kind === 'request' ? `/requests/${x.id}` : sheetLink(x.id))
// A project's line says its level in words (high = off track) and its most serious signal; never amounts.
const why = (x: TodayAttention) => (x.kind === 'project_health'
  ? [t(`health.level.${x.severity === 'high' ? 'off_track' : 'at_risk'}`), x.signal ? t(`health.signal.${x.signal}`) : null].filter(Boolean).join(' · ')
  : [t(`today.att.why.${x.kind}`), x.projectName].filter(Boolean).join(' · '))
const shownAtRisk = computed(() => props.items.filter(x => x.kind === 'project_health').length)
async function toggle() {
  const first = rest.value[0]?.id
  open.value = !open.value
  // Unfolded: the focus goes to the first item that was folded; folded: it stays on the button.
  if (open.value && first) { await nextTick(); document.querySelector<HTMLElement>(`[data-att="${first}"] a`)?.focus() }
}
</script>

<template>
  <section class="card today-card flex flex-col" aria-labelledby="h-att">
    <h2 id="h-att" tabindex="-1" class="font-bold outline-none focus-visible:outline-2">{{ t('today.att.title') }} <span v-if="total" class="num font-normal">· {{ total }}</span></h2>
    <p v-if="!items.length" class="text-sm muted mt-2">{{ t('today.att.none') }}</p>
    <ol v-else class="grid gap-1.5 mt-2.5">
      <li v-for="x in shown" :key="`${x.kind}-${x.id}`" :data-att="x.id" class="att-row" :class="`sev-${x.severity}`">
        <AppIcon :name="icon[x.kind]" :size="16" />
        <div class="min-w-0">
          <p class="font-semibold break-words">{{ x.title }}</p>
          <p class="text-xs">{{ why(x) }}</p>
        </div>
        <NuxtLink :to="link(x)" class="btn btn-sm" :aria-label="t(`today.att.actionOf.${x.kind}`, { title: x.title })">{{ t(`today.att.action.${x.kind}`) }}</NuxtLink>
      </li>
    </ol>
    <button v-if="rest.length" type="button" class="btn btn-sm mt-2 self-start h-auto py-1 text-left whitespace-normal" :aria-expanded="open" @click="toggle">
      {{ open ? t('today.att.less') : t('today.att.more', { n: rest.length, what: restLabel }) }}
    </button>
    <p v-if="(atRisk ?? 0) > shownAtRisk" class="text-xs muted mt-2">{{ t('today.att.atRiskBeyond', { n: (atRisk ?? 0) - shownAtRisk }, (atRisk ?? 0) - shownAtRisk) }}
      <NuxtLink :to="{ path: '/projects', query: { tab: 'portfolio', owner: 'me' } }" class="link">{{ t('today.att.allAtRisk') }}</NuxtLink>
    </p>
    <p v-if="total - (atRisk ?? 0) > items.length - shownAtRisk" class="text-xs muted mt-2">{{ t('today.att.beyond', { n: total - (atRisk ?? 0) - (items.length - shownAtRisk) }) }}
      <NuxtLink to="/proposals" class="link">{{ t('today.att.allProposals') }}</NuxtLink> · <NuxtLink :to="{ path: '/tasks', query: { involved: 'me', status: 'blocked', view: 'list' } }" class="link">{{ t('today.att.allBlocked') }}</NuxtLink>
    </p>
  </section>
</template>

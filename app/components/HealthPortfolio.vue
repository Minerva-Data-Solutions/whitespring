<script setup lang="ts">
// Projects → «Cartera» (v0.30.0, project-health OR-2): every open project the reader sees, worst first, from
// GET /projects/health (the server orders, filters and reads with the reader's permissions). The filters live in the
// address (`?tab=portfolio&level=…&owner=…`), so a link from Today or a notice opens the same list. The counts per level
// come from the server (every page, not only the loaded ones) and each one is a button that sets the level filter.
import type { HealthLevel, ProjectHealthView } from '~/composables/useHealth'
type Row = ProjectHealthView & { ownerName: string, clientId: string | null, clientName: string | null }
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { dated, progressPct } = useHealth()

const LEVELS: HealthLevel[] = ['off_track', 'at_risk', 'not_evaluable', 'on_track']
const str = (v: unknown) => (typeof v === 'string' ? v : '')
const level = computed({
  get: () => str(route.query.level),
  set: v => void router.replace({ query: { ...route.query, level: v || undefined } }),
})
const owner = computed({
  get: () => str(route.query.owner),
  set: v => void router.replace({ query: { ...route.query, owner: v || undefined } }),
})
const { data: people } = useFetch<{ id: string, name: string }[]>('/api/v1/users', { default: () => [] })

const items = ref<Row[]>([])
const next = ref<string | null>(null)
const totals = ref<{ counts: Record<HealthLevel, number>, total: number } | null>(null)
const loading = ref(true)
const failed = ref(false)
const query = computed(() => ({ level: level.value || undefined, ownerId: owner.value || undefined }))
let seq = 0
async function load(more = false) {
  const mine = ++seq
  loading.value = true
  failed.value = false
  try {
    const r = await $fetch<{ items: Row[], nextCursor: string | null, counts: Record<HealthLevel, number>, total: number }>('/api/v1/projects/health', { query: { ...query.value, limit: 50, cursor: more ? next.value ?? undefined : undefined } })
    if (mine !== seq) return
    items.value = more ? [...items.value, ...r.items] : r.items
    next.value = r.nextCursor
    totals.value = { counts: r.counts, total: r.total }
  }
  catch { if (mine === seq) failed.value = true }
  finally { if (mine === seq) loading.value = false }
}
// Read in the browser (with the session's cookie); the filters reload it.
onMounted(() => load())
watch(query, () => load())
// A level with no project is left out, unless it is the one chosen (so it can be unpressed).
const counts = computed(() => LEVELS.map(l => ({ level: l, n: totals.value?.counts[l] ?? 0 })).filter(c => c.n || level.value === c.level))
const pick = (l: HealthLevel) => { level.value = level.value === l ? '' : l }
/** «35 % de les hores estimades», with «i 2 tasques sense estimació» when some do not count. */
const unestimated = (p: NonNullable<Row['progress']>) => (p.unestimatedTasks ? t('health.portfolio.unestimatedN', { n: p.unestimatedTasks }, p.unestimatedTasks) : '')
const progressText = (p: Row['progress']) => (p ? [t('health.portfolio.progressOf', { pct: progressPct(p) }), unestimated(p)].filter(Boolean).join(' ') : t('health.portfolio.noProgress'))
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6" data-portfolio>
    <div class="flex flex-col gap-2 sm:gap-3">
      <div class="flex flex-wrap gap-2 sm:gap-3 items-center" role="search" :aria-label="t('health.portfolio.filters')">
        <select v-model="level" class="select select-sm w-full sm:w-auto" :aria-label="t('health.portfolio.level')">
          <option value="">{{ t('health.portfolio.level') }}: {{ t('health.portfolio.allLevels') }}</option>
          <option value="at_risk,off_track">{{ t('health.portfolio.atRiskOrWorse') }}</option>
          <option v-for="l in LEVELS" :key="l" :value="l">{{ t(`health.level.${l}`) }}</option>
        </select>
        <select v-model="owner" class="select select-sm w-full sm:w-auto" :aria-label="t('health.portfolio.owner')">
          <option value="">{{ t('health.portfolio.owner') }}: {{ t('health.portfolio.allOwners') }}</option>
          <option value="me">{{ t('health.portfolio.mine') }}</option>
          <option v-for="p in people" :key="p.id" :value="p.id">{{ p.name }}</option>
        </select>
      </div>
      <!-- Every page's counts (from the server): each one sets the level filter; pressed again, it clears it. -->
      <div v-if="counts.length" class="flex flex-wrap items-center gap-2" role="group" :aria-label="t('health.portfolio.countsLabel')">
        <button v-for="c in counts" :key="c.level" type="button" class="btn btn-sm gap-2 px-2 max-md:min-h-9" :class="{ 'bg-base-content! text-base-100!': level === c.level }" :aria-pressed="level === c.level" @click="pick(c.level)">
          <HealthBadge :level="c.level" /><span class="num font-semibold">{{ c.n }}</span>
        </button>
      </div>
      <p v-if="totals" class="text-meta muted" aria-live="polite">
        {{ t('health.portfolio.totalN', { n: totals.total }, totals.total) }}<template v-if="items.length < totals.total"> · {{ t('health.portfolio.shownOf', { shown: items.length, total: totals.total }) }}</template>
      </p>
    </div>
    <div class="card bg-base-100 overflow-x-auto">
      <LoadError v-if="failed" @retry="load()" />
      <div v-else-if="loading && !items.length" class="skeleton h-24 m-4" />
      <EmptyState v-else-if="!items.length" icon="projects" :title="t('health.portfolio.empty')" :text="t('health.portfolio.emptyText')" />
      <table v-else class="table">
        <thead>
          <tr>
            <th>{{ t('common.project') }}</th><th class="max-md:hidden">{{ t('health.portfolio.health') }}</th>
            <th class="max-md:hidden">{{ t('health.portfolio.reasons') }}</th><th class="max-md:hidden">{{ t('health.portfolio.progress') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in items" :key="r.projectId" :data-project="r.projectId">
            <td class="md:min-w-56 align-top">
              <NuxtLink :to="{ path: `/projects/${r.projectId}`, query: { tab: 'summary' } }" class="link link-hover font-semibold break-words">{{ r.name }}</NuxtLink>
              <div class="muted text-meta flex flex-wrap gap-x-2"><span>{{ r.clientName ?? t('projects.internal') }}</span><span aria-hidden="true">·</span><span>{{ r.ownerName }}</span></div>
              <!-- Phones: the same facts under the name; the main reason first and the others folded. -->
              <div class="md:hidden mt-1.5 flex flex-col gap-1.5 text-sm">
                <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <HealthBadge v-if="r.level" :level="r.level" />
                  <span v-if="r.since" class="text-meta muted">{{ dated('since', r.since) }}</span>
                </div>
                <HealthReasons :project-id="r.projectId" :level="r.level" :signals="r.signals" collapse />
                <p class="text-meta muted num">{{ `${t('health.portfolio.progress')}: ${progressText(r.progress)}` }}</p>
              </div>
            </td>
            <td class="max-md:hidden align-top whitespace-nowrap">
              <HealthBadge v-if="r.level" :level="r.level" />
              <div v-if="r.since" class="text-meta muted mt-1">{{ dated('since', r.since) }}</div>
            </td>
            <td class="max-md:hidden align-top min-w-64">
              <HealthReasons :project-id="r.projectId" :level="r.level" :signals="r.signals" />
            </td>
            <td class="max-md:hidden align-top">
              <template v-if="r.progress">
                <div class="num whitespace-nowrap">{{ t('health.portfolio.progressOf', { pct: progressPct(r.progress) }) }}</div>
                <div v-if="r.progress.unestimatedTasks" class="text-meta muted">{{ unestimated(r.progress) }}</div>
              </template>
              <span v-else class="muted">{{ t('health.portfolio.noProgress') }}</span>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-if="next" class="p-3 border-t border-base-300">
        <button type="button" class="btn btn-sm" :disabled="loading" @click="load(true)">{{ t('health.portfolio.loadMore') }}</button>
      </div>
    </div>
  </div>
</template>

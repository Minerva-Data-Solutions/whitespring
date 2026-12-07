<script setup lang="ts">
// Projects → «Cartera» (v0.30.0, project-health OR-2): every open project the reader sees, worst first, from
// GET /projects/health (the server orders, filters and reads with the reader's permissions). The filters live in the
// address (`?tab=portfolio&level=…&owner=…`), so a link from Today or a notice opens the same list.
import type { HealthLevel, ProjectHealthView } from '~/composables/useHealth'
type Row = ProjectHealthView & { ownerName: string, clientId: string | null, clientName: string | null }
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { reasons, dated, progressPct } = useHealth()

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
const loading = ref(true)
const failed = ref(false)
const query = computed(() => ({ level: level.value || undefined, ownerId: owner.value || undefined }))
let seq = 0
async function load(more = false) {
  const mine = ++seq
  loading.value = true
  failed.value = false
  try {
    const r = await $fetch<{ items: Row[], nextCursor: string | null }>('/api/v1/projects/health', { query: { ...query.value, limit: 50, cursor: more ? next.value ?? undefined : undefined } })
    if (mine !== seq) return
    items.value = more ? [...items.value, ...r.items] : r.items
    next.value = r.nextCursor
  }
  catch { if (mine === seq) failed.value = true }
  finally { if (mine === seq) loading.value = false }
}
// Read in the browser (with the session's cookie); the filters reload it.
onMounted(() => load())
watch(query, () => load())
const counts = computed(() => LEVELS.map(l => ({ level: l, n: items.value.filter(r => r.level === l).length })).filter(c => c.n))
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6" data-portfolio>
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
      <p v-if="counts.length" class="text-meta muted flex flex-wrap gap-x-3" aria-live="polite">
        <span v-for="c in counts" :key="c.level">{{ t(`health.level.${c.level}`) }}: <span class="num font-semibold">{{ c.n }}</span></span>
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
              <!-- Phones: the same facts under the name. -->
              <div class="md:hidden mt-1.5 flex flex-col gap-1 text-sm">
                <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <HealthBadge v-if="r.level" :level="r.level" />
                  <span v-if="r.since" class="text-meta muted">{{ dated('since', r.since) }}</span>
                </div>
                <p v-if="reasons(r.signals)">{{ reasons(r.signals) }}</p>
                <p class="muted num">{{ t('health.portfolio.progress') }}: {{ r.progress ? progressPct(r.progress) : t('health.portfolio.noProgress') }}</p>
              </div>
            </td>
            <td class="max-md:hidden align-top whitespace-nowrap">
              <HealthBadge v-if="r.level" :level="r.level" />
              <div v-if="r.since" class="text-meta muted mt-1">{{ dated('since', r.since) }}</div>
            </td>
            <td class="max-md:hidden align-top text-sm min-w-64">
              <template v-if="reasons(r.signals)">{{ reasons(r.signals) }}</template>
              <span v-else class="muted">{{ r.level === 'not_evaluable' ? t('health.portfolio.notEvaluableN', { n: r.notEvaluable }, r.notEvaluable) : t('health.portfolio.noReasons') }}</span>
            </td>
            <td class="max-md:hidden align-top num whitespace-nowrap">
              <template v-if="r.progress">{{ progressPct(r.progress) }}</template>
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

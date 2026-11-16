<script setup lang="ts">
// Agent proposals (agents-actius 01): what agents want to do outward, for the people who can approve it.
interface Row { id: string, title: string, status: string, required: ('publish' | 'finance' | 'automation')[], projectId: string | null, projectName: string | null, proposedByName: string, steps: number, expiresAt: string, createdAt: string }
const { t } = useI18n()
const tz = useTz()
useHead({ title: t('proposals.title') })
const filter = usePersistedRef('proposals.filter', 'to_approve')
const { data: rows } = await useFetch<Row[]>('/api/v1/proposals', { query: computed(() => (filter.value === 'all' ? {} : { mine: filter.value })), default: () => [] })
const when = (iso: string) => { const z = toZoned(iso, tz.value); return `${z.date} ${hhmm(z.minutes)}` }
</script>

<template>
  <div class="flex flex-col gap-4">
    <h1 class="text-2xl font-semibold">{{ t('proposals.title') }}</h1>
    <p class="text-sm opacity-70">{{ t('proposals.help') }}</p>
    <div>
      <select v-model="filter" class="select select-sm w-auto" :aria-label="t('common.status')">
        <option v-for="f in ['to_approve', 'proposed', 'all']" :key="f" :value="f">{{ t(`proposals.filter.${f}`) }}</option>
      </select>
    </div>
    <div class="card bg-base-100 border border-base-300 overflow-x-auto">
      <table class="table table-sm">
        <thead><tr><th>{{ t('proposals.title') }}</th><th>{{ t('common.project') }}</th><th>{{ t('proposals.proposedBy') }}</th><th>{{ t('common.status') }}</th><th>{{ t('proposals.created') }}</th></tr></thead>
        <tbody>
          <tr v-if="!rows.length"><td colspan="5" class="opacity-70">{{ t('proposals.empty') }}</td></tr>
          <tr v-for="r in rows" :key="r.id">
            <td class="min-w-48">
              <NuxtLink :to="`/proposals/${r.id}`" class="link link-hover font-medium">{{ r.title }}</NuxtLink>
              <span class="block text-xs opacity-70">{{ t('proposals.steps', { n: r.steps }) }} · {{ r.required.map(x => t(`proposals.required.${x}`)).join(', ') }}</span>
            </td>
            <td>
              <NuxtLink v-if="r.projectId" :to="`/projects/${r.projectId}`" class="link link-hover">{{ r.projectName }}</NuxtLink>
              <span v-else class="opacity-70">—</span>
            </td>
            <td>{{ r.proposedByName }}</td>
            <td><ProposalStatus :status="r.status" /></td>
            <td class="whitespace-nowrap">{{ when(r.createdAt) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

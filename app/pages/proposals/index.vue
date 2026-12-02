<script setup lang="ts">
// Agent proposals (agents-actius 01): what agents want to do outward, for the people who can approve it.
interface Row { id: string, title: string, status: string, required: ('publish' | 'finance' | 'automation' | 'accounting')[], projectId: string | null, projectName: string | null, proposedByName: string, steps: number, expiresAt: string, createdAt: string }
const { t } = useI18n()
useHead({ title: t('proposals.title') })
const filter = usePersistedRef('proposals.filter', 'to_approve')
// A link with `?filter=` (Today's «all proposals») opens exactly that set.
const askedFilter = useRoute().query.filter
useLinkFilters(() => { if (askedFilter === 'to_approve' || askedFilter === 'proposed' || askedFilter === 'all') filter.value = askedFilter })
const { data: rows, refresh, error } = await useFetch<Row[]>('/api/v1/proposals', { query: computed(() => (filter.value === 'all' ? {} : { mine: filter.value })), default: () => [] })
const { when } = useFormat()
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('proposals.title')" :subtitle="t('proposals.help')" />
    <div>
      <select v-model="filter" class="select select-sm w-auto" :aria-label="t('common.status')">
        <option v-for="f in ['to_approve', 'proposed', 'all']" :key="f" :value="f">{{ t(`proposals.filter.${f}`) }}</option>
      </select>
    </div>
    <div class="card bg-base-100 overflow-x-auto">
      <LoadError v-if="error" @retry="refresh()" />
      <EmptyState v-else-if="!rows.length" icon="proposal" :title="t('proposals.empty')" :text="t('proposals.emptyText')" />
      <table v-else class="table">
        <thead><tr><th>{{ t('proposals.title') }}</th><th>{{ t('common.project') }}</th><th>{{ t('proposals.proposedBy') }}</th><th>{{ t('common.status') }}</th><th>{{ t('proposals.created') }}</th></tr></thead>
        <tbody>
          <tr v-for="r in rows" :key="r.id">
            <td class="min-w-48">
              <NuxtLink :to="`/proposals/${r.id}`" class="link link-hover font-semibold">{{ r.title }}</NuxtLink>
              <span class="block text-meta muted">{{ t('proposals.steps', { n: r.steps }) }} · {{ r.required.map(x => t(`proposals.required.${x}`)).join(', ') }}</span>
            </td>
            <td>
              <NuxtLink v-if="r.projectId" :to="`/projects/${r.projectId}`" class="link link-hover">{{ r.projectName }}</NuxtLink>
              <span v-else class="muted">—</span>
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

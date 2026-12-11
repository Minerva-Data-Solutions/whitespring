<script setup lang="ts">
import type { QuoteStatus } from '~/utils/documents'
// Where a project comes from (v0.37.0, offer-to-project 06): the offer it was won from, its client, its service (named
// only for whoever sees the template) and, with the accounting flag, the quotes. Renders nothing for a project made by
// hand.
interface Origin {
  projectId: string, needsPreparation: boolean
  offer: { id: string, name: string, status: string } | null
  client: { id: string, name: string } | null
  service: { id: string, name: string | null } | null
  quotes?: { id: string, number: string | null, revision: number, status: QuoteStatus, netTotal: string, total: string | null, currency: string }[]
}
const props = defineProps<{ projectId: string }>()
const { t, locale } = useI18n()
const { data, error, refresh } = await useFetch<Origin>(`/api/v1/projects/${props.projectId}/origin` as string)
const shown = computed(() => !!data.value && (!!data.value.offer || !!data.value.service))
</script>

<template>
  <section v-if="error" class="card bg-base-100"><LoadError @retry="refresh()" /></section>
  <section v-else-if="shown && data" class="card bg-base-100" aria-labelledby="h-origin">
    <div class="card-body gap-3">
      <h2 id="h-origin" class="card-title">{{ t('projectChain.origin') }}</h2>
      <dl class="grid sm:grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <template v-if="data.offer"><dt class="muted">{{ t('projectChain.offer') }}</dt><dd>
          <NuxtLink v-if="data.client" :to="`/clients/${data.client.id}`" class="link">{{ data.offer.name }}</NuxtLink><span v-else>{{ data.offer.name }}</span>
          · {{ t(`planned.status.${data.offer.status}`) }}
        </dd></template>
        <template v-if="data.client"><dt class="muted">{{ t('projectChain.client') }}</dt><dd>{{ data.client.name }}</dd></template>
        <template v-if="data.service"><dt class="muted">{{ t('offer.service') }}</dt><dd>
          <NuxtLink v-if="data.service.name" :to="`/projects/templates/${data.service.id}`" class="link">{{ data.service.name }}</NuxtLink><span v-else class="muted">{{ t('offer.serviceHidden') }}</span>
        </dd></template>
        <template v-if="data.quotes?.length"><dt class="muted">{{ t('projectChain.quotes') }}</dt><dd class="flex flex-wrap gap-x-4 gap-y-1">
          <span v-for="q in data.quotes" :key="q.id" class="inline-flex items-center gap-2">
            <NuxtLink :to="`/accounting/quotes/${q.id}`" class="link">{{ q.number ? `${q.number}${q.revision > 1 ? ` · v${q.revision}` : ''}` : t('accounting.quotes.draftTitle') }}</NuxtLink>
            <QuoteStatusBadge :status="q.status" :expired="false" small /><span class="num">{{ formatMoney(q.netTotal, q.currency, locale) }}</span>
          </span>
        </dd></template>
      </dl>
    </div>
  </section>
</template>

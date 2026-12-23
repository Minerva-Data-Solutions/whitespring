<script setup lang="ts">
// «Prepara el projecte» from an offer (v0.37.0, offer-to-project OR-7): opened by the «Guanyada» dialog with the area,
// owner, start date and (optionally) the sent quote to accept. The chain previews through the offer (`plan`: its own
// service, even one this person cannot see, as winning does), and «Crea el projecte» wins the offer with the edited structure in one step
// (`win` with `template`, all or nothing), then opens the new project.
import type { PlanAnswer, PlanBody } from '~/components/PrepareChain.vue'

interface Offer { id: string, name: string, status: 'idea' | 'sent' | 'won' | 'lost', currency: string, version: number, templateId: string | null, templateName: string | null, projectId: string | null }
const { t } = useI18n()
const route = useRoute()
const toasts = useToasts()
const id = String(route.params.id)
const q = (k: string) => (typeof route.query[k] === 'string' ? route.query[k] as string : '')
const clientId = q('client'), areaId = q('area'), ownerId = q('owner'), start = q('start')
const quoteId = q('quote'), quoteVersion = Number(q('quoteVersion'))
const back = computed(() => (clientId ? `/clients/${clientId}` : '/clients'))

const [{ data: offers, error, refresh }, { data: client }] = await Promise.all([
  useRead<Offer[]>(`/api/v1/clients/${clientId}/planned-projects`, { default: () => [], immediate: !!clientId }),
  useRead<{ name: string }>(`/api/v1/clients/${clientId}`, { immediate: !!clientId }),
])
const offer = computed(() => offers.value.find(o => o.id === id) ?? null)
const open = computed(() => !!offer.value && (offer.value.status === 'idea' || offer.value.status === 'sent'))
useHead({ title: () => t('prepare.title') })

function preview(body: PlanBody & { preview: true }) {
  const o = offer.value!
  const { preview: _, ...edits } = body
  return $fetch<PlanAnswer>(`/api/v1/planned-projects/${o.id}/plan` as string, { method: 'POST', body: { areaId, ...edits } })
}
async function create(body: PlanBody, key: string) {
  const o = offer.value!
  const won = await $fetch<{ projectId: string | null }>(`/api/v1/planned-projects/${o.id}/win` as string, {
    method: 'POST', headers: { 'Idempotency-Key': key },
    body: {
      version: o.version, areaId, ...(ownerId ? { ownerId } : {}), startDate: body.startDate,
      template: { id: o.templateId, ...body },
      ...(quoteId && quoteVersion ? { acceptQuote: { id: quoteId, version: quoteVersion } } : {}),
    },
  })
  toasts.success(t('prepare.created'))
  await navigateTo(won.projectId ? `/projects/${won.projectId}` : back.value)
}
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('prepare.title')" :back="{ to: back, label: client?.name ?? t('prepare.backToClient') }">
      <div v-if="offer" class="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
        <span>{{ t('prepare.offer', { name: offer.name }) }}</span>
        <span v-if="offer.templateName" class="badge badge-sm badge-outline">{{ offer.templateName }}</span>
      </div>
    </PageHeader>
    <LoadError v-if="error" @retry="refresh()" />
    <div v-else-if="!clientId || !areaId || !offer" role="alert" class="card bg-base-100"><div class="card-body gap-2">
      <p class="font-bold">{{ t('prepare.offerMissing') }}</p>
      <NuxtLink :to="back" class="link w-fit">{{ t('prepare.backToClient') }}</NuxtLink>
    </div></div>
    <div v-else-if="!open || !offer.templateId" role="alert" class="card bg-base-100"><div class="card-body gap-2">
      <p class="font-bold">{{ !open ? t('prepare.offerClosed') : t('prepare.offerNoService') }}</p>
      <NuxtLink v-if="offer.projectId" :to="`/projects/${offer.projectId}`" class="link w-fit">{{ t('prepare.openProject') }}</NuxtLink>
      <NuxtLink :to="back" class="link w-fit">{{ t('prepare.backToClient') }}</NuxtLink>
    </div></div>
    <PrepareChain v-else :initial-start="start || null" start-required :preview="preview" :create="create" />
  </div>
</template>

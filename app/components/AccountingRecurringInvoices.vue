<script setup lang="ts">
import { recurringPath, recurringStatus, type RecurringEntity, type RecurringInvoice } from '~/utils/recurring-invoices'

const { t } = useI18n()
const { money, day } = useFormat()
const route = useRoute()
const selected = computed(() => typeof route.query.recurringId === 'string' ? route.query.recurringId : '')
const adding = ref(false)
const justCreated = ref('')
const heading = ref<HTMLHeadingElement>()
const addButton = ref<HTMLButtonElement>()
const empty = () => ({ clientId: '', legalEntityId: '', status: '' })
const filters = ref(empty())
useAddressFilters(filters, empty)
const offset = ref(0)
const limit = 20
watch(filters, () => { offset.value = 0 }, { deep: true })
const query = computed(() => ({
  ...Object.fromEntries(Object.entries(filters.value).filter(([, value]) => value)),
  limit, offset: offset.value,
}))
const companies = useFetch<RecurringEntity[]>('/api/v1/legal-entities', { default: () => [] })
const { data: entities, error: entitiesError, refresh: reloadEntities } = companies
const active = computed(() => entities.value.filter(e => e.active))
const contracts = useFetch<{ items: RecurringInvoice[], total: number }>('/api/v1/recurring-invoices', {
  query, default: () => ({ items: [], total: 0 }),
})
const { data: page, refresh, error, status } = contracts
const client = computed(() => {
  const row = page.value.items.find(r => r.clientId === filters.value.clientId)
  return row ? { name: row.clientName, id: row.clientId } : null
})
const filtered = computed(() => Object.values(filters.value).some(Boolean))
const hasNext = computed(() => offset.value + limit < page.value.total)
const noContracts = computed(() => !page.value.total && !filtered.value && status.value === 'success')
watch(selected, (id, previous) => {
  adding.value = false
  if (id !== justCreated.value) justCreated.value = ''
  if (!id && previous) {
    void refresh()
    void nextTick(() => heading.value?.focus())
  }
})
watch(page, p => { if (offset.value && offset.value >= p.total) offset.value = 0 })
function cancel() {
  adding.value = false
  void nextTick(() => addButton.value?.focus())
}
async function created(id: string) {
  justCreated.value = id
  await navigateTo(recurringPath(id))
}
function move(by: number) {
  offset.value += by
  heading.value?.focus()
}
await Promise.all([companies, contracts])
</script>

<template>
  <RecurringInvoiceDetail v-if="selected" :key="selected" :contract-id="selected" :created="selected === justCreated" />
  <section v-else class="card bg-base-100" aria-labelledby="recurring-invoices-title">
    <div class="card-body doc-list gap-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2 id="recurring-invoices-title" ref="heading" class="section-title scroll-mt-20" tabindex="-1">{{ adding ? t('recurringInvoices.new') : t('recurringInvoices.title') }}</h2>
        <button v-if="!adding && active.length && !entitiesError" ref="addButton" type="button" class="btn btn-sm btn-primary gap-2" @click="adding = true">
          <AppIcon name="plus" :size="16" />{{ t('recurringInvoices.new') }}
        </button>
      </div>
      <LoadError v-if="entitiesError" compact @retry="reloadEntities()" />
      <RecurringInvoiceCreate v-if="adding" :entities="active" :client-id="filters.clientId" :client="client" :entity-id="filters.legalEntityId" @cancel="cancel" @created="created" />
      <template v-else>
        <p v-if="!entitiesError && !active.length" class="text-sm muted">{{ t('recurringInvoices.noCompany') }} <NuxtLink to="/accounting/settings" class="link">{{ t('recurringInvoices.settings') }}</NuxtLink></p>
        <EmptyState v-if="noContracts" icon="refresh" :title="t('recurringInvoices.empty')" :text="t('recurringInvoices.emptyHelp')" />
        <template v-else>
          <div class="flex flex-wrap gap-3 items-end">
            <SearchPicker v-model="filters.clientId" source="clients" :label="t('common.client')" :any-label="t('accounting.invoices.anyClient')" :current="client" field-class="w-full @lg:w-60" />
            <label v-if="entities.length > 1" class="form-control w-full @lg:w-52">
              <span class="label">{{ t('accounting.entity') }}</span>
              <select v-model="filters.legalEntityId" class="select select-sm w-full">
                <option value="">{{ t('accounting.invoices.anyEntity') }}</option>
                <option v-for="e in entities" :key="e.id" :value="e.id">{{ e.name }}</option>
              </select>
            </label>
            <label class="form-control grow @lg:grow-0 @lg:w-44">
              <span class="label">{{ t('common.status') }}</span>
              <select v-model="filters.status" class="select select-sm w-full">
                <option value="">{{ t('accounting.invoices.anyStatus') }}</option>
                <option v-for="(_, state) in recurringStatus" :key="state" :value="state">{{ t(`recurringInvoices.state.${state}`) }}</option>
              </select>
            </label>
            <button v-if="filtered" type="button" class="btn btn-ghost btn-sm" @click="filters = empty()">{{ t('accounting.filters.clear') }}</button>
          </div>
          <LoadError v-if="error" compact @retry="refresh()" />
          <p v-else-if="!page.items.length" class="text-sm muted" role="status">{{ status === 'pending' ? t('accounting.filters.loading') : t('recurringInvoices.noMatch') }}</p>
          <div v-else :aria-busy="status === 'pending'">
            <div class="doc-row doc-row-head" aria-hidden="true">
              <span>{{ t('recurringInvoices.contract') }}</span><span>{{ t('common.status') }}</span>
              <span>{{ t('recurringInvoices.next') }}</span><span class="text-right">{{ t('recurringInvoices.amount') }}</span>
            </div>
            <ul class="rows text-sm">
              <li v-for="r in page.items" :key="r.id">
                <NuxtLink :to="recurringPath(r.id)" class="doc-row group rounded-field">
                  <div class="doc-row-id">
                    <div class="font-semibold group-hover:underline break-words">{{ r.clientName }}</div>
                    <div class="text-meta muted line-clamp-2 break-words">{{ r.description }}</div>
                    <div v-if="entities.length > 1" class="text-meta muted break-words">{{ r.entityName }}</div>
                  </div>
                  <div class="doc-row-state">
                    <span class="badge badge-sm status-pill" :class="recurringStatus[r.status]">{{ t(`recurringInvoices.state.${r.status}`) }}</span>
                    <span v-if="r.error" class="badge badge-sm status-pill pstatus-on_hold"><AppIcon name="warn" :size="13" />{{ t('recurringInvoices.review') }}</span>
                    <span v-else-if="r.extra" class="text-meta font-medium">{{ t('recurringInvoices.hasExtra') }}</span>
                  </div>
                  <div class="doc-row-dates text-meta">
                    <span v-if="r.nextOn && r.status === 'active'" class="font-semibold"><span class="@[52rem]:sr-only">{{ t('recurringInvoices.next') }} · </span>{{ day(r.nextOn) }}</span>
                    <span v-if="r.nextOn && r.status === 'active'" class="muted">{{ t(`recurringInvoices.mode.${r.nextMode ?? r.mode}`) }}</span>
                    <span v-else class="muted">{{ t(r.status === 'paused' ? 'recurringInvoices.suspended' : 'recurringInvoices.noMore') }}</span>
                  </div>
                  <div class="doc-row-amount">
                    <div class="num font-semibold">{{ money(r.amount, r.currency) }}</div>
                    <div class="text-meta muted">{{ t(`recurringInvoices.frequency.${r.unit}`, { n: r.every }, r.every) }}</div>
                  </div>
                </NuxtLink>
              </li>
            </ul>
            <div v-if="hasNext || offset" class="flex flex-wrap justify-between items-center gap-2 pt-3">
              <button type="button" class="btn btn-sm" :disabled="!offset" @click="move(-limit)">{{ t('common.previous') }}</button>
              <span class="text-meta num" role="status">{{ t('recurringInvoices.range', { start: offset + 1, end: offset + page.items.length, total: page.total }) }}</span>
              <button type="button" class="btn btn-sm" :disabled="!hasNext" @click="move(limit)">{{ t('common.next') }}</button>
            </div>
          </div>
        </template>
      </template>
    </div>
  </section>
</template>

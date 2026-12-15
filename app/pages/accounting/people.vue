<script setup lang="ts">
// Comptabilitat › Personal i socis (payroll-dividends): the company's payrolls and employees, and what it distributes
// to its partners. Only with the accounting flag; anyone else gets a 404, like the other accounting pages. With more
// than one company, a choice on top says whose they are (remembered per browser); every tab follows it.
import type { PeopleEntity } from '~/utils/payroll'

const { t } = useI18n()
const me = useMe()
useHead({ title: `${t('accounting.pages.people.title')} · ${t('accounting.title')}` })
if (!me.value?.canManageAccounting) throw createError({ statusCode: 404, statusMessage: 'not_found' })

const tabs = ['payrolls', 'distributions', 'employees', 'partners'] as const
const tab = usePageTab('accounting.peopleTab', tabs)

const { data: entities, refresh, error } = await useFetch<(PeopleEntity & { active: boolean })[]>('/api/v1/legal-entities', { default: () => [] })
const picked = usePersistedRef<string>('accounting.peopleEntity', '')
watchEffect(() => {
  if (entities.value.length && !entities.value.some(e => e.id === picked.value)) picked.value = (entities.value.find(e => e.active) ?? entities.value[0])!.id
})
const entity = computed(() => entities.value.find(e => e.id === picked.value) ?? null)
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('accounting.pages.people.title')" :subtitle="t('accounting.pages.people.subtitle')" />

    <div v-if="error" class="card bg-base-100"><div class="card-body"><LoadError compact @retry="refresh()" /></div></div>
    <div v-else-if="!entities.length" class="card bg-base-100">
      <EmptyState icon="building" :title="t('accounting.noEntityTitle')" :text="me?.role === 'admin' ? t('accounting.noEntityAdmin') : t('accounting.noEntity')" />
    </div>
    <template v-else-if="entity">
      <label v-if="entities.length > 1" class="form-control w-full sm:w-72"><span class="label">{{ t('accounting.entity') }}</span>
        <select v-model="picked" class="select select-sm w-full">
          <option v-for="e in entities" :key="e.id" :value="e.id">{{ e.name }}{{ e.active ? '' : ` (${t('accounting.archived')})` }}</option>
        </select>
      </label>

      <div v-more role="tablist" class="tabs tabs-border" :aria-label="t('accounting.pages.people.title')" @keydown="tabKeydown($event, tabs, tab, k => (tab = k))">
        <button v-for="k in tabs" :id="`people-tab-${k}`" :key="k" role="tab" class="tab" :class="{ 'tab-active': tab === k }" :aria-selected="tab === k" :aria-controls="`people-panel-${k}`" :tabindex="tab === k ? 0 : -1" @click="tab = k">
          {{ t(`accounting.tabs.${k}`) }}
        </button>
      </div>

      <div v-if="tab === 'payrolls'" id="people-panel-payrolls" role="tabpanel" aria-labelledby="people-tab-payrolls">
        <AccountingPayrolls :entity="entity" />
      </div>
      <div v-else-if="tab === 'distributions'" id="people-panel-distributions" role="tabpanel" aria-labelledby="people-tab-distributions">
        <AccountingDistributions :entity="entity" />
      </div>
      <div v-else-if="tab === 'employees'" id="people-panel-employees" role="tabpanel" aria-labelledby="people-tab-employees">
        <AccountingEmployees :entity-id="entity.id" />
      </div>
      <div v-else-if="tab === 'partners'" id="people-panel-partners" role="tabpanel" aria-labelledby="people-tab-partners">
        <AccountingPartners :entity-id="entity.id" />
      </div>
    </template>
  </div>
</template>

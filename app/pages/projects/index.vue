<script setup lang="ts">
import type { TemplateChoice } from '~/components/TemplatePicker.vue'

const { t } = useI18n()
useHead({ title: t('projects.title') })
const toasts = useToasts()
const me = useMe()
const statuses = ['draft', 'active', 'on_hold', 'completed', 'archived'] as const
const status = usePersistedRef<string>('projects.status', 'draft,active,on_hold')
const areaId = usePersistedRef('projects.area', '')
const q = usePersistedRef('projects.q', '')
const { data, refresh, error } = await useFetch('/api/v1/projects', { query: computed(() => ({ status: status.value || undefined, areaId: areaId.value || undefined, q: q.value || undefined })) })
const { data: areas } = await useFetch('/api/v1/areas')
const usableAreas = computed(() => (areas.value ?? []).filter(a => a.isMember && !a.archivedAt))
const { data: clients } = await useFetch('/api/v1/clients', { query: { status: 'active' } })

// «Projectes» and «Plantilles» (project-templates OR-5). `?tab=templates` opens the latter; `?template=<id>` opens the
// new-project form with that template chosen.
const route = useRoute()
const tabs = ['projects', 'templates'] as const
const tab = usePersistedRef<'projects' | 'templates'>('projects.tab', 'projects')
if (route.query.tab === 'templates' || route.query.tab === 'projects') tab.value = route.query.tab
const askedTemplate = typeof route.query.template === 'string' ? route.query.template : ''
if (askedTemplate) tab.value = 'projects'

const showNew = ref(!!askedTemplate)
const form = reactive({ name: '', areaId: '', clientId: '', dueDate: '', budgetHours: '', agreedAmount: '', contractType: 'fixed_price' as 'fixed_price' | 'hourly', incrementMinutes: 15 })
const choice = ref<TemplateChoice>({ templateId: askedTemplate, startDate: '', roles: {} })
let templateKey = newKey()
async function create() {
  if (choice.value.templateId) return createFromTemplate()
  try {
    const p = await $fetch<{ id: string }>('/api/v1/projects', {
      method: 'POST',
      body: {
        name: form.name, areaId: form.areaId, clientId: form.clientId || null, dueDate: form.dueDate || null,
        budgetMinutes: form.budgetHours ? Math.round(Number(form.budgetHours) * 60) : null,
        ...(me.value?.canViewFinance && form.agreedAmount && form.contractType === 'fixed_price' ? { agreedAmount: toApiAmount(form.agreedAmount) } : {}),
        contractType: form.contractType, ...(form.contractType === 'hourly' ? { billingIncrementMinutes: form.incrementMinutes } : {}),
      },
    })
    await navigateTo(`/projects/${p.id}`)
  }
  catch (e) { toasts.error(e) }
}
/** The whole project from the template, in one step on the server; a retry with the same key never duplicates it. */
async function createFromTemplate() {
  try {
    const r = await $fetch<{ project: { id: string } }>(`/api/v1/project-templates/${choice.value.templateId}/instantiate` as string, {
      method: 'POST', headers: { 'Idempotency-Key': templateKey },
      body: { name: form.name, areaId: form.areaId, clientId: form.clientId || null, startDate: choice.value.startDate || null, roles: choice.value.roles },
    })
    templateKey = newKey()
    await navigateTo(`/projects/${r.project.id}`)
  }
  catch (e) { toasts.error(e); templateKey = newKey() }
}
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('projects.title')">
      <template #actions>
        <a href="/api/v1/exports/projects.csv" class="btn btn-ghost btn-sm gap-2"><AppIcon name="download" :size="16" />{{ t('settings.csv') }}</a>
        <button class="btn btn-primary btn-sm gap-2" :aria-expanded="showNew" aria-controls="new-project" @click="showNew = tab === 'projects' ? !showNew : true; tab = 'projects'"><AppIcon name="plus" :size="16" />{{ t('projects.new') }}</button>
      </template>
    </PageHeader>
    <div v-more role="tablist" class="tabs tabs-border" @keydown="tabKeydown($event, tabs, tab, k => (tab = k))">
      <button v-for="k in tabs" :id="`projects-tab-${k}`" :key="k" role="tab" class="tab" :class="{ 'tab-active': tab === k }" :aria-selected="tab === k" :aria-controls="`projects-panel-${k}`" :tabindex="tab === k ? 0 : -1" @click="tab = k">
        {{ k === 'projects' ? t('projectTemplates.projectsTab') : t('projectTemplates.tab') }}
      </button>
    </div>
    <div v-if="tab === 'templates'" id="projects-panel-templates" role="tabpanel" aria-labelledby="projects-tab-templates">
      <TemplateList />
    </div>
    <div v-else id="projects-panel-projects" role="tabpanel" aria-labelledby="projects-tab-projects" class="flex flex-col gap-4 sm:gap-6">
      <form v-if="showNew" id="new-project" class="card raised bg-base-100" v-submit="create">
        <div class="card-body gap-5">
          <h2 class="card-title">{{ t('projects.new') }}</h2>
          <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <label class="form-control sm:col-span-2 lg:col-span-1"><span class="label">{{ t('common.name') }}</span><input v-model="form.name" required class="input input-sm w-full"></label>
            <label class="form-control"><span class="label">{{ t('common.area') }}</span>
              <select v-model="form.areaId" required class="select select-sm w-full">
                <option value="" disabled>—</option>
                <option v-for="a in usableAreas" :key="a.id" :value="a.id">{{ a.kind === 'personal' ? t('settings.personal') : a.name }}</option>
              </select>
            </label>
            <label class="form-control"><span class="label">{{ t('common.client') }}</span>
              <select v-model="form.clientId" class="select select-sm w-full">
                <option value="">{{ t('projects.noClient') }}</option>
                <option v-for="c in clients" :key="c.id" :value="c.id">{{ c.name }}</option>
              </select>
            </label>
            <TemplatePicker v-model="choice" id-prefix="new-project" :area-id="form.areaId" :name="form.name" :client-id="form.clientId" />
            <template v-if="!choice.templateId">
              <label class="form-control"><span class="label">{{ t('common.dueDate') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.dueDate" type="date" class="input input-sm w-full"></label>
              <label class="form-control"><span class="label">{{ t('projects.budgetHours') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.budgetHours" type="number" min="0" step="0.25" class="input input-sm w-full"></label>
              <label class="form-control"><span class="label">{{ t('hourly.contractType') }}</span>
                <select v-model="form.contractType" class="select select-sm w-full">
                  <option value="fixed_price">{{ t('hourly.fixed_price') }}</option>
                  <option value="hourly">{{ t('hourly.hourly') }}</option>
                </select>
              </label>
              <label v-if="form.contractType === 'hourly'" class="form-control"><span class="label">{{ t('hourly.rounding') }}</span>
                <select v-model.number="form.incrementMinutes" class="select select-sm w-full">
                  <option v-for="m in [1, 6, 15, 30]" :key="m" :value="m">{{ t('hourly.roundTo', { n: m }, m) }}</option>
                </select>
              </label>
              <label v-if="me?.canViewFinance && form.contractType === 'fixed_price'" class="form-control"><span class="label">{{ t('projects.agreedAmount') }}</span><input v-model="form.agreedAmount" inputmode="decimal" :pattern="AMOUNT_PATTERN" class="input input-sm w-full"></label>
            </template>
          </div>
          <div class="flex gap-2">
            <button class="btn btn-primary btn-sm">{{ t('common.create') }}</button>
            <button type="button" class="btn btn-ghost btn-sm" @click="showNew = false">{{ t('common.cancel') }}</button>
          </div>
        </div>
      </form>
      <div class="flex flex-wrap gap-3 items-center">
        <label class="input input-sm w-full sm:w-72"><AppIcon name="search" :size="16" /><span class="sr-only">{{ t('common.search') }}</span><input v-model="q" type="search" :placeholder="t('common.search')"></label>
        <select v-model="areaId" class="select select-sm w-auto" :aria-label="t('common.area')">
          <option value="">{{ t('common.area') }}: {{ t('common.all') }}</option>
          <option v-for="a in areas?.filter(x => x.isMember)" :key="a.id" :value="a.id">{{ a.kind === 'personal' ? t('settings.personal') : a.name }}</option>
        </select>
        <select v-model="status" class="select select-sm w-auto" :aria-label="t('common.status')">
          <option value="draft,active,on_hold">{{ t('projects.status.active') }} / {{ t('projects.status.on_hold') }}</option>
          <option value="">{{ t('common.all') }}</option>
          <option v-for="s in statuses" :key="s" :value="s">{{ t(`projects.status.${s}`) }}</option>
        </select>
      </div>
      <div class="card bg-base-100 overflow-x-auto">
        <LoadError v-if="error" @retry="refresh()" />
        <EmptyState v-else-if="!data?.length" icon="projects" :title="t('projects.emptyTitle')" :text="t('projects.emptyText')" />
        <table v-else class="table">
          <thead><tr><th>{{ t('common.project') }}</th><th class="max-md:hidden">{{ t('common.area') }}</th><th>{{ t('common.status') }}</th><th class="max-sm:hidden">{{ t('common.dueDate') }}</th><th class="text-right max-md:hidden">{{ t('projects.budgetHours') }}</th></tr></thead>
          <tbody>
            <tr v-for="p in data" :key="p.id">
              <td class="md:min-w-56">
                <NuxtLink :to="`/projects/${p.id}`" class="link link-hover font-semibold">{{ p.name }}</NuxtLink>
                <div class="muted text-meta flex flex-wrap gap-x-2"><span>{{ p.clientName ?? t('projects.internal') }}</span><DueDate v-if="p.dueDate" class="sm:hidden" :date="p.dueDate" :closed="p.status === 'completed' || p.status === 'archived'" /></div>
              </td>
              <td class="whitespace-nowrap max-md:hidden">{{ p.areaKind === 'personal' ? t('settings.personal') : p.areaName }}</td>
              <td><ProjectStatusBadge :status="p.status" /></td>
              <td class="max-sm:hidden"><DueDate :date="p.dueDate" :closed="p.status === 'completed' || p.status === 'archived'" /></td>
              <td class="text-right num whitespace-nowrap max-md:hidden" :class="{ muted: p.budget?.budgetMinutes == null }">{{ p.budget?.budgetMinutes != null ? formatDuration(p.budget.budgetMinutes * 60) : t('common.unknown') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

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
// The address names the tab (`?tab=`), like the project page: «back»/«forward» return to it; without one, the tab
// used last, and the address is completed in place.
const route = useRoute()
const router = useRouter()
type Tab = 'projects' | 'portfolio' | 'templates'
const tabs = ['projects', 'portfolio', 'templates'] as const
const remembered = usePersistedRef<Tab>('projects.tab', 'projects')
const named = computed<Tab | null>(() => (typeof route.query.template === 'string' && route.query.template ? 'projects' : (tabs as readonly string[]).includes(route.query.tab as string) ? route.query.tab as Tab : null))
const tab = computed<Tab>({
  get: () => named.value ?? remembered.value,
  set: (v) => { if (v !== tab.value) void router.push({ query: { tab: v } }) },
})
const settle = () => {
  if (named.value) remembered.value = named.value
  else if (route.path === '/projects') void router.replace({ query: { ...route.query, tab: tab.value } })
}
onMounted(() => nextTick(settle))
watch(named, () => { if (import.meta.client) settle() })
const askedTemplate = typeof route.query.template === 'string' ? route.query.template : ''

const showNew = ref(!!askedTemplate)
const form = reactive({ name: '', areaId: '', clientId: '', dueDate: '', budgetHours: '', agreedAmount: '', contractType: 'fixed_price' as 'fixed_price' | 'hourly', incrementMinutes: 15 })
const choice = ref<TemplateChoice>({ templateId: askedTemplate, startDate: '', roles: {} })
let templateKey = newKey()
// A half-filled new project is not thrown away by leaving the page (or Cancel·la) without asking; creating it is not leaving.
const created = ref(false)
// Compared with a copy of the form as it opened (every field; a template chosen from the address is part of the copy).
const snapshot = () => JSON.stringify({ form, choice: choice.value })
const newInitial = ref(snapshot())
watch(() => route.query.template, () => nextTick(() => { newInitial.value = snapshot() }))
const newDirty = computed(() => showNew.value && !created.value && snapshot() !== newInitial.value)
const discard = useDiscard()
onBeforeRouteLeave(() => discard(newDirty.value))
const onUnload = (e: BeforeUnloadEvent) => { if (newDirty.value) e.preventDefault() }
onMounted(() => window.addEventListener('beforeunload', onUnload))
onBeforeUnmount(() => window.removeEventListener('beforeunload', onUnload))
async function cancelNew() { if (await discard(newDirty.value)) showNew.value = false }
// Opening the form puts the focus on «Nom»; closing it returns it to «Nou projecte».
watch(showNew, (open) => { if (import.meta.client) nextTick(() => document.getElementById(open ? 'new-project-name' : 'new-project-open')?.focus()) })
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
    created.value = true
    await navigateTo(`/projects/${p.id}`)
  }
  catch (e) { toasts.error(e) }
}
/** The whole project from the template, in one step on the server; a retry with the same key never duplicates it. */
const showNewTemplate = ref(false)
// «Crea un projecte» on a template links here with `?template=<id>`: the form opens with it chosen, also when already on this page.
watch(() => route.query.template, (v) => {
  if (typeof v !== 'string' || !v) return
  showNew.value = true
  choice.value = { ...choice.value, templateId: v }
  nextTick(() => document.getElementById('new-project')?.scrollIntoView({ block: 'nearest' }))
})
// Hours as people say them («12 h», «3 h 30 min»): whole minutes of closed time.
const hours = (seconds: number) => formatMinutes(Math.round(seconds / 60))
const pctOf = (x: number) => `${Math.round(x * 100)} %`
async function createFromTemplate() {
  try {
    const r = await $fetch<{ project: { id: string } }>(`/api/v1/project-templates/${choice.value.templateId}/instantiate` as string, {
      method: 'POST', headers: { 'Idempotency-Key': templateKey },
      body: { name: form.name, areaId: form.areaId, clientId: form.clientId || null, startDate: choice.value.startDate || null, roles: choice.value.roles },
    })
    templateKey = newKey()
    created.value = true
    await navigateTo(`/projects/${r.project.id}`)
  }
  catch (e) { toasts.error(e); templateKey = newKey() }
}
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('projects.title')">
      <!-- The actions follow the tab: projects or templates, never the other's. -->
      <template #actions>
        <template v-if="tab === 'projects'">
          <a href="/api/v1/exports/projects.csv" class="btn btn-ghost btn-sm gap-2" :title="t('projectView.exportCsv')"><AppIcon name="download" :size="16" />{{ t('settings.csv') }}</a>
          <button id="new-project-open" class="btn btn-primary btn-sm gap-2" :aria-expanded="showNew" aria-controls="new-project" @click="showNew ? cancelNew() : (showNew = true)"><AppIcon name="plus" :size="16" />{{ t('projects.new') }}</button>
        </template>
        <button v-else-if="tab === 'templates'" id="new-template-open" class="btn btn-primary btn-sm gap-2" :aria-expanded="showNewTemplate" aria-controls="new-template" @click="showNewTemplate = !showNewTemplate"><AppIcon name="plus" :size="16" />{{ t('projectTemplates.new') }}</button>
      </template>
    </PageHeader>
    <div v-more role="tablist" class="tabs tabs-border" @keydown="tabKeydown($event, tabs, tab, k => (tab = k))">
      <button v-for="k in tabs" :id="`projects-tab-${k}`" :key="k" role="tab" class="tab" :class="{ 'tab-active': tab === k }" :aria-selected="tab === k" :aria-controls="`projects-panel-${k}`" :tabindex="tab === k ? 0 : -1" @click="tab = k">
        {{ k === 'projects' ? t('projectTemplates.projectsTab') : k === 'portfolio' ? t('health.portfolio.tab') : t('projectTemplates.tab') }}
      </button>
    </div>
    <div v-if="tab === 'templates'" id="projects-panel-templates" role="tabpanel" aria-labelledby="projects-tab-templates">
      <TemplateList v-model:show-new="showNewTemplate" />
    </div>
    <div v-else-if="tab === 'portfolio'" id="projects-panel-portfolio" role="tabpanel" aria-labelledby="projects-tab-portfolio">
      <HealthPortfolio />
    </div>
    <div v-else id="projects-panel-projects" role="tabpanel" aria-labelledby="projects-tab-projects" class="flex flex-col gap-4 sm:gap-6">
      <form v-if="showNew" id="new-project" class="card raised bg-base-100" v-submit="create">
        <div class="card-body gap-5">
          <h2 class="card-title">{{ t('projects.new') }}</h2>
          <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <label class="form-control sm:col-span-2 lg:col-span-1"><span class="label">{{ t('common.name') }}</span><input id="new-project-name" v-model="form.name" required class="input input-sm w-full"></label>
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
            <button type="button" class="btn btn-ghost btn-sm" @click="cancelNew">{{ t('common.cancel') }}</button>
          </div>
        </div>
      </form>
      <div class="flex flex-wrap gap-2 sm:gap-3 items-center" role="search" :aria-label="t('projects.title')">
        <label class="input input-sm w-full sm:w-72"><AppIcon name="search" :size="16" /><span class="sr-only">{{ t('common.search') }}</span><input v-model="q" type="search" :placeholder="t('common.search')"></label>
        <select v-model="areaId" class="select select-sm w-full sm:w-auto" :aria-label="t('common.area')">
          <option value="">{{ t('common.area') }}: {{ t('common.all') }}</option>
          <option v-for="a in areas?.filter(x => x.isMember)" :key="a.id" :value="a.id">{{ a.kind === 'personal' ? t('settings.personal') : a.name }}</option>
        </select>
        <select v-model="status" class="select select-sm w-full sm:w-auto" :aria-label="t('common.status')">
          <option value="draft,active,on_hold">{{ t('projectView.statusOpen') }}</option>
          <option value="">{{ t('common.all') }}</option>
          <option v-for="s in statuses" :key="s" :value="s">{{ t(`projects.status.${s}`) }}</option>
        </select>
      </div>
      <!-- A table that does not fit (large text, narrow window) scrolls inside its card, never the page. -->
      <div class="card bg-base-100 overflow-x-auto">
        <LoadError v-if="error" @retry="refresh()" />
        <EmptyState v-else-if="!data?.length" icon="projects" :title="t('projects.emptyTitle')" :text="t('projects.emptyText')" />
        <!-- Each project with what it needs at a glance (owner, hours against budget, open and blocked work), computed by
             the API. Phones keep the same facts under the name instead of dropping them. -->
        <table v-else class="table">
          <thead>
            <tr>
              <th>{{ t('common.project') }}</th><th class="max-md:hidden">{{ t('projectView.owner') }}</th><th class="max-md:hidden">{{ t('common.status') }}</th>
              <th class="max-md:hidden">{{ t('common.dueDate') }}</th><th class="max-md:hidden">{{ t('projectView.tracking') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in data" :key="p.id">
              <td class="md:min-w-56 align-top">
                <NuxtLink :to="`/projects/${p.id}`" class="link link-hover font-semibold break-words">{{ p.name }}</NuxtLink>
                <div class="muted text-meta flex flex-wrap gap-x-2"><span>{{ p.clientName ?? t('projects.internal') }}</span><span aria-hidden="true">·</span><span>{{ p.areaKind === 'personal' ? t('settings.personal') : p.areaName }}</span></div>
                <div class="md:hidden mt-1.5 flex flex-col gap-1 text-sm">
                  <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <ProjectStatusBadge :status="p.status" />
                    <HealthBadge v-if="p.healthLevel" :level="p.healthLevel" :label="t('health.portfolio.health')" />
                    <span>{{ p.ownerName }}</span>
                    <DueDate v-if="p.dueDate" :date="p.dueDate" :closed="p.status === 'completed' || p.status === 'archived'" />
                  </div>
                  <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span class="num">{{ p.budget?.budgetMinutes != null ? t('projectView.hoursOf', { closed: hours(p.tracking.closedSeconds), budget: formatMinutes(p.budget.budgetMinutes) }) : t('projectView.hoursNoBudget', { closed: hours(p.tracking.closedSeconds) }) }}</span>
                    <span v-if="p.tracking.consumption != null" class="num" :class="{ 'font-bold text-[var(--late)]': p.tracking.consumption > 1 }">({{ pctOf(p.tracking.consumption) }})</span>
                    <span class="muted">· {{ t('projectView.openTasksN', { n: p.tracking.openTasks }, p.tracking.openTasks) }}</span>
                    <span v-if="p.tracking.blockedTasks" class="badge badge-sm badge-error">{{ t('projectView.blockedN', { n: p.tracking.blockedTasks }, p.tracking.blockedTasks) }}</span>
                  </div>
                </div>
              </td>
              <td class="max-md:hidden align-top whitespace-nowrap">{{ p.ownerName }}</td>
              <td class="max-md:hidden align-top"><div class="flex flex-col items-start gap-1"><ProjectStatusBadge :status="p.status" /><HealthBadge v-if="p.healthLevel" :level="p.healthLevel" :label="t('health.portfolio.health')" /></div></td>
              <td class="max-md:hidden align-top"><DueDate :date="p.dueDate" :closed="p.status === 'completed' || p.status === 'archived'" /></td>
              <td class="max-md:hidden align-top min-w-52">
                <div class="flex items-center gap-2">
                  <span class="num whitespace-nowrap">{{ p.budget?.budgetMinutes != null ? t('projectView.hoursOf', { closed: hours(p.tracking.closedSeconds), budget: formatMinutes(p.budget.budgetMinutes) }) : t('projectView.hoursNoBudget', { closed: hours(p.tracking.closedSeconds) }) }}</span>
                  <span v-if="p.tracking.consumption != null" class="flex-1 min-w-12 max-w-24 h-2 rounded-full border border-base-300 bg-base-200 overflow-hidden" role="img" :aria-label="`${t('summary.consumption')}: ${pctOf(p.tracking.consumption)}`">
                    <span class="block h-full" :class="p.tracking.consumption > 1 ? 'bg-[var(--late)]' : 'bg-base-content'" :style="{ width: `${Math.min(100, Math.round(p.tracking.consumption * 100))}%` }" />
                  </span>
                  <span v-if="p.tracking.consumption != null && p.tracking.consumption > 1" class="inline-flex items-center gap-1 text-[var(--late)] font-bold text-meta whitespace-nowrap"><AppIcon name="warn" :size="14" />{{ pctOf(p.tracking.consumption) }}<span class="sr-only">: {{ t('projects.overBudget') }}</span></span>
                </div>
                <div class="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 text-meta">
                  <span class="muted">{{ t('projectView.openTasksN', { n: p.tracking.openTasks }, p.tracking.openTasks) }}</span>
                  <span v-if="p.tracking.blockedTasks" class="badge badge-sm badge-error">{{ t('projectView.blockedN', { n: p.tracking.blockedTasks }, p.tracking.blockedTasks) }}</span>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

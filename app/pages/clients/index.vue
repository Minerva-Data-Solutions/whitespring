<script setup lang="ts">
// Clients (visual-redesign OR-11, mockup clients/claude-final.html): Kanban · Llista · Propers passos. The filters —
// search, «Tots / Els meus», «Endarrerits N», «Sense proper pas N» and the service — go to the server, which also counts
// them. «Més» keeps the rarer ones (inactive clients, CSV). Moving a client, completing or planning a step happen right
// here, with «Desfés».
import type { BoardStage, ClientCard } from '~/components/ClientsKanban.vue'
const { t } = useI18n()
useHead({ title: t('clients.title') })
const toasts = useToasts()
const me = useMe()
const route = useRoute()
const VIEWS = ['kanban', 'list', 'steps'] as const
type View = typeof VIEWS[number]
const view = usePersistedRef<View>('clients.view2', 'kanban')
useLinkFilters(() => { const v = route.query.view; if (v === 'steps' || v === 'list' || v === 'kanban') view.value = v })
const q = usePersistedRef('clients.q', '')
const mine = usePersistedRef('clients.mine', false)
const inactive = usePersistedRef('clients.inactive', false)
const attention = ref<'' | 'overdue' | 'no_step'>('')
const service = ref('')
const finance = computed(() => !!me.value?.canViewFinance)
const query = computed(() => ({
  ownerId: mine.value ? me.value?.id : undefined, includeInactive: inactive.value ? 'true' as const : undefined, templateId: service.value || undefined,
  q: q.value.trim() || undefined, attention: attention.value || undefined,
}))
const [{ data: services }, { data, refresh, error }] = await Promise.all([
  useRead<{ id: string, name: string, archived: boolean }[]>('/api/v1/project-templates', { default: () => [] }),
  useRead('/api/v1/pipeline', { query }),
])
const stages = computed(() => (data.value?.stages ?? []) as BoardStage[])
const counts = computed(() => data.value?.counts ?? { overdue: 0, withoutStep: 0, overdueSteps: 0 })
const kanban = ref<{ follow: (s: string) => void } | null>(null)
const mover = ref<{ move: (c: ClientCard, s: string) => Promise<void> } | null>(null)
const dialogs = ref<{ open: (m: 'plan' | 'complete' | 'edit' | 'convert', c: { id: string, name: string }, s?: unknown) => Promise<void>, cancel: (c: { id: string, name: string }, s: unknown) => Promise<void> } | null>(null)
const stepsList = ref<{ refresh: () => Promise<void> } | null>(null)
const reload = () => Promise.all([refresh(), stepsList.value?.refresh()])
const stepRef = (c: ClientCard) => (c.nextStep ? { ...c.nextStep, clientId: c.id, clientName: c.name } : null)
const complete = (c: ClientCard) => dialogs.value?.open('complete', { id: c.id, name: c.name }, stepRef(c))
const plan = (c: ClientCard) => dialogs.value?.open('plan', { id: c.id, name: c.name })
const move = (c: ClientCard, s: string) => mover.value?.move(c, s)
const BY_STAGE = { key: (s: BoardStage) => s.stage, items: (s: BoardStage) => s.clients, with: (s: BoardStage, clients: ClientCard[]) => ({ ...s, clients, count: s.count + clients.length - s.clients.length }) }
function showMoved(id: string, stage: string) {
  if (data.value) data.value = { ...data.value, stages: moveBetween(stages.value, BY_STAGE, id, stage, { stage }) as typeof data.value.stages }
  kanban.value?.follow(stage)
}

const moreItems = computed(() => [
  { key: 'inactive', label: inactive.value ? t('crm.hideInactive') : t('pipeline.showInactive') },
  { key: 'csv', label: t('crm.exportCsv') },
])
function more(k: string) {
  if (k === 'inactive') inactive.value = !inactive.value
  if (k === 'csv') window.location.href = '/api/v1/exports/pipeline.csv'
}
const toggle = (a: 'overdue' | 'no_step') => { attention.value = attention.value === a ? '' : a }

const showNew = ref(false)
const form = reactive({ name: '', email: '' })
async function create() {
  try {
    const c = await $fetch<{ id: string }>('/api/v1/clients', { method: 'POST', body: { name: form.name, email: form.email || null } })
    await navigateTo(`/clients/${c.id}`)
  }
  catch (e) { toasts.error(e) }
}
const viewIcon = { kanban: 'grid', list: 'list', steps: 'check' } as const
const viewName = (v: View) => (v === 'kanban' ? t('pipeline.viewBoard') : v === 'list' ? t('pipeline.viewList') : t('nextStep.title'))
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-5">
    <PageHeader :title="t('clients.title')">
      <template #actions>
        <MenuButton v-if="view !== 'steps'" id="clients-more" icon="dots" :label="t('crm.more')" :text="t('crm.more')" button-class="btn btn-sm gap-1.5 max-sm:btn-square" :items="moreItems" @pick="more">
          <span class="max-sm:sr-only">{{ t('crm.more') }}</span>
        </MenuButton>
        <button class="btn btn-primary btn-sm gap-2 max-sm:btn-square" :aria-label="t('clients.new')" :aria-expanded="showNew" aria-controls="new-client" @click="showNew = !showNew"><AppIcon name="plus" :size="16" /><span class="max-sm:sr-only">{{ t('clients.new') }}</span></button>
      </template>
    </PageHeader>
    <form v-if="showNew" id="new-client" class="unfold card raised bg-base-100" v-submit="create">
      <div class="card-body gap-5">
        <h2 class="card-title">{{ t('clients.new') }}</h2>
        <div class="grid sm:grid-cols-2 gap-4 max-w-2xl">
          <label class="form-control"><span class="label">{{ t('common.name') }}</span><input v-model="form.name" required class="input input-sm w-full"></label>
          <label class="form-control"><span class="label">{{ t('common.email') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.email" type="email" class="input input-sm w-full"></label>
        </div>
        <div class="flex gap-2">
          <button class="btn btn-primary btn-sm">{{ t('common.create') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" @click="showNew = false">{{ t('common.cancel') }}</button>
        </div>
      </div>
    </form>

    <div role="tablist" class="tabs tabs-border overflow-x-auto" :aria-label="t('pipeline.view')" @keydown="tabKeydown($event, VIEWS, view, k => (view = k))">
      <button v-for="v in VIEWS" :id="`clients-tab-${v}`" :key="v" role="tab" class="tab gap-1.5 whitespace-nowrap" :class="{ 'tab-active': view === v }" :aria-selected="view === v" aria-controls="clients-panel" :tabindex="view === v ? 0 : -1" @click="view = v">
        <AppIcon :name="viewIcon[v]" :size="15" />{{ viewName(v) }}
        <span v-if="v === 'steps' && counts.overdueSteps" class="inline-flex items-center gap-0.5 text-[var(--late)] font-semibold text-meta"><AppIcon name="warn" :size="12" />{{ counts.overdueSteps }}<span class="sr-only"> {{ t('crm.overdueSteps', { n: counts.overdueSteps }, counts.overdueSteps) }}</span></span>
      </button>
    </div>

    <div id="clients-panel" role="tabpanel" :aria-labelledby="`clients-tab-${view}`" class="flex flex-col gap-4">
      <ClientStepsList v-if="view === 'steps'" ref="stepsList" :dialogs="{ open: (m, c, s) => dialogs?.open(m, c, s), cancel: (c, s) => dialogs?.cancel(c, s) }" />
      <template v-else>
        <div class="flex flex-wrap gap-2 items-center">
          <label class="input input-sm w-full sm:w-56"><AppIcon name="search" :size="16" /><span class="sr-only">{{ t('crm.search') }}</span><input v-model="q" type="search" :placeholder="t('crm.search')"></label>
          <div class="join" role="group" :aria-label="t('crm.whose')">
            <button type="button" class="join-item btn btn-sm" :class="!mine ? 'pick-on' : ''" :aria-pressed="!mine" @click="mine = false">{{ t('crm.all') }}</button>
            <button type="button" class="join-item btn btn-sm" :class="mine ? 'pick-on' : ''" :aria-pressed="mine" @click="mine = true">{{ t('crm.mine') }}</button>
          </div>
          <button type="button" class="btn btn-sm gap-1.5" :class="attention === 'overdue' ? 'pick-on' : ''" :aria-pressed="attention === 'overdue'" @click="toggle('overdue')">
            <AppIcon name="warn" :size="14" />{{ t('crm.overdue') }} <span class="badge badge-sm num" :class="counts.overdue ? 'bg-[color-mix(in_oklab,var(--late)_25%,var(--color-base-100))]' : ''">{{ counts.overdue }}</span>
          </button>
          <button type="button" class="btn btn-sm gap-1.5" :class="attention === 'no_step' ? 'pick-on' : ''" :aria-pressed="attention === 'no_step'" @click="toggle('no_step')">
            {{ t('nextStep.state.none') }} <span class="badge badge-sm num">{{ counts.withoutStep }}</span>
          </button>
          <label v-if="services.length" class="w-full sm:w-auto"><span class="sr-only">{{ t('offer.filterLabel') }}</span>
            <select v-model="service" class="select select-sm w-full sm:w-48" :aria-label="t('offer.filterLabel')"><option value="">{{ t('offer.filterAll') }}</option><option v-for="s in services.filter(x => !x.archived)" :key="s.id" :value="s.id">{{ s.name }}</option></select>
          </label>
          <button v-if="inactive" type="button" class="btn btn-sm btn-ghost gap-1" :aria-label="t('crm.removeInactive')" @click="inactive = false">{{ t('crm.withInactive') }}<AppIcon name="close" :size="14" /></button>
        </div>
        <LoadError v-if="error" @retry="refresh()" />
        <ClientsKanban v-else-if="view === 'kanban'" ref="kanban" :stages="stages" :finance="finance" @move="move" @complete="complete" @plan="plan" />
        <ClientsList v-else :stages="stages" :finance="finance" @move="move" @complete="complete" @plan="plan" />
      </template>
    </div>
    <ClientMover ref="mover" :reload="reload" @moving="showMoved" @moved="(_, s) => kanban?.follow(s)" />
    <StepDialog ref="dialogs" :reload="reload" />
  </div>
</template>

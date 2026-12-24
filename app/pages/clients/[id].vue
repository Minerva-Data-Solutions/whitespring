<script setup lang="ts">
import type { Planned } from '~/components/ClientOffers.vue'
import type { StepRef } from '~/components/StepDialog.vue'
import type { ClientPortalData } from '~/utils/portal-access'
// The client record (v0.38.0 visual-redesign OR-12): a header with the sales owner, the first contact, the stage path
// with its days, «Canvia l'etapa» and the next step (complete it, or plan one), then the tabs — Comercial (offers in
// stacks, the other steps, «Activitat»), Projectes, Portal (who gets in and whose turn it is, v0.48.0), Facturació
// (accounting flag only) and Dades (contacts, billing data, sales follow-up and links). What the header and tabs show
// comes from `GET /clients/{id}/overview` and, for the portal, `GET /clients/{id}/portal`.
interface Step { id: string, clientId: string, clientName: string, title: string, assigneeId: string, assigneeName: string, dueDate: string, dueTime: string | null, version: number }
interface Overview {
  id: string, name: string, stage: string, stageChangedAt: string, daysInStage: number, lostReason: string | null, lostNote: string | null, version: number
  salesOwner: { id: string, name: string } | null, contact: { name: string, role: string | null, phone: string | null, email: string | null } | null
  path: { stage: string, state: 'done' | 'current' | 'todo' }[], steps: Step[]
  counts: { openOffers: number, toPrepare: number, projects: number, overdueInvoices?: number }
  offers: Planned[]
  projects: { id: string, name: string, status: string, startDate: string | null, dueDate: string | null, tasks: { done: number, total: number }, docsToReview: number, offer: { id: string, name: string } | null, service: { id: string, name: string } | null }[]
  billing?: { currency: string, due: string, dueCount: number, nextDueDate: string | null, overdue: string, overdueCount: number, oldestOverdueDate: string | null }[]
}
type Tab = 'sales' | 'projects' | 'portal' | 'billing' | 'data'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const toasts = useToasts()
const me = useMe()
const tz = useTz()
const id = String(route.params.id)
const activity = ref<{ refresh: () => Promise<unknown> } | null>(null)
const mover = ref<{ move: (c: { id: string, name: string, stage: string, version: number }, stage: string) => Promise<void> } | null>(null)
const dialogs = ref<{ open: (m: 'plan' | 'complete' | 'edit' | 'convert', c: { id: string, name: string }, s?: StepRef | null) => Promise<void>, cancel: (c: { id: string, name: string }, s: StepRef) => Promise<void> } | null>(null)
const [{ data: client, refresh: refreshClient, error }, { data: o, refresh: refreshOverview }, { data: portal, refresh: refreshPortal, error: portalError }] = await Promise.all([
  useRead(`/api/v1/clients/${id}`),
  useRead<Overview>(`/api/v1/clients/${id}/overview`),
  useRead<ClientPortalData>(`/api/v1/clients/${id}/portal`),
])
useHead({ title: () => client.value?.name ?? t('clients.title') })
async function reload() { await Promise.all([refreshOverview(), refreshClient(), refreshPortal(), activity.value?.refresh()]) }
const ourTurns = computed(() => portal.value?.projects.reduce((n, p) => n + p.ours, 0) ?? 0)

const today = computed(() => todayInTz(tz.value))
const accounting = computed(() => !!me.value?.canManageAccounting)
const TABS = computed<Tab[]>(() => (accounting.value ? ['sales', 'projects', 'portal', 'billing', 'data'] : ['sales', 'projects', 'portal', 'data']))
const tab = computed<Tab>(() => (TABS.value as string[]).includes(String(route.query.tab)) ? route.query.tab as Tab : 'sales')
const setTab = (k: Tab) => router.replace({ query: { ...route.query, tab: k === 'sales' ? undefined : k } })
// On a phone the strip of tabs scrolls: the chosen one, with its count, is brought into sight.
const strip = useTemplateRef<HTMLElement>('strip')
watch([strip, tab, ourTurns], () => {
  const box = strip.value, chosen = box?.querySelector('[aria-selected="true"]')
  if (!box || !chosen) return
  const seen = box.getBoundingClientRect(), at = chosen.getBoundingClientRect()
  box.scrollLeft += Math.min(0, at.left - seen.left) || Math.max(0, at.right - seen.right)
}, { flush: 'post' })

const stageName = (s: string) => t(`pipeline.stage.${s}`)
const stageMenu = useStageMenu()
const stageItems = computed(() => stageMenu(o.value?.stage ?? ''))
const movable = computed(() => (o.value ? { id, name: o.value.name, stage: o.value.stage, version: o.value.version } : null))
const day = (d: string) => formatDay(d, locale.value, today.value)
const when = (s: Step) => [day(s.dueDate), s.dueTime].filter(Boolean).join(' · ')
const next = computed(() => o.value?.steps[0] ?? null)
// A lost client's header shows the reason, not a step: then every open step is listed here.
const rest = computed(() => (o.value?.stage === 'lost' ? o.value.steps : o.value?.steps.slice(1)) ?? [])
const ref_ = (s: Step): StepRef => ({ id: s.id, clientId: id, clientName: o.value!.name, title: s.title, assigneeId: s.assigneeId, dueDate: s.dueDate, dueTime: s.dueTime, version: s.version })
const who = computed(() => ({ id, name: o.value?.name ?? '' }))
async function toOthers() {
  setTab('sales')
  await nextTick()
  document.getElementById('h-osteps')?.focus()
}
async function toData(focus: string) {
  setTab('data')
  await nextTick()
  requestAnimationFrame(() => document.getElementById(focus)?.focus())
}
const overdue = computed(() => o.value?.counts.overdueInvoices ?? 0)

// «Dades»: the client's data and billing details, and its contacts (clients 01, accounting-invoicing OR-1).
const form = reactive({
  name: '', legalName: '', taxId: '', email: '', phone: '', status: 'active' as 'active' | 'inactive', notes: '',
  addressLine1: '', addressLine2: '', postalCode: '', city: '', region: '', country: '', isBusiness: true, billingEmail: '', dueDays: '' as number | '',
})
watchEffect(() => {
  const c = client.value
  if (!c) return
  Object.assign(form, {
    name: c.name, legalName: c.legalName ?? '', taxId: c.taxId ?? '', email: c.email ?? '', phone: c.phone ?? '', status: c.status, notes: c.notes ?? '',
    addressLine1: c.addressLine1 ?? '', addressLine2: c.addressLine2 ?? '', postalCode: c.postalCode ?? '', city: c.city ?? '', region: c.region ?? '',
    country: c.country ?? '', isBusiness: c.isBusiness, billingEmail: c.billingEmail ?? '', dueDays: c.dueDays ?? '',
  })
})
const nul = (s: string) => (s.trim() ? s.trim() : null)
async function save() {
  try {
    await $fetch(`/api/v1/clients/${id}`, { method: 'PUT', body: {
      ...form, legalName: nul(form.legalName), taxId: nul(form.taxId), email: nul(form.email), phone: nul(form.phone), notes: nul(form.notes),
      addressLine1: nul(form.addressLine1), addressLine2: nul(form.addressLine2), postalCode: nul(form.postalCode), city: nul(form.city), region: nul(form.region),
      country: nul(form.country.toUpperCase()), billingEmail: nul(form.billingEmail), dueDays: form.dueDays === '' ? null : Number(form.dueDays),
    } })
    toasts.success(t('common.saved'))
    await reload()
  }
  catch (e) { toasts.error(e) }
}
const contact = reactive({ name: '', email: '', phone: '', role: '' })
async function addContact() {
  try {
    await $fetch(`/api/v1/clients/${id}/contacts` as string, { method: 'POST', body: { name: contact.name, email: nul(contact.email), phone: nul(contact.phone), role: nul(contact.role) } })
    Object.assign(contact, { name: '', email: '', phone: '', role: '' })
    await reload()
  }
  catch (e) { toasts.error(e) }
}
const { confirm } = useConfirm()
async function removeContact(cid: string) {
  if (!await confirm({ title: t('clients.deleteContactTitle'), text: client.value?.contacts.find(c => c.id === cid)?.name, confirmLabel: t('common.delete'), danger: true })) return
  try { await $fetch(`/api/v1/clients/${id}/contacts/${cid}` as string, { method: 'DELETE' }); await reload() }
  catch (e) { toasts.error(e) }
}
</script>

<template>
  <PageError v-if="error" :error="error" :back="{ to: '/clients', label: t('clients.title') }" @retry="reload()" />
  <div v-else-if="client && o" class="flex flex-col gap-4 sm:gap-5">
    <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] items-start">
      <div class="flex flex-col gap-3 min-w-0">
        <NuxtLink to="/clients" class="link link-hover inline-flex items-center gap-1 text-sm font-semibold self-start"><AppIcon name="back" :size="16" />{{ t('clients.title') }}</NuxtLink>
        <h1 class="text-2xl sm:text-3xl font-bold break-words">{{ o.name }}</h1>
        <dl class="flex flex-wrap gap-x-8 gap-y-2 text-sm">
          <div class="flex flex-col gap-0.5"><dt class="text-meta muted font-semibold">{{ t('crm.rec.owner') }}</dt>
            <dd class="inline-flex items-center gap-1.5"><AvatarDot :name="o.salesOwner?.name ?? null" />
              <template v-if="o.salesOwner">{{ o.salesOwner.name }}</template>
              <template v-else><span class="muted">{{ t('crm.rec.noOwner') }}</span> <button type="button" class="link font-semibold" @click="toData('sales-owner')">{{ t('crm.rec.assign') }}</button></template>
            </dd>
          </div>
          <div class="flex flex-col gap-0.5 min-w-0"><dt class="text-meta muted font-semibold">{{ t('crm.rec.contact') }}</dt>
            <dd class="break-words">
              <template v-if="o.contact"><b>{{ o.contact.name }}</b> <span class="muted">{{ [o.contact.role, o.contact.phone ?? o.contact.email].filter(Boolean).join(' · ') }}</span></template>
              <template v-else><span class="muted">{{ t('crm.rec.noContact') }}</span> <button type="button" class="link font-semibold" @click="toData('new-contact-name')">{{ t('crm.rec.addContact') }}</button></template>
            </dd>
          </div>
        </dl>
        <div class="flex flex-wrap items-center gap-2">
          <ol class="flex flex-wrap items-center gap-1 text-sm" :aria-label="t('crm.rec.stageAria', { stage: stageName(o.stage) })">
            <li
              v-for="p in o.path" :key="p.stage" class="rounded-field border px-2.5 py-1 inline-flex items-center gap-1"
              :class="p.state === 'current' ? 'border-(--edge) bg-[var(--tone-sky)] font-bold' : p.state === 'done' ? 'border-transparent bg-base-200' : 'border-dashed border-(--line) muted'"
              :aria-current="p.state === 'current' ? 'step' : undefined"
            >
              <AppIcon v-if="p.state === 'done'" name="check" :size="13" /><AppIcon v-else-if="p.state === 'current' && p.stage === 'on_hold'" name="pause" :size="13" />{{ stageName(p.stage) }}
              <template v-if="p.state === 'current'"><span class="font-normal"> · {{ t('crm.days', o.daysInStage) }}</span><span class="sr-only">, {{ t('crm.rec.since', { day: formatLongDay(o.stageChangedAt.slice(0, 10), locale) }) }}</span></template>
            </li>
          </ol>
          <MenuButton :id="`stage-${o.id}`" radio icon="swap" :text="t('crm.rec.changeStage')" :label="t('crm.rec.changeStageOf', { name: o.name })" :items="stageItems" button-class="btn btn-sm gap-1.5" @pick="k => movable && mover?.move(movable, k)" />
        </div>
      </div>

      <section class="rounded-box border border-(--edge) bg-base-100 p-4 flex flex-col gap-1.5" :class="{ 'border-l-4 border-l-[var(--late)]': o.stage !== 'lost' && next && next.dueDate < today }" aria-labelledby="h-next">
        <template v-if="o.stage === 'lost'">
          <p id="h-next" class="text-meta font-semibold muted">{{ t('crm.rec.lostOn', { day: day(o.stageChangedAt.slice(0, 10)) }) }}</p>
          <p v-if="o.lostReason" class="font-bold">{{ t('crm.reason', { reason: t(`pipeline.reason.${o.lostReason}`) }) }}</p>
          <p v-if="o.lostNote" class="text-sm muted">«{{ o.lostNote }}»</p>
        </template>
        <template v-else-if="next">
          <p id="h-next" class="text-meta font-semibold" :class="next.dueDate < today ? 'text-[var(--late)]' : 'muted'"><AppIcon v-if="next.dueDate < today" name="warn" :size="13" class="inline" /> {{ t('crm.rec.nextWhen', { when: when(next) }) }}</p>
          <p class="font-bold break-words">{{ next.title }}</p>
          <p class="text-meta muted inline-flex flex-wrap items-center gap-1.5"><AvatarDot :name="next.assigneeName" />{{ next.assigneeName }}
            <template v-if="rest.length"> · <button type="button" class="link font-semibold" @click="toOthers">{{ t('crm.rec.moreSteps', rest.length) }}</button></template>
          </p>
          <div class="flex gap-1.5 mt-1">
            <button type="button" class="btn btn-primary btn-sm gap-1.5" :aria-label="`${t('nextStep.complete')}: ${next.title}`" @click="dialogs?.open('complete', who, ref_(next))"><AppIcon name="check" :size="14" />{{ t('nextStep.complete') }}</button>
            <StepMenu :id="`next-menu-${next.id}`" :text="t('crm.more')" :label="t('crm.rec.stepActions', { title: next.title })" :step="ref_(next)" :dialogs="dialogs" button-class="btn btn-ghost btn-sm" />
          </div>
        </template>
        <template v-else>
          <p id="h-next" class="text-meta font-semibold muted">{{ t('crm.nextStep') }}</p>
          <p class="font-bold">{{ t('crm.rec.noNext') }}</p>
          <div><button type="button" class="btn btn-primary btn-sm gap-1.5 mt-1" @click="dialogs?.open('plan', who)"><AppIcon name="plus" :size="14" />{{ t('crm.planOne') }}</button></div>
        </template>
      </section>
    </div>

    <div ref="strip" role="tablist" class="tabs tabs-border overflow-x-auto" :aria-label="t('crm.rec.sections')" @keydown="tabKeydown($event, TABS, tab, setTab)">
      <button v-for="k in TABS" :id="`client-tab-${k}`" :key="k" role="tab" type="button" class="tab gap-1.5 whitespace-nowrap" :class="{ 'tab-active': tab === k }" :aria-selected="tab === k" :aria-controls="`client-panel-${k}`" :tabindex="tab === k ? 0 : -1" @click="setTab(k)">
        {{ t(`crm.rec.tab.${k}`) }}
        <span v-if="k === 'sales' && (o.counts.openOffers || o.counts.toPrepare)" class="text-meta muted font-normal">{{ [o.counts.openOffers ? t('crm.rec.openN', o.counts.openOffers) : '', o.counts.toPrepare ? t('crm.rec.prepN', { n: o.counts.toPrepare }) : ''].filter(Boolean).join(' · ') }}</span>
        <span v-else-if="k === 'projects'" class="text-meta muted font-normal num">{{ o.counts.projects }}</span>
        <span v-else-if="k === 'portal' && ourTurns" class="badge badge-sm border-(--edge) bg-(--tone-rose) font-semibold">{{ t('clientPortal.oursBadge', { n: ourTurns }, ourTurns) }}</span>
        <span v-else-if="k === 'billing' && overdue" class="text-meta font-semibold text-[var(--late)] inline-flex items-center gap-0.5"><AppIcon name="warn" :size="12" />{{ t('crm.rec.overdueN', overdue) }}</span>
      </button>
    </div>

    <div :id="`client-panel-${tab}`" role="tabpanel" :aria-labelledby="`client-tab-${tab}`">
      <div v-if="tab === 'sales'" class="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] items-start">
        <ClientOffers :client="{ id, stage: o.stage, version: o.version, salesOwnerId: o.salesOwner?.id ?? null }" :offers="o.offers" @changed="reload" />
        <div class="flex flex-col gap-6 min-w-0">
          <section class="flex flex-col gap-2" aria-labelledby="h-osteps">
            <div class="flex items-center gap-2">
              <h2 id="h-osteps" tabindex="-1" class="text-lg font-bold mr-auto">{{ t('crm.rec.otherSteps') }} <span v-if="rest.length" class="muted font-normal text-sm">· {{ rest.length }}</span></h2>
              <button type="button" class="btn btn-ghost btn-sm gap-1.5" @click="dialogs?.open('plan', who)"><AppIcon name="plus" :size="14" />{{ t('crm.rec.plan') }}</button>
            </div>
            <p v-if="!rest.length" class="text-sm muted">{{ t('crm.rec.noOtherSteps') }}</p>
            <ul v-else class="rounded-box border border-(--edge) bg-base-100 divide-y divide-(--line)">
              <li v-for="s in rest" :key="s.id" class="p-3 flex items-center gap-2">
                <div class="min-w-0 flex-1"><p class="font-semibold break-words">{{ s.title }}</p><p class="text-meta muted inline-flex items-center gap-1.5">{{ when(s) }} · <AvatarDot :name="s.assigneeName" />{{ s.assigneeName }}</p></div>
                <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${t('nextStep.complete')}: ${s.title}`" @click="dialogs?.open('complete', who, ref_(s))"><AppIcon name="check" :size="14" />{{ t('nextStep.complete') }}</button>
                <StepMenu :id="`step-menu-${s.id}`" :label="t('crm.rec.stepActions', { title: s.title })" :step="ref_(s)" :dialogs="dialogs" />
              </li>
            </ul>
          </section>
          <ClientActivity ref="activity" :client-id="id" :contacts="client.contacts" :reload-client="reload" @step-created="refreshOverview()" @changed="refreshOverview()" />
        </div>
      </div>

      <section v-else-if="tab === 'projects'" class="flex flex-col gap-3" aria-labelledby="h-cprojects">
        <h2 id="h-cprojects" class="text-lg font-bold">{{ t('clients.projects') }}</h2>
        <p v-if="!o.projects.length" class="rounded-box border border-dashed border-(--edge) p-4 text-sm muted">{{ t('clients.noProjects') }}</p>
        <ul v-else class="rounded-box border border-(--edge) bg-base-100 divide-y divide-(--line)">
          <li v-for="p in o.projects" :key="p.id" class="p-3.5 grid gap-x-4 gap-y-2 sm:grid-cols-[minmax(0,1fr)_11rem_9rem_auto] items-center">
            <div class="min-w-0">
              <NuxtLink :to="`/projects/${p.id}`" class="link link-hover font-bold break-words">{{ p.name }}</NuxtLink>
              <p class="text-meta muted flex flex-wrap gap-x-2">
                <span>{{ p.offer ? t('crm.rec.fromOffer', { name: p.offer.name }) : t('crm.rec.noOffer') }}</span>
                <span v-if="p.service" class="badge badge-sm border-(--edge) bg-[var(--tone-lilac)]">{{ p.service.name }}</span>
                <NuxtLink v-if="p.docsToReview" :to="`/projects/${p.id}?tab=portal`" class="link font-semibold">{{ t('crm.rec.docs', p.docsToReview) }}</NuxtLink>
              </p>
            </div>
            <div class="flex items-center gap-2 text-meta">
              <template v-if="p.tasks.total">
                <span class="h-1.5 w-16 rounded-full bg-base-300 overflow-hidden" aria-hidden="true"><span class="block h-full bg-[var(--color-primary)]" :style="{ width: `${Math.round(p.tasks.done / p.tasks.total * 100)}%` }" /></span>
                <span>{{ t('crm.rec.progress', { done: p.tasks.done, total: p.tasks.total }) }}</span>
              </template>
              <span v-else class="muted">{{ t('crm.rec.noTasks') }}</span>
            </div>
            <span class="text-meta">{{ p.dueDate ? t('crm.rec.delivery', { day: day(p.dueDate) }) : '' }}<span v-if="!p.dueDate" class="muted">{{ t('crm.rec.noDates') }}</span></span>
            <ProjectStatusBadge :status="p.status" />
          </li>
        </ul>
      </section>

      <template v-else-if="tab === 'portal'">
        <LoadError v-if="portalError" @retry="refreshPortal()" />
        <ClientPortal v-else-if="portal" :client-id="id" :portal="portal" :can-publish="!!me?.canPublish" @changed="refreshPortal()" />
      </template>

      <div v-else-if="tab === 'billing'" class="flex flex-col gap-4">
        <div class="flex flex-wrap items-center gap-2">
          <h2 class="text-lg font-bold mr-auto">{{ t('crm.rec.tab.billing') }}</h2>
          <NuxtLink :to="`/accounting/sales?clientId=${id}`" class="btn btn-ghost btn-sm gap-1">{{ t('crm.rec.openSales') }}<AppIcon name="right" :size="14" /></NuxtLink>
        </div>
        <p v-if="!o.billing?.length" class="text-sm muted">{{ t('crm.rec.nothingOwed') }}</p>
        <div v-else class="flex flex-wrap gap-3">
          <template v-for="b in o.billing" :key="b.currency">
            <div v-if="b.dueCount" class="rounded-box border border-(--edge) bg-base-100 p-3.5 min-w-52">
              <p class="text-meta font-semibold muted">{{ t('crm.rec.due') }}</p>
              <p class="text-xl font-bold num">{{ formatMoney(b.due, b.currency, locale) }}</p>
              <p class="text-meta muted">{{ t('crm.rec.invoices', b.dueCount) }}<template v-if="b.nextDueDate"> · {{ t('crm.rec.dueOn', { day: day(b.nextDueDate) }) }}</template></p>
            </div>
            <div v-if="b.overdueCount" class="rounded-box border border-[var(--late)] border-l-4 bg-base-100 p-3.5 min-w-52">
              <p class="text-meta font-semibold text-[var(--late)] inline-flex items-center gap-1"><AppIcon name="warn" :size="13" />{{ t('crm.rec.overdue') }}</p>
              <p class="text-xl font-bold num">{{ formatMoney(b.overdue, b.currency, locale) }}</p>
              <p class="text-meta muted">{{ t('crm.rec.invoices', b.overdueCount) }}<template v-if="b.oldestOverdueDate"> · {{ t('crm.rec.lateSince', { day: day(b.oldestOverdueDate) }) }}</template></p>
            </div>
          </template>
        </div>
        <ClientAccounting :client-id="id" />
      </div>

      <div v-else class="grid gap-6 lg:grid-cols-2 items-start">
        <section class="card bg-base-100" aria-labelledby="h-contacts">
          <div class="card-body">
            <h2 id="h-contacts" class="card-title">{{ t('clients.contacts') }}</h2>
            <p v-if="!client.contacts.length" class="text-sm muted">{{ t('clients.noContacts') }}</p>
            <ul v-else class="rows">
              <li v-for="c in client.contacts" :key="c.id" class="flex items-center gap-2">
                <div class="flex-1 min-w-0"><div class="font-semibold">{{ c.name }} <span v-if="c.role" class="text-sm muted">· {{ c.role }}</span></div><div class="text-meta muted">{{ [c.email, c.phone].filter(Boolean).join(' · ') }}</div></div>
                <button class="btn btn-ghost btn-sm" @click="removeContact(c.id)">{{ t('common.delete') }}</button>
              </li>
            </ul>
            <form class="grid sm:grid-cols-2 gap-3 mt-3 pt-4 border-t border-[var(--line)]" v-submit="addContact">
              <input id="new-contact-name" v-model="contact.name" required class="input input-sm" :placeholder="t('common.name')" :aria-label="t('common.name')">
              <input v-model="contact.role" class="input input-sm" :placeholder="t('common.role')" :aria-label="t('common.role')">
              <input v-model="contact.email" type="email" class="input input-sm" :placeholder="t('common.email')" :aria-label="t('common.email')">
              <input v-model="contact.phone" class="input input-sm" :placeholder="t('common.phone')" :aria-label="t('common.phone')">
              <button class="btn btn-sm sm:col-span-2">{{ t('clients.newContact') }}</button>
            </form>
          </div>
        </section>
        <ClientSalesCard :client="client" @changed="reload" />
        <form class="card bg-base-100 lg:col-span-2" aria-labelledby="h-cdata" v-submit="save">
          <div class="card-body grid sm:grid-cols-2 gap-4">
            <h2 id="h-cdata" class="card-title sm:col-span-2">{{ t('crm.rec.tab.data') }}</h2>
            <label class="form-control"><span class="label">{{ t('common.name') }}</span><input v-model="form.name" required class="input input-sm w-full"></label>
            <label class="form-control"><span class="label">{{ t('clients.legalName') }}</span><input v-model="form.legalName" class="input input-sm w-full"></label>
            <label class="form-control"><span class="label">{{ t('clients.taxId') }}</span><input v-model="form.taxId" class="input input-sm w-full"></label>
            <label class="form-control"><span class="label">{{ t('common.email') }}</span><input v-model="form.email" type="email" class="input input-sm w-full"></label>
            <label class="form-control"><span class="label">{{ t('common.phone') }}</span><input v-model="form.phone" class="input input-sm w-full"></label>
            <label class="form-control"><span class="label">{{ t('common.status') }}</span>
              <select v-model="form.status" class="select select-sm w-full"><option value="active">{{ t('clients.active') }}</option><option value="inactive">{{ t('clients.inactive') }}</option></select>
            </label>
            <label class="form-control sm:col-span-2"><span class="label">{{ t('common.notes') }}</span><textarea v-model="form.notes" class="textarea textarea-sm w-full" rows="2" /></label>
            <fieldset class="sm:col-span-2 grid sm:grid-cols-2 gap-4 pt-4 border-t border-[var(--line)]">
              <legend class="font-semibold float-left w-full mb-1">{{ t('clients.billingTitle') }}</legend>
              <label class="flex items-center gap-2 cursor-pointer text-sm sm:col-span-2"><input v-model="form.isBusiness" type="checkbox" class="checkbox checkbox-sm">{{ t('clients.isBusiness') }}</label>
              <label class="form-control sm:col-span-2"><span class="label">{{ t('accounting.address1') }}</span><input v-model="form.addressLine1" class="input input-sm w-full"></label>
              <label class="form-control sm:col-span-2"><span class="label">{{ t('accounting.address2') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.addressLine2" class="input input-sm w-full"></label>
              <label class="form-control"><span class="label">{{ t('accounting.postalCode') }}</span><input v-model="form.postalCode" class="input input-sm w-full"></label>
              <label class="form-control"><span class="label">{{ t('accounting.city') }}</span><input v-model="form.city" class="input input-sm w-full"></label>
              <label class="form-control"><span class="label">{{ t('accounting.region') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.region" class="input input-sm w-full"></label>
              <label class="form-control"><span class="label">{{ t('settings.country') }}</span><input v-model="form.country" pattern="[A-Za-z]{2}" maxlength="2" class="input input-sm w-full uppercase"></label>
              <label class="form-control"><span class="label">{{ t('clients.billingEmail') }}</span><input v-model="form.billingEmail" type="email" class="input input-sm w-full"></label>
              <label class="form-control"><span class="label">{{ t('clients.dueDays') }}</span><input v-model.number="form.dueDays" type="number" min="0" max="365" class="input input-sm w-full" :placeholder="t('clients.dueDaysDefault')"></label>
            </fieldset>
            <div class="sm:col-span-2"><button class="btn btn-primary btn-sm">{{ t('common.save') }}</button></div>
          </div>
        </form>
        <ExternalLinks resource="clients" :resource-id="id" :links="client.externalRefs" @changed="reload" />
      </div>
    </div>

    <ClientMover ref="mover" :reload="reload" />
    <StepDialog ref="dialogs" :reload="reload" />
  </div>
</template>

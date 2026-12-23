<script setup lang="ts">
import type { TemplateChoice } from '~/components/TemplatePicker.vue'
import type { QuoteStatus } from '~/utils/documents'
// v0.38.0 (visual-redesign OR-12): the record's «Ofertes» in three stacks from the server's overview — «Per preparar»
// (won, its project still to prepare), «Obertes» (idea, sent) and «Tancades» — each open one with its service's payment
// plan (% for everyone, amounts with finance). Sending, winning and losing leave a line in «Activitat» with «Desfés».
// A client's planned projects (clients-pipeline 05): put one forward, mark it sent (and, if the client is still early,
// offer to move it to «Proposal sent»), won (creates the real project) or lost (with a reason). The amount fields exist
// only for people with the finance permission: the API neither returns nor accepts them otherwise. With the accounting
// flag (accounting-invoicing OR-8), each one lists its quotes (from the accounting routes) and offers «Crea un pressupost».
// Each one shows its «Document de la proposta» (OR-10); generating an upload link needs the accounting flag.
// v0.37.0 (offer-to-project 06): an offer may sell a service; winning it then asks for the start date and either opens
// «Prepara el projecte» or creates the project now with its phases and payments, to prepare later. Marking a sent quote
// as accepted in the same step is a choice, never the default.
export interface Planned {
  id: string, name: string, descriptionHtml: string | null, description: string | null, status: 'idea' | 'sent' | 'won' | 'lost', estimatedAmount?: string | null, currency: string,
  estimatedMinutes: number | null, expectedOn: string | null, sentOn: string | null, lostReason: string | null, lostNote: string | null, projectId: string | null, version: number,
  templateId: string | null, templateName: string | null, updatedAt: string,
  stack: 'to_prepare' | 'open' | 'closed', plan: { label: string, percent: string, moment: string, amount?: string }[],
  project: { id: string, name: string, status: string, needsPreparation: boolean, payments: { received: number, total: number } } | null
}
const props = defineProps<{ client: { id: string, stage: string, version: number, salesOwnerId: string | null }, offers: Planned[] }>()
const emit = defineEmits<{ changed: [] }>()
const { t, locale } = useI18n()
const toasts = useToasts()
const me = useMe()
const finance = computed(() => !!me.value?.canViewFinance)
const accounting = computed(() => !!me.value?.canManageAccounting)
interface QuoteItem { id: string, status: QuoteStatus, expired: boolean, number: string | null, revision: number, version: number, currency: string, total: string | null, complete: boolean, plannedProject: { id: string } | null }
const [{ data: quotes }, { data: areas }, { data: people }] = await Promise.all([
  // Only asked for with the flag: without it the route answers 403.
  useRead<{ items: QuoteItem[] }>('/api/v1/quotes', { query: { clientId: props.client.id, limit: 200 }, default: () => ({ items: [] }), immediate: accounting.value }),
  useRead<{ id: string, name: string, kind: string, archivedAt: string | null }[]>('/api/v1/areas', { default: () => [] }),
  useRead<{ id: string, name: string }[]>('/api/v1/users', { default: () => [] }),
])
const quotesOf = (p: Planned) => quotes.value.items.filter(q => q.plannedProject?.id === p.id)
const creatingQuote = ref<string | null>(null)
async function createQuote(p: Planned) {
  creatingQuote.value = p.id
  try {
    const q = await $fetch<{ id: string }>('/api/v1/quotes' as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { clientId: props.client.id, plannedProjectId: p.id, currency: p.currency, ...(p.templateId ? { fromTemplate: true } : {}) } })
    await navigateTo(docLink(`/accounting/quotes/${q.id}`, `/clients/${props.client.id}`))
  }
  catch (e) { toasts.error(e) }
  finally { creatingQuote.value = null }
}
const REASONS = LOST_REASONS
const items = computed(() => props.offers)
const stack = (k: Planned['stack']) => items.value.filter(p => p.stack === k)
const pct = (p: string) => Number(p).toLocaleString(locale.value, { maximumFractionDigits: 3 })
const ago = (d: string) => Math.max(0, Math.round((Date.parse(todayInTz(tz.value)) - Date.parse(d)) / 86_400_000))
const tz = useTz()
const pinUndo = useClientUndo()
// A client's project lives in a business area, never in someone's personal one.
const usableAreas = computed(() => areas.value.filter(a => !a.archivedAt && a.kind === 'business'))

const blank = () => ({ name: '', description: '', hours: '', expectedOn: '', amount: '', templateId: '' })
const form = reactive(blank())
const showNew = ref(false)
const editing = ref<string | null>(null)
const edit = reactive(blank())
const acting = ref<{ id: string, kind: 'win' | 'lose' } | null>(null)
const win = reactive({ areaId: '', ownerId: '', startDate: '', acceptQuote: false })
// The sent quote of an offer that winning may mark as accepted (accounting flag only).
const sentQuoteOf = (p: Planned) => quotesOf(p).find(q => q.status === 'sent')
// Winning with a template (project-templates OR-4): the planned project's budget wins over the template's.
const winTemplate = ref<TemplateChoice>({ templateId: '', startDate: '', roles: {} })
const lose = reactive({ reason: '', note: '' })
const offerMove = ref(false)
/** Closed offers whose «Document de la proposta» was opened (fetched only then). */
const docsOpen = reactive(new Set<string>())

const minutes = (h: string) => (h.trim() === '' ? null : Math.round(Number(h.replace(',', '.')) * 60))
const hoursOf = (m: number | null) => (m == null ? '' : String(Math.round((m / 60) * 100) / 100))
const amountOf = (a: string) => (a.trim() === '' ? null : a.trim().replace(',', '.'))
const fields = (f: ReturnType<typeof blank>) => ({ name: f.name, description: f.description || null, estimatedMinutes: minutes(f.hours), expectedOn: f.expectedOn || null, templateId: f.templateId || null, ...(finance.value ? { estimatedAmount: amountOf(f.amount) } : {}) })

/** After a send, win or lose: «Desfés» reverts it through the client's feed (a won offer is never undone). */
async function run(fn: () => Promise<unknown>, undo?: { id: string, action: 'offer_sent' | 'offer_lost' }) {
  try {
    await fn()
    const revert = undo ? await pinUndo(props.client.id, e => e.action === undo.action && e.resourceId === undo.id) : null
    toasts.success(t('common.saved'), revert ? { action: { label: t('crm.undo'), run: async () => { try { await revert(); emit('changed') } catch (e) { toasts.error(e) } } } } : undefined)
    emit('changed')
    return true
  }
  catch (e) { toasts.error(e); return false }
}
async function create() {
  if (await run(() => $fetch<unknown>(`/api/v1/clients/${props.client.id}/planned-projects` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: fields(form) }))) {
    Object.assign(form, blank()); showNew.value = false
  }
}
function startEdit(p: Planned) {
  editing.value = p.id
  Object.assign(edit, { name: p.name, description: p.description ?? '', hours: hoursOf(p.estimatedMinutes), expectedOn: p.expectedOn ?? '', amount: p.estimatedAmount ?? '', templateId: p.templateId ?? '' })
}
async function saveEdit(p: Planned) {
  if (await run(() => $fetch<unknown>(`/api/v1/planned-projects/${p.id}` as string, { method: 'PATCH', body: { version: p.version, ...fields(edit) } }))) editing.value = null
}
async function send(p: Planned) {
  if (await run(() => $fetch<unknown>(`/api/v1/planned-projects/${p.id}/send` as string, { method: 'POST', body: { version: p.version } }), { id: p.id, action: 'offer_sent' })) {
    offerMove.value = props.client.stage === 'prospect' || props.client.stage === 'talking'
  }
}
async function moveClient() {
  if (await run(() => $fetch<unknown>(`/api/v1/clients/${props.client.id}/stage` as string, { method: 'POST', body: { stage: 'proposal_sent', version: props.client.version } }))) offerMove.value = false
}
function startAct(p: Planned, kind: 'win' | 'lose') {
  acting.value = acting.value?.id === p.id && acting.value.kind === kind ? null : { id: p.id, kind }
  Object.assign(win, { areaId: usableAreas.value[0]?.id ?? '', ownerId: props.client.salesOwnerId ?? me.value?.id ?? '', startDate: p.expectedOn ?? '', acceptQuote: false })
  winTemplate.value = { templateId: '', startDate: '', roles: {} }
  Object.assign(lose, { reason: '', note: '' })
}
const acceptBody = (p: Planned) => {
  const q = win.acceptQuote ? sentQuoteOf(p) : undefined
  return q ? { acceptQuote: { id: q.id, version: q.version } } : {}
}
async function saveWin(p: Planned) {
  if (await run(() => $fetch<unknown>(`/api/v1/planned-projects/${p.id}/win` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: {
    version: p.version, areaId: win.areaId, ownerId: win.ownerId || null,
    ...(p.templateId ? { startDate: win.startDate } : winTemplate.value.templateId ? { template: { id: winTemplate.value.templateId, startDate: winTemplate.value.startDate || null, roles: winTemplate.value.roles } } : {}),
    ...acceptBody(p),
  } }))) acting.value = null
}
/** «Prepara el projecte» first: the screen gets what the dialog decided and creates the project from there. */
function prepare(p: Planned) {
  const q = win.acceptQuote ? sentQuoteOf(p) : undefined
  return navigateTo({ path: `/planned-projects/${p.id}/prepare`, query: { client: props.client.id, area: win.areaId, owner: win.ownerId, start: win.startDate, ...(q ? { quote: q.id, quoteVersion: String(q.version) } : {}) } })
}
// The win form sits in a v-for (a template ref there would be an array): check the button's own form.
function prepareIfValid(p: Planned, e: Event) { if ((e.currentTarget as HTMLButtonElement).form?.reportValidity()) prepare(p) }
async function saveLose(p: Planned) {
  if (await run(() => $fetch<unknown>(`/api/v1/planned-projects/${p.id}/lose` as string, { method: 'POST', body: { version: p.version, lostReason: lose.reason, lostNote: lose.note || null } }), { id: p.id, action: 'offer_lost' })) acting.value = null
}
const archive = (p: Planned) => run(() => $fetch<unknown>(`/api/v1/planned-projects/${p.id}/archive` as string, { method: 'POST', body: { version: p.version } }))
const open = (p: Planned) => p.status === 'idea' || p.status === 'sent'
</script>

<template>
  <section class="flex flex-col gap-3" aria-labelledby="h-offers">
    <div class="flex flex-wrap items-center gap-3">
      <h2 id="h-offers" class="text-lg font-bold mr-auto">{{ t('planned.title') }}</h2>
      <button type="button" class="btn btn-sm gap-2" :aria-expanded="showNew" aria-controls="new-planned" @click="showNew = !showNew"><AppIcon name="plus" :size="16" />{{ t('planned.new') }}</button>
    </div>
    <p v-if="offerMove" class="flex flex-wrap items-center gap-3 text-sm rounded-field border border-(--edge) bg-[var(--tone-sand)] px-3 py-2" role="status">
      <span>{{ t('planned.offerMove') }}</span>
      <button type="button" class="btn btn-xs btn-primary" @click="moveClient">{{ t('planned.moveClient') }}</button>
      <button type="button" class="btn btn-xs btn-ghost" @click="offerMove = false">{{ t('planned.notNow') }}</button>
    </p>
    <form v-if="showNew" id="new-planned" class="unfold grid sm:grid-cols-2 gap-3 border border-[var(--line)] rounded-box p-3 bg-base-100" v-submit="create">
      <PlannedFields v-model="form" :finance="finance" id-prefix="new-offer" />
      <div class="sm:col-span-2 flex gap-2"><button class="btn btn-primary btn-sm">{{ t('common.save') }}</button><button type="button" class="btn btn-ghost btn-sm" @click="showNew = false">{{ t('common.cancel') }}</button></div>
    </form>
    <p v-if="!stack('to_prepare').length && !stack('open').length" class="rounded-box border border-dashed border-(--edge) p-4 text-sm muted">{{ t('crm.rec.noOpenOffers') }}</p>
    <template v-for="k in (['to_prepare', 'open'] as const)" :key="k">
      <template v-if="stack(k).length">
        <h3 :id="`h-stack-${k}`" class="font-bold inline-flex items-center gap-1.5 mt-1"><AppIcon v-if="k === 'to_prepare'" name="check" :size="15" />{{ t(`crm.rec.stack.${k}`) }} <span class="muted font-normal">· {{ stack(k).length }}</span></h3>
        <article v-for="p in stack(k)" :key="p.id" class="rounded-box border border-(--edge) bg-base-100 p-3.5 flex flex-col gap-2" :class="{ 'border-l-4 border-l-[var(--tone-sage)]': k === 'to_prepare' }" :aria-labelledby="`of-${p.id}`">
          <div class="flex flex-wrap items-center gap-2 text-meta">
            <span class="badge badge-sm border-(--edge)" :class="p.templateId ? 'bg-[var(--tone-lilac)]' : 'bg-base-200'">{{ p.templateId ? p.templateName ?? t('offer.serviceHidden') : t('crm.rec.noService') }}</span>
            <span class="font-semibold">{{ t(`planned.status.${p.status}`) }}<template v-if="p.status === 'sent' && p.sentOn"> {{ ago(p.sentOn) === 0 ? t('due.today').toLowerCase() : t('crm.daysAgo', { n: ago(p.sentOn) }, ago(p.sentOn)).toLowerCase() }}</template></span>
            <span v-if="finance" class="ml-auto num font-bold text-sm" :class="{ 'muted font-normal': !p.estimatedAmount }">{{ p.estimatedAmount ? formatMoney(p.estimatedAmount, p.currency, locale) : t('crm.noAmount') }}</span>
          </div>
          <h4 :id="`of-${p.id}`" class="font-bold break-words">{{ p.name }}</h4>
          <p v-if="p.expectedOn || p.estimatedMinutes != null" class="text-meta muted flex flex-wrap gap-x-3">
            <span v-if="p.expectedOn">{{ t('planned.expected') }}: <DueDate :date="p.expectedOn" closed /></span>
            <span v-if="p.estimatedMinutes != null">{{ t('planned.hours') }}: <span class="num">{{ hoursOf(p.estimatedMinutes) }} h</span></span>
          </p>
          <div v-if="p.descriptionHtml && editing !== p.id" class="prose prose-sm max-w-none" v-html="p.descriptionHtml" />
          <div v-if="p.plan.length" class="flex flex-col gap-1">
            <p class="text-meta font-semibold muted">{{ t('offer.paymentPlan') }}</p>
            <ol class="flex rounded-field overflow-hidden border border-(--edge)" :aria-label="t('crm.rec.planOf', { name: p.name })">
              <li v-for="(x, i) in p.plan" :key="i" class="px-2 py-1.5 text-meta flex flex-col min-w-0 bg-base-200/60" :class="{ 'border-l border-(--edge)': i }" :style="{ flex: `${Number(x.percent)} 1 0` }">
                <b class="num">{{ pct(x.percent) }} %<template v-if="x.amount"> · {{ formatMoney(x.amount, p.currency, locale) }}</template></b>
                <span class="muted truncate">{{ x.label }}</span>
              </li>
            </ol>
          </div>
          <p v-if="k === 'to_prepare' && p.project" class="text-meta muted">{{ t('crm.rec.payments', { n: p.project.payments.received, total: p.project.payments.total }) }}</p>
              <ul v-if="accounting && quotesOf(p).length" class="text-sm flex flex-wrap gap-x-4 gap-y-1" :aria-label="t('planned.quotes', { name: p.name })">
                <li v-for="q in quotesOf(p)" :key="q.id" class="inline-flex items-center gap-2">
                  <NuxtLink :to="docLink(`/accounting/quotes/${q.id}`, `/clients/${client.id}`)" class="link">{{ q.number ? `${q.number}${q.revision > 1 ? ` · v${q.revision}` : ''}` : t('accounting.quotes.draftTitle') }}</NuxtLink>
                  <QuoteStatusBadge :status="q.status" :expired="q.expired" small />
                  <span class="num">{{ q.complete ? formatMoney(q.total, q.currency, locale) : t('accounting.quotes.incomplete') }}</span>
                </li>
              </ul>
          <PlannedDocument :planned-id="p.id" :name="p.name" :can-link="accounting" />
              <form v-if="editing === p.id" class="grid sm:grid-cols-2 gap-3 border border-[var(--line)] rounded-box p-3" v-submit="() => saveEdit(p)">
                <PlannedFields v-model="edit" :finance="finance" :id-prefix="`edit-${p.id}`" />
                <div class="sm:col-span-2 flex gap-2"><button class="btn btn-primary btn-sm">{{ t('common.save') }}</button><button type="button" class="btn btn-ghost btn-sm" @click="editing = null">{{ t('common.cancel') }}</button></div>
              </form>
          <div v-else class="flex flex-wrap gap-1.5 items-center">
            <template v-if="k === 'to_prepare' && p.project">
              <NuxtLink :to="`/projects/${p.project.id}/prepare`" class="btn btn-primary btn-sm" :aria-label="`${t('crm.rec.prepare')}: ${p.name}`">{{ t('crm.rec.prepare') }}<AppIcon name="right" :size="14" /></NuxtLink>
              <NuxtLink :to="`/projects/${p.project.id}`" class="btn btn-ghost btn-sm">{{ t('planned.openProject') }}</NuxtLink>
            </template>
            <template v-if="open(p)">
              <button v-if="p.status === 'idea'" type="button" class="btn btn-sm" @click="send(p)" :aria-label="`${t('planned.send')}: ${p.name}`">{{ t('planned.send') }}</button>
              <button type="button" class="btn btn-sm" :class="p.status === 'sent' ? 'btn-primary' : ''" :aria-expanded="acting?.id === p.id && acting.kind === 'win'" @click="startAct(p, 'win')" :aria-label="`${t('planned.win')}: ${p.name}`"><AppIcon name="check" :size="14" />{{ t('planned.win') }}</button>
              <button type="button" class="btn btn-ghost btn-sm" :aria-expanded="acting?.id === p.id && acting.kind === 'lose'" @click="startAct(p, 'lose')" :aria-label="`${t('planned.lose')}: ${p.name}`">{{ t('planned.lose') }}</button>
              <button type="button" class="btn btn-ghost btn-sm" @click="startEdit(p)" :aria-label="`${t('common.edit')}: ${p.name}`">{{ t('common.edit') }}</button>
              <button v-if="accounting" type="button" class="btn btn-ghost btn-sm" :disabled="creatingQuote === p.id" @click="createQuote(p)" :aria-label="`${t('planned.createQuote')}: ${p.name}`"><AppIcon name="invoice" :size="14" />{{ t('planned.createQuote') }}</button>
              <button type="button" class="btn btn-ghost btn-sm" @click="archive(p)" :aria-label="`${t('planned.archive')}: ${p.name}`">{{ t('planned.archive') }}</button>
            </template>
          </div>
              <form v-if="acting?.id === p.id && acting.kind === 'win'" class="grid sm:grid-cols-2 gap-3 border border-[var(--line)] rounded-box p-3" v-submit="() => saveWin(p)">
                <p class="sm:col-span-2 text-sm">{{ p.templateId ? t('offer.winHelp', { service: p.templateName ?? t('offer.serviceHidden') }) : finance ? t('planned.winHelp') : t('planned.winHelpNoFinance') }}</p>
                <label v-if="p.templateId" class="form-control sm:col-span-2"><span class="label">{{ t('offer.startDate') }}</span>
                  <input v-model="win.startDate" type="date" required class="input input-sm w-full sm:w-56" :aria-describedby="`start-help-${p.id}`">
                  <span :id="`start-help-${p.id}`" class="text-meta muted">{{ t('offer.startDateHelp') }}</span>
                </label>
                <label class="form-control"><span class="label">{{ t('planned.area') }}</span>
                  <select v-model="win.areaId" required class="select select-sm w-full"><option v-for="a in usableAreas" :key="a.id" :value="a.id">{{ a.name }}</option></select>
                </label>
                <label class="form-control"><span class="label">{{ t('planned.owner') }}</span>
                  <select v-model="win.ownerId" required class="select select-sm w-full"><option v-for="u in people" :key="u.id" :value="u.id">{{ u.name }}</option></select>
                </label>
                <TemplatePicker v-if="!p.templateId" v-model="winTemplate" :id-prefix="`win-${p.id}`" planned :area-id="win.areaId" :name="p.name" :client-id="client.id" :currency="p.currency" />
                <label v-if="accounting && sentQuoteOf(p)" class="sm:col-span-2 flex items-start gap-2 text-sm cursor-pointer">
                  <input v-model="win.acceptQuote" type="checkbox" class="checkbox checkbox-sm mt-0.5">
                  <span>{{ t('offer.acceptQuote', { number: sentQuoteOf(p)!.number ?? t('accounting.quotes.draftTitle') }) }}</span>
                </label>
                <div v-if="p.templateId" class="sm:col-span-2 flex flex-wrap gap-2">
                  <button type="button" class="btn btn-primary btn-sm" @click="prepareIfValid(p, $event)">{{ t('offer.prepareNow') }}<AppIcon name="right" :size="14" /></button>
                  <button class="btn btn-sm">{{ t('offer.winLater') }}</button>
                  <button type="button" class="btn btn-ghost btn-sm" @click="acting = null">{{ t('common.cancel') }}</button>
                </div>
                <div v-else class="sm:col-span-2 flex gap-2"><button class="btn btn-primary btn-sm">{{ t('planned.createProject') }}</button><button type="button" class="btn btn-ghost btn-sm" @click="acting = null">{{ t('common.cancel') }}</button></div>
              </form>
              <form v-if="acting?.id === p.id && acting.kind === 'lose'" class="grid sm:grid-cols-2 gap-3 border border-[var(--line)] rounded-box p-3" v-submit="() => saveLose(p)">
                <label class="form-control"><span class="label">{{ t('pipeline.lostReason') }}</span>
                  <select v-model="lose.reason" required class="select select-sm w-full"><option value="" disabled>—</option><option v-for="r in REASONS" :key="r" :value="r">{{ t(`pipeline.reason.${r}`) }}</option></select>
                </label>
                <label class="form-control"><span class="label">{{ t('pipeline.lostNote') }}</span><input v-model="lose.note" maxlength="2000" class="input input-sm w-full"></label>
                <div class="sm:col-span-2 flex gap-2"><button class="btn btn-primary btn-sm">{{ t('planned.markLost') }}</button><button type="button" class="btn btn-ghost btn-sm" @click="acting = null">{{ t('common.cancel') }}</button></div>
              </form>
        </article>
      </template>
    </template>
    <template v-if="stack('closed').length">
      <h3 class="font-bold mt-1">{{ t('crm.rec.stack.closed') }} <span class="muted font-normal">· {{ stack('closed').length }}</span></h3>
      <ul class="rounded-box border border-(--edge) bg-base-100 divide-y divide-(--line)">
        <li v-for="p in stack('closed')" :key="p.id" class="p-3 flex flex-wrap items-center gap-x-3 gap-y-1">
          <div class="min-w-0 flex-1">
            <p class="font-semibold break-words">{{ p.name }}</p>
            <p class="text-meta muted flex flex-wrap gap-x-2">
              <b class="text-base-content">{{ t(`planned.status.${p.status}`) }}</b>
              <span v-if="p.templateName">{{ p.templateName }}</span>
              <span v-if="finance && p.estimatedAmount" class="num">{{ formatMoney(p.estimatedAmount, p.currency, locale) }}</span>
              <span v-if="p.status === 'lost' && p.lostReason">{{ t('crm.reason', { reason: t(`pipeline.reason.${p.lostReason}`) }) }}<template v-if="p.lostNote"> · «{{ p.lostNote }}»</template></span>
              <span v-if="p.project?.payments.total">{{ t('crm.rec.payments', { n: p.project.payments.received, total: p.project.payments.total }) }}</span>
            </p>
          </div>
          <NuxtLink v-if="p.project" :to="`/projects/${p.project.id}`" class="btn btn-sm" :aria-label="`${t('planned.openProject')}: ${p.name}`">{{ t('planned.openProject') }}<AppIcon name="right" :size="14" /></NuxtLink>
          <button v-else-if="p.status === 'lost'" type="button" class="btn btn-ghost btn-sm" @click="archive(p)" :aria-label="`${t('planned.archive')}: ${p.name}`">{{ t('planned.archive') }}</button>
          <!-- The proposal's document stays reachable once the offer is closed; loaded only when opened. -->
          <details class="basis-full text-sm" @toggle="e => { if ((e.target as HTMLDetailsElement).open) docsOpen.add(p.id) }">
            <summary class="cursor-pointer muted">{{ t('planned.document.title') }}<span class="sr-only">: {{ p.name }}</span></summary>
            <PlannedDocument v-if="docsOpen.has(p.id)" :planned-id="p.id" :name="p.name" :can-link="accounting" />
          </details>
        </li>
      </ul>
    </template>
  </section>
</template>

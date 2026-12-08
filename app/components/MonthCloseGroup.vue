<script setup lang="ts">
// One month-close group (client × issuing company × currency) in detail: what the server says should be invoiced, what
// stops closing it, the month's fixed amounts, and the actions of its state. Every figure comes from the API.
interface Ref { id: string, name: string }
export interface GroupKey { clientId: string, legalEntityId: string | null, currency: string }
interface Blocker { code: 'needs_review' | 'timer_running' | 'unpriced' | 'hidden_projects', count: number, name?: string, taskId?: string, taskTitle?: string, projectName?: string }
interface Group {
  month: string, key: GroupKey, client: Ref, legalEntity: Ref | null, currency: string, status: 'draft' | 'closed' | 'sent', id: string | null, version: number | null
  hours: { project: Ref, rateId: string | null, hourlyAmount: string | null, sessions: number, billedSeconds: number, amount: string }[]
  fixed: { project: Ref, agreed: string | null, sent: string, pending: string | null, amount: string | null, reason: string | null }[]
  costs: { project: Ref, id: string | null, description: string, incurredOn: string | null, amount: string }[]
  bank: { project: Ref, fee: string, includedSeconds: number, carriedSeconds: number, usedSeconds: number, expiredSeconds: number, overSeconds: number }[]
  nonBillable: { sessions: number, seconds: number }
  total: string, complete: boolean, canClose: boolean, blockers: Blocker[]
  closedAt: string | null, closedBy: Ref | null, sentAt: string | null, externalRef: string | null, externalDate: string | null
  invoice: { id: string, number: string | null, status: 'draft' | 'issued' | 'cancelled' } | null
}

const props = defineProps<{ month: string, monthLabel: string, groupKey: GroupKey }>()
const emit = defineEmits<{ changed: [], close: [] }>()
const { t } = useI18n()
const { money, day } = useFormat()
const toasts = useToasts()
const { ask, confirm } = useConfirm()
const { sheetLink } = useTaskSheet()
const me = useMe()
const heading = ref<HTMLElement>()
const sentDialog = ref<HTMLDialogElement>()
const sentOpener = ref<HTMLButtonElement>()
const busy = ref(false)
defineExpose({ focus: () => heading.value?.focus() })
/** After a change of state the button that was pressed is gone: the focus goes back to the group's heading. */
const refocus = () => nextTick(() => heading.value?.focus())
// Opened from the list: the reader lands on the group (its data is loaded by now: the setup awaited it).
onMounted(() => heading.value?.focus())

const query = computed(() => ({ month: props.month, clientId: props.groupKey.clientId, currency: props.groupKey.currency, ...(props.groupKey.legalEntityId ? { legalEntityId: props.groupKey.legalEntityId } : {}) }))
const { data: g, refresh, error } = await useFetch<Group>('/api/v1/month-closes/group', { query })
const title = computed(() => g.value ? [g.value.client.name, g.value.legalEntity?.name ?? t('monthClose.noEntity'), g.value.currency].join(' · ') : '')
const projectName = (p: Ref) => p.name || t('monthClose.detail.privateProject')
const hours = (s: number) => formatDuration(s)

// The month's amount of each fixed-price project, edited here and saved one by one.
const drafts = reactive<Record<string, { amount: string, reason: string }>>({})
watch(g, (v) => {
  for (const f of v?.fixed ?? []) drafts[f.project.id] = { amount: f.amount ?? '', reason: f.reason ?? '' }
}, { immediate: true })

async function saveFixed(projectId: string, remove = false) {
  const d = drafts[projectId]!
  try {
    const r = await $fetch<{ overPending: boolean }>('/api/v1/month-closes/fixed-amounts' as string, {
      method: 'PUT', headers: { 'Idempotency-Key': newKey() },
      body: { month: props.month, projectId, amount: remove || !d.amount ? null : toApiAmount(d.amount), reason: d.reason },
    })
    toasts.success(r.overPending ? `${t('monthClose.detail.saved')} ${t('monthClose.detail.overPending')}` : t('monthClose.detail.saved'))
  }
  catch (e) { toasts.error(e) }
  await refresh()
  emit('changed')
}

function blockerText(b: Blocker) {
  return t(`monthClose.blockers.${b.code}`, { name: b.name ?? '', task: b.taskTitle ?? t('common.hidden'), project: b.projectName ?? '', n: b.count }, b.count)
}

async function close() {
  if (!g.value || busy.value) return
  busy.value = true
  try {
    // The server's preview first: if something appeared meanwhile, it shows up here instead of failing.
    const p = await $fetch<Group>('/api/v1/month-closes/close' as string, { method: 'POST', body: { ...props.groupKey, month: props.month, preview: true } })
    g.value = p
    if (p.blockers.length) return
    const ok = await confirm({
      title: t('monthClose.actions.closeTitle', { month: props.monthLabel, client: p.client.name }),
      text: `${t('monthClose.total')}: ${money(p.total, p.currency)}. ${t('monthClose.actions.closeHelp')}`,
      confirmLabel: t('monthClose.actions.confirmClose'),
    })
    if (!ok) return
    g.value = await $fetch<Group>('/api/v1/month-closes/close' as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { ...props.groupKey, month: props.month } })
    toasts.success(t('monthClose.actions.closed', { client: p.client.name }))
    void refocus()
    emit('changed')
  }
  catch (e) {
    toasts.error(e)
    await refresh()
  }
  finally { busy.value = false }
}

// The invoice made from a closed month (accounting-invoicing OR-9): a draft or an issued one stands; a cancelled one
// leaves room for a new one once the month is no longer «sent».
const liveInvoice = computed(() => (g.value?.invoice && g.value.invoice.status !== 'cancelled' ? g.value.invoice : null))
const invoiceLabel = (i: NonNullable<Group['invoice']>) => i.status === 'draft' ? t('monthClose.actions.invoiceDraft')
  : t(i.status === 'cancelled' ? 'monthClose.actions.invoiceCancelled' : 'monthClose.actions.invoiceNumber', { number: i.number ?? '' })
const canInvoice = computed(() => !!me.value?.canManageAccounting && g.value?.status === 'closed' && !liveInvoice.value && !!g.value.legalEntity)

async function createInvoice() {
  if (!g.value?.id || busy.value) return
  busy.value = true
  try {
    const inv = await $fetch<{ id: string }>(`/api/v1/month-closes/${g.value.id}/invoice` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() } })
    toasts.success(t('monthClose.actions.invoiceCreated'))
    emit('changed')
    await navigateTo(docLink(`/accounting/invoices/${inv.id}`, '/finance?tab=close'))
  }
  catch (e) {
    toasts.error(e)
    await refresh()
  }
  finally { busy.value = false }
}

async function reopen() {
  if (!g.value?.id) return
  const a = await ask({
    title: t('monthClose.actions.reopenTitle', { month: props.monthLabel, client: g.value.client.name }),
    text: liveInvoice.value?.status === 'draft' ? `${t('monthClose.actions.reopenHelp')} ${t('monthClose.actions.reopenDraft')}` : t('monthClose.actions.reopenHelp'),
    confirmLabel: t('monthClose.actions.reopen'), danger: true,
    reason: { label: t('monthClose.actions.reopenReason'), required: true },
  })
  if (!a.ok) return
  try {
    g.value = await $fetch<Group>(`/api/v1/month-closes/${g.value.id}/reopen` as string, { method: 'POST', body: { version: g.value.version, reason: a.reason } })
    toasts.success(t('monthClose.actions.reopened'))
    void refocus()
    emit('changed')
  }
  catch (e) {
    toasts.error(e)
    await refresh()
  }
}

const sent = reactive({ externalRef: '', externalDate: '' })
function openSent() {
  sent.externalRef = g.value?.externalRef ?? ''
  sent.externalDate = g.value?.externalDate ?? ''
  sentDialog.value?.showModal()
}
async function markSent() {
  if (!g.value?.id) return
  try {
    g.value = await $fetch<Group>(`/api/v1/month-closes/${g.value.id}/sent` as string, {
      method: 'POST', body: { version: g.value.version, externalRef: sent.externalRef || null, externalDate: sent.externalDate || null },
    })
    sentDialog.value?.close()
    toasts.success(t('monthClose.actions.sentDone'))
    void refocus()
    emit('changed')
  }
  catch (e) {
    toasts.error(e)
    await refresh()
  }
}
async function unsend() {
  if (!g.value?.id || !(await confirm({ title: t('monthClose.actions.unsend'), confirmLabel: t('monthClose.actions.unsend') }))) return
  try {
    g.value = await $fetch<Group>(`/api/v1/month-closes/${g.value.id}/sent` as string, { method: 'DELETE', query: { version: g.value.version } })
    toasts.success(t('monthClose.actions.unsent'))
    void refocus()
    emit('changed')
  }
  catch (e) {
    toasts.error(e)
    await refresh()
  }
}
</script>

<template>
  <section class="card bg-base-100" :aria-labelledby="g ? 'month-close-group-title' : undefined">
    <div class="card-body gap-5">
      <LoadError v-if="error" @retry="refresh()" />
      <template v-else-if="g">
        <header class="flex flex-wrap items-start gap-3">
          <div class="flex-1 min-w-0">
            <h2 id="month-close-group-title" ref="heading" tabindex="-1" class="section-title">{{ title }}</h2>
            <p class="text-sm muted mt-1">
              <span class="badge badge-sm mr-1" :class="{ 'badge-success': g.status === 'sent', 'badge-info': g.status === 'closed' }">{{ t(`monthClose.status.${g.status}`) }}</span>
              <template v-if="g.closedBy && g.closedAt">{{ t('monthClose.detail.closedBy', { name: g.closedBy.name, date: day(g.closedAt) }) }}</template>
              <template v-if="g.status === 'sent' && g.sentAt"> {{ t('monthClose.detail.sentInfo', { date: day(g.sentAt) }) }}</template>
              <template v-if="g.externalRef"> {{ t('monthClose.detail.externalRef', { ref: g.externalRef }) }}<template v-if="g.externalDate"> {{ t('monthClose.detail.externalDate', { date: day(g.externalDate) }) }}</template></template>
            </p>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" @click="emit('close')">{{ t('monthClose.detail.close') }}</button>
        </header>

        <div v-if="g.blockers.length" role="alert" class="rounded-box border-2 border-[var(--late)] p-3 flex flex-col gap-1 text-sm">
          <p class="font-bold">{{ t('monthClose.blockers.title') }}</p>
          <ul class="list-disc pl-5">
            <li v-for="(b, i) in g.blockers" :key="i">
              <NuxtLink v-if="b.taskId" :to="sheetLink(b.taskId)" class="link">{{ blockerText(b) }}</NuxtLink>
              <template v-else>{{ blockerText(b) }}</template>
            </li>
          </ul>
        </div>

        <section>
          <h3 id="mc-hours" class="font-semibold mb-1">{{ t('monthClose.detail.hours') }}</h3>
          <p v-if="!g.hours.length" class="text-sm muted">{{ t('monthClose.detail.none') }}</p>
          <!-- Scrolls sideways on a phone: focusable, so the keyboard can scroll it too. -->
          <div v-else class="overflow-x-auto" tabindex="0" role="region" aria-labelledby="mc-hours">
            <table class="table table-sm">
              <thead><tr><th>{{ t('monthClose.detail.project') }}</th><th class="text-right">{{ t('monthClose.detail.sessions') }}</th><th class="text-right">{{ t('monthClose.detail.billed') }}</th><th class="text-right">{{ t('monthClose.detail.price') }}</th><th class="text-right">{{ t('monthClose.detail.amount') }}</th></tr></thead>
              <tbody>
                <tr v-for="h in g.hours" :key="`${h.project.id}-${h.rateId}`">
                  <td>{{ projectName(h.project) }}</td>
                  <td class="text-right num">{{ h.sessions }}</td>
                  <td class="text-right num">{{ hours(h.billedSeconds) }}</td>
                  <td class="text-right num whitespace-nowrap">{{ h.hourlyAmount ? t('finance.perHour', { amount: money(h.hourlyAmount, g.currency) }) : '—' }}</td>
                  <td class="text-right num font-semibold whitespace-nowrap">{{ money(h.amount, g.currency) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-if="g.nonBillable.sessions" class="text-meta muted mt-1">{{ t('monthClose.detail.nonBillable', { n: g.nonBillable.sessions, hours: hours(g.nonBillable.seconds) }, g.nonBillable.sessions) }}</p>
        </section>

        <section aria-labelledby="mc-fixed">
          <h3 id="mc-fixed" class="font-semibold mb-1">{{ t('monthClose.detail.fixed') }}</h3>
          <p v-if="!g.fixed.length" class="text-sm muted">{{ t('monthClose.detail.none') }}</p>
          <ul v-else class="rows">
            <li v-for="f in g.fixed" :key="f.project.id" class="flex flex-col gap-2 py-2">
              <div class="flex flex-wrap gap-x-4 gap-y-1 items-baseline">
                <span class="font-semibold flex-1 min-w-40">{{ projectName(f.project) }}</span>
                <template v-if="g.status === 'draft'">
                  <span class="text-sm"><span class="muted">{{ t('monthClose.detail.agreed') }}:</span> <span class="num">{{ money(f.agreed, g.currency) }}</span></span>
                  <span class="text-sm"><span class="muted">{{ t('monthClose.detail.sent') }}:</span> <span class="num">{{ money(f.sent, g.currency) }}</span></span>
                  <span class="text-sm"><span class="muted">{{ t('monthClose.detail.pending') }}:</span> <span class="num font-semibold">{{ money(f.pending, g.currency) }}</span></span>
                </template>
                <span v-else class="num font-semibold">{{ money(f.amount, g.currency) }}<span v-if="f.reason" class="font-normal muted"> · {{ f.reason }}</span></span>
              </div>
              <form v-if="g.status === 'draft' && drafts[f.project.id]" class="flex flex-wrap gap-2 items-end" @submit.prevent="saveFixed(f.project.id)">
                <label class="form-control w-32"><span class="label text-xs">{{ t('monthClose.detail.thisMonth') }} ({{ g.currency }})</span>
                  <input v-model="drafts[f.project.id]!.amount" inputmode="decimal" :pattern="AMOUNT_PATTERN" class="input input-sm w-full" :aria-label="`${t('monthClose.detail.thisMonth')}: ${projectName(f.project)}`">
                </label>
                <label class="form-control flex-1 min-w-48"><span class="label text-xs">{{ t('monthClose.detail.reason') }}</span>
                  <input v-model="drafts[f.project.id]!.reason" maxlength="500" :required="!!drafts[f.project.id]!.amount" class="input input-sm w-full" :aria-label="`${t('monthClose.detail.reason')}: ${projectName(f.project)}`">
                </label>
                <button class="btn btn-sm">{{ t('monthClose.detail.save') }}</button>
                <button v-if="f.amount != null" type="button" class="btn btn-sm btn-ghost" @click="saveFixed(f.project.id, true)">{{ t('monthClose.detail.remove') }}<span class="sr-only">: {{ projectName(f.project) }}</span></button>
              </form>
            </li>
          </ul>
        </section>

        <section aria-labelledby="mc-costs">
          <h3 id="mc-costs" class="font-semibold mb-1">{{ t('monthClose.detail.costs') }}</h3>
          <p v-if="!g.costs.length" class="text-sm muted">{{ t('monthClose.detail.none') }}</p>
          <ul v-else class="rows">
            <li v-for="(c, i) in g.costs" :key="c.id ?? i" class="flex flex-wrap gap-x-4 py-1 text-sm">
              <span class="flex-1 min-w-40">{{ c.description }} <span class="muted">· {{ projectName(c.project) }}<template v-if="c.incurredOn"> · {{ day(c.incurredOn) }}</template></span></span>
              <span class="num font-semibold">{{ money(c.amount, g.currency) }}</span>
            </li>
          </ul>
        </section>

        <section v-if="g.bank.length" aria-labelledby="mc-bank">
          <h3 id="mc-bank" class="font-semibold mb-1">{{ t('hourBank.title') }}</h3>
          <ul class="rows">
            <li v-for="b in g.bank" :key="b.project.id" class="flex flex-col gap-0.5 py-1 text-sm">
              <span class="flex flex-wrap gap-x-4"><span class="flex-1 min-w-40 font-semibold">{{ projectName(b.project) }}</span><span class="num font-semibold">{{ money(b.fee, g.currency) }}</span></span>
              <span class="muted">{{ t('hourBank.included') }} {{ hours(b.includedSeconds) }} · {{ t('hourBank.carried') }} {{ hours(b.carriedSeconds) }} · {{ t('hourBank.used') }} {{ hours(b.usedSeconds) }} · {{ t('hourBank.expired') }} {{ hours(b.expiredSeconds) }} · {{ t('hourBank.overShort') }} {{ hours(b.overSeconds) }}</span>
            </li>
          </ul>
        </section>

        <p class="flex flex-wrap items-baseline gap-2 border-t border-(--edge) pt-3">
          <span class="font-semibold">{{ t('monthClose.total') }}</span>
          <span class="num text-2xl font-extrabold">{{ money(g.total, g.currency) }}</span>
          <span v-if="!g.complete" class="badge badge-sm badge-warning">{{ t('monthClose.incomplete') }}</span>
        </p>

        <div class="flex flex-wrap gap-2">
          <button v-if="g.status === 'draft'" type="button" class="btn btn-primary btn-sm" :disabled="!g.canClose" aria-describedby="mc-close-help" @click="close">{{ t('monthClose.actions.close') }}</button>
          <template v-else>
            <a :href="`/api/v1/exports/month-closes/${g.id}/lines.csv`" class="btn btn-sm gap-2" download><AppIcon name="download" :size="16" />{{ t('monthClose.actions.exportLines') }}</a>
            <a :href="`/api/v1/exports/month-closes/${g.id}/detail.csv`" class="btn btn-sm gap-2" download><AppIcon name="download" :size="16" />{{ t('monthClose.actions.exportDetail') }}</a>
            <button v-if="canInvoice" type="button" class="btn btn-primary btn-sm gap-2" :disabled="busy" aria-describedby="mc-invoice-help" @click="createInvoice"><AppIcon name="invoice" :size="16" />{{ t('monthClose.actions.invoiceCreate') }}</button>
            <!-- An issued invoice is the month's «sent»: it is corrected with a credit note, not by hand here. -->
            <template v-if="liveInvoice?.status !== 'issued'">
              <button ref="sentOpener" type="button" class="btn btn-sm" @click="openSent">{{ t('monthClose.actions.markSent') }}</button>
              <button v-if="g.status === 'sent'" type="button" class="btn btn-sm btn-ghost" @click="unsend">{{ t('monthClose.actions.unsend') }}</button>
              <button v-else type="button" class="btn btn-sm btn-ghost" @click="reopen">{{ t('monthClose.actions.reopen') }}</button>
            </template>
          </template>
        </div>
        <p v-if="canInvoice" id="mc-invoice-help" class="text-meta muted -mt-3">{{ t('monthClose.actions.invoiceHelp') }}</p>
        <p v-if="g.invoice" class="text-sm">
          <NuxtLink v-if="me?.canManageAccounting" :to="docLink(`/accounting/invoices/${g.invoice.id}`, '/finance?tab=close')" class="link">{{ invoiceLabel(g.invoice) }}</NuxtLink>
          <template v-else>{{ invoiceLabel(g.invoice) }}</template>
        </p>
        <p v-if="g.status === 'draft'" id="mc-close-help" class="text-meta muted -mt-3">{{ g.blockers.length ? t('monthClose.blockers.title') : g.canClose ? t('monthClose.actions.closeHelp') : t('monthClose.actions.nothing') }}</p>
      </template>
    </div>

    <dialog ref="sentDialog" class="modal" aria-labelledby="mc-sent-title" @close="sentOpener?.focus()">
      <form class="modal-box flex flex-col gap-4 max-w-md" @submit.prevent="markSent">
        <div>
          <h2 id="mc-sent-title" class="section-title">{{ t('monthClose.actions.sentTitle') }}</h2>
          <p class="text-sm muted mt-1">{{ t('monthClose.actions.sentHelp') }}</p>
        </div>
        <label class="form-control"><span class="label">{{ t('monthClose.actions.externalRef') }}</span><input v-model="sent.externalRef" maxlength="100" class="input input-sm w-full" autofocus></label>
        <label class="form-control"><span class="label">{{ t('monthClose.actions.externalDate') }}</span><input v-model="sent.externalDate" type="date" class="input input-sm w-full"></label>
        <div class="modal-action">
          <button type="button" class="btn btn-sm" @click="sentDialog?.close()">{{ t('common.cancel') }}</button>
          <button class="btn btn-primary btn-sm">{{ t('monthClose.actions.confirmSent') }}</button>
        </div>
      </form>
      <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
    </dialog>
  </section>
</template>

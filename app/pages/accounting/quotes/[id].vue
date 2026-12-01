<script setup lang="ts">
// A quote (accounting-invoicing OR-8). A draft: edit the header and lines (the same editor as an invoice; the server
// computes everything), preview the PDF, delete it while it was never sent, or «Envia» (the first sending takes the
// number). Sent: read only; «Revisa» starts the next revision (the current one is kept, read only, under «Revisions»),
// «Marca com a acceptat» (optionally winning the planned project: the real project gets the quote's net as agreed
// amount) or «Marca com a rebutjat». Accepted: «Facturació» makes the invoices, by milestone or whole. Only with the
// accounting flag; anyone else gets a 404, like /accounting.
import type { QuoteDocument, QuoteRevision } from '~/utils/documents'

const { t } = useI18n()
const route = useRoute()
const me = useMe()
const toasts = useToasts()
const { money, day, when } = useFormat()
const { confirm } = useConfirm()
if (!me.value?.canManageAccounting) throw createError({ statusCode: 404, statusMessage: 'not_found' })
const id = computed(() => String(route.params.id))
const { data: quote, error, refresh } = await useFetch<QuoteDocument>(() => `/api/v1/quotes/${id.value}` as string)
const { data: revisions, refresh: refreshRevisions } = await useFetch<QuoteRevision[]>(() => `/api/v1/quotes/${id.value}/revisions` as string, { default: () => [] })
const { data: integrations } = await useFetch<{ key: string, status: string }[]>('/api/v1/integrations', { default: () => [] })
const pdfReady = computed(() => integrations.value.some(i => i.key === 'pdf' && i.status === 'configured_pdf'))
// «Proposa línies» (OR-10) only when this installation has a model on and the quote prices a planned project.
const aiReady = computed(() => integrations.value.some(i => i.key === 'assistant' && i.status === 'configured_assistant'))

const numberLabel = computed(() => (quote.value?.number ? `${quote.value.number}${quote.value.revision > 1 ? ` · v${quote.value.revision}` : ''}` : null))
const title = computed(() => (numberLabel.value ? t('accounting.quotes.numberTitle', { number: numberLabel.value }) : t('accounting.quotes.draftTitle')))
useHead({ title: () => numberLabel.value ?? (quote.value ? t('accounting.quotes.draftOf', { client: quote.value.client.name }) : t('accounting.tabs.quotes')) })

function replaced(q: QuoteDocument) {
  quote.value = q
}

const saving = ref(false)
const editing = ref(false)
async function save(body: Record<string, unknown>) {
  if (!quote.value) return
  saving.value = true
  try {
    replaced(await $fetch<QuoteDocument>(`/api/v1/quotes/${id.value}` as string, { method: 'PATCH', body: { ...body, version: quote.value.version } }))
    toasts.success(t('common.saved'))
  }
  catch (e) { toasts.error(e) }
  finally { saving.value = false }
}

async function remove() {
  if (!quote.value) return
  if (!await confirm({ title: t('accounting.quotes.deleteTitle'), text: t('accounting.quotes.deleteText'), confirmLabel: t('accounting.quotes.delete'), danger: true })) return
  try {
    await $fetch(`/api/v1/quotes/${id.value}` as string, { method: 'DELETE', query: { version: quote.value.version } })
    toasts.success(t('accounting.quotes.deleted'))
    await navigateTo('/accounting')
  }
  catch (e) { toasts.error(e) }
}

// ---- «Revisa»: the sent revision is kept and the quote comes back as a draft (same number)
async function revise() {
  if (!quote.value) return
  if (!await confirm({ title: t('accounting.quotes.reviseTitle', { n: quote.value.revision + 1 }), text: t('accounting.quotes.reviseText'), confirmLabel: t('accounting.quotes.revise') })) return
  try {
    replaced(await $fetch<QuoteDocument>(`/api/v1/quotes/${id.value}` as string, { method: 'PATCH', body: { revise: true, version: quote.value.version } }))
    await refreshRevisions()
    toasts.success(t('accounting.quotes.revised'))
  }
  catch (e) { toasts.error(e) }
}

// ---- PDF (fetched with the session; shown or saved from a blob)
const pdfBusy = ref(false)
async function pdf() {
  const draft = quote.value?.status === 'draft'
  const win = draft ? window.open('', '_blank') : null
  pdfBusy.value = true
  try {
    const res = await fetch(`/api/v1/quotes/${id.value}/pdf`, { credentials: 'same-origin' })
    if (!res.ok) throw { statusCode: res.status, data: await res.json().catch(() => ({})) }
    const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? 'document.pdf'
    const url = URL.createObjectURL(new Blob([await res.blob()], { type: 'application/pdf' }))
    if (win) win.location.href = url
    else {
      if (draft) toasts.warning(t('accounting.pdf.popupBlocked'))
      const a = document.createElement('a')
      a.href = url
      a.download = name
      a.click()
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
  catch (e) {
    win?.close()
    toasts.error(e)
  }
  finally { pdfBusy.value = false }
}

// ---- sending: the dialog asks the server for the default mail (with the number a draft will take)
const sendDialog = ref<{ open: () => Promise<void> }>()
async function sent(doc: unknown) {
  replaced(doc as QuoteDocument)
}
const sentLine = computed(() => {
  const q = quote.value
  if (!q?.sentAt) return t('accounting.quotes.notSent')
  const to = (q.sentTo ?? []).join(', ')
  if (q.sentVia === 'email') return t('accounting.quotes.sentEmail', { when: when(q.sentAt), to })
  return to ? t('accounting.quotes.sentManualTo', { when: when(q.sentAt), to }) : t('accounting.quotes.sentManual', { when: when(q.sentAt) })
})

// ---- the client's answer
const finance = computed(() => !!me.value?.canViewFinance)
const { data: areas } = await useFetch<{ id: string, name: string, kind: string, archivedAt: string | null }[]>('/api/v1/areas', { default: () => [] })
const usableAreas = computed(() => areas.value.filter(a => !a.archivedAt && a.kind === 'business'))
const decideDialog = ref<HTMLDialogElement>()
const decide = reactive({ open: false, kind: 'accept' as 'accept' | 'reject', win: false, areaId: '', reason: '', busy: false })
function openDecide(kind: 'accept' | 'reject') {
  Object.assign(decide, { open: true, kind, win: false, areaId: usableAreas.value[0]?.id ?? '', reason: '', busy: false })
  void nextTick(() => decideDialog.value?.showModal())
}
async function submitDecide() {
  const q = quote.value
  if (!q) return
  decide.busy = true
  try {
    const body = decide.kind === 'accept'
      ? { version: q.version, ...(decide.win ? { winPlanned: true, areaId: decide.areaId } : {}) }
      : { version: q.version, ...(decide.reason.trim() ? { reason: decide.reason.trim() } : {}) }
    replaced(await $fetch<QuoteDocument>(`/api/v1/quotes/${q.id}/${decide.kind}` as string, { method: 'POST', headers: decide.kind === 'accept' ? { 'Idempotency-Key': newKey() } : undefined, body }))
    decideDialog.value?.close()
    toasts.success(t(decide.kind === 'accept' ? (decide.win ? 'accounting.quotes.acceptedWon' : 'accounting.quotes.accepted') : 'accounting.quotes.rejected'))
  }
  catch (e) { toasts.error(e) }
  finally { decide.busy = false }
}
</script>

<template>
  <PageError v-if="error" :error="error" :back="{ to: '/accounting', label: t('accounting.title') }" @retry="refresh()" />
  <div v-else-if="quote" class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="title" :back="{ to: '/accounting', label: t('accounting.title') }">
      {{ quote.client.name }} · {{ quote.legalEntity.name }}
      <template #actions>
        <QuoteStatusBadge :status="quote.status" :expired="quote.expired" />
        <button type="button" class="btn btn-sm" :disabled="!pdfReady || pdfBusy || editing" :aria-describedby="!pdfReady ? 'pdf-unavailable' : editing ? 'quote-unsaved' : undefined" @click="pdf">
          <AppIcon :name="quote.status === 'draft' ? 'invoice' : 'download'" :size="16" />{{ quote.status === 'draft' ? t('accounting.pdf.preview') : t('accounting.pdf.download') }}
        </button>
        <template v-if="quote.status === 'draft'">
          <button v-if="!quote.number" type="button" class="btn btn-ghost btn-sm text-error" @click="remove"><AppIcon name="trash" :size="16" />{{ t('accounting.quotes.delete') }}</button>
          <button type="button" class="btn btn-primary btn-sm" :disabled="editing || !pdfReady" :aria-describedby="!pdfReady ? 'pdf-unavailable' : editing ? 'quote-unsaved' : undefined" @click="sendDialog?.open()">{{ t('accounting.send.action') }}</button>
        </template>
        <template v-else-if="quote.status === 'sent'">
          <button type="button" class="btn btn-sm" @click="revise">{{ t('accounting.quotes.revise') }}</button>
          <button type="button" class="btn btn-sm" @click="openDecide('reject')">{{ t('accounting.quotes.markRejected') }}</button>
          <button type="button" class="btn btn-sm" @click="sendDialog?.open()">{{ t('accounting.quotes.sendAgain') }}</button>
          <button type="button" class="btn btn-primary btn-sm" @click="openDecide('accept')">{{ t('accounting.quotes.markAccepted') }}</button>
        </template>
      </template>
    </PageHeader>
    <p v-if="quote.status === 'draft' && editing" id="quote-unsaved" class="text-sm muted">{{ t('accounting.quotes.saveFirst') }}</p>
    <div v-if="!pdfReady" id="pdf-unavailable" role="note" class="alert alert-warning flex-col items-start gap-1">
      <p class="font-semibold">{{ t('accounting.pdf.unavailableTitle') }}</p>
      <p class="text-sm">{{ t('accounting.quotes.pdfUnavailable') }}</p>
    </div>

    <section class="card bg-base-100" aria-labelledby="h-quote-state">
      <div class="card-body gap-2 text-sm">
        <h2 id="h-quote-state" class="section-title">{{ t('accounting.quotes.stateTitle') }}</h2>
        <p v-if="quote.number">{{ t('accounting.quotes.revisionLine', { number: quote.number, n: quote.revision }) }}</p>
        <p>{{ sentLine }}</p>
        <p v-if="quote.expired" role="note" class="alert alert-warning text-sm">{{ t('accounting.quotes.expiredHelp', { date: day(quote.validUntil) }) }}</p>
        <p v-if="quote.decidedAt">{{ t(quote.status === 'accepted' ? 'accounting.quotes.acceptedOn' : 'accounting.quotes.rejectedOn', { when: when(quote.decidedAt) }) }}<template v-if="quote.rejectReason"> · {{ quote.rejectReason }}</template></p>
        <p v-if="quote.plannedProject">{{ t('accounting.quotes.plannedProject') }}: <NuxtLink :to="`/clients/${quote.client.id}`" class="link">{{ quote.plannedProject.name }}</NuxtLink></p>
        <p v-if="quote.project">{{ t('common.project') }}: <NuxtLink :to="`/projects/${quote.project.id}`" class="link">{{ quote.project.name }}</NuxtLink></p>
        <p v-if="quote.status !== 'draft'" class="muted">{{ t('accounting.quotes.lockedHelp') }}</p>
      </div>
    </section>

    <!-- Once sent, invoicing is what matters; while drafting, the lines come first. -->
    <QuoteBillingPlan v-if="quote.status !== 'draft'" :quote="quote" @changed="replaced" />
    <ShareLinks v-if="quote.status !== 'draft'" :key="`${quote.id}-${quote.revision}`" :base="`/api/v1/quotes/${quote.id}`" />
    <SendDialog v-if="quote.status === 'draft' || quote.status === 'sent'" ref="sendDialog" kind="quote" :base="`/api/v1/quotes/${quote.id}`" :number="numberLabel" @sent="sent" />

    <DocumentEditor kind="quote" :doc="quote" :readonly="quote.status !== 'draft'" :calc-extra="{ quoteId: quote.id }" :saving="saving" :suggest-for="aiReady && quote.plannedProject ? quote.id : undefined" @save="save" @dirty="editing = $event" />
    <QuoteBillingPlan v-if="quote.status === 'draft'" :quote="quote" @changed="replaced" />

    <section v-if="revisions.length" class="card bg-base-100" aria-labelledby="h-revisions">
      <div class="card-body gap-3">
        <div>
          <h2 id="h-revisions" class="section-title">{{ t('accounting.quotes.revisions') }}</h2>
          <p class="text-sm muted mt-1">{{ t('accounting.quotes.revisionsHelp') }}</p>
        </div>
        <ul class="rows">
          <li v-for="r in revisions" :key="r.revision">
            <details>
              <summary class="cursor-pointer text-sm">
                <span class="font-semibold">{{ t('accounting.quotes.revisionN', { n: r.revision }) }}</span>
                · {{ r.issueDate ? day(r.issueDate) : '—' }}
                · <span class="num">{{ money(r.total, r.currency) }}</span>
                <template v-if="r.sentAt"> · {{ t('accounting.quotes.sentOn', { when: when(r.sentAt) }) }}</template>
              </summary>
              <ul class="mt-2 text-sm pl-4">
                <li v-for="(l, i) in r.lines" :key="i" class="flex flex-wrap gap-x-3">
                  <span class="flex-1 min-w-40">{{ l.description }}</span>
                  <span class="num">{{ plainDecimal(l.quantity) }} × {{ money(l.unitPrice, r.currency) }}</span>
                  <span class="num">{{ money(l.base, r.currency) }}</span>
                </li>
              </ul>
              <p class="text-meta muted mt-1">{{ t('accounting.document.net') }}: <span class="num">{{ money(r.netTotal, r.currency) }}</span><template v-if="r.validUntil"> · {{ t('accounting.quotes.validUntilOn', { date: day(r.validUntil) }) }}</template></p>
            </details>
          </li>
        </ul>
      </div>
    </section>

    <Teleport to="body">
      <dialog ref="decideDialog" class="modal" aria-labelledby="decide-title" @close="decide.open = false">
        <form v-if="decide.open" class="modal-box max-w-md flex flex-col gap-4" v-submit="submitDecide">
          <h2 id="decide-title" class="section-title">{{ t(decide.kind === 'accept' ? 'accounting.quotes.acceptTitle' : 'accounting.quotes.rejectTitle', { number: numberLabel ?? '' }) }}</h2>
          <template v-if="decide.kind === 'accept'">
            <p class="text-sm muted">{{ t('accounting.quotes.acceptHelp') }}</p>
            <template v-if="quote.plannedProject">
              <label class="flex items-start gap-2 text-sm">
                <input v-model="decide.win" type="checkbox" class="checkbox checkbox-sm mt-0.5" :disabled="!finance" aria-describedby="decide-win-help">
                <span>{{ t('accounting.quotes.winPlanned', { name: quote.plannedProject.name }) }}</span>
              </label>
              <p id="decide-win-help" class="text-meta muted -mt-2">{{ finance ? t('accounting.quotes.winHelp', { net: money(quote.netTotal, quote.currency) }) : t('accounting.quotes.winNoFinance') }}</p>
              <label v-if="decide.win" class="form-control"><span class="label">{{ t('planned.area') }}</span>
                <select v-model="decide.areaId" required class="select select-sm w-full"><option v-for="a in usableAreas" :key="a.id" :value="a.id">{{ a.name }}</option></select>
              </label>
            </template>
          </template>
          <label v-else class="form-control"><span class="label">{{ t('accounting.quotes.rejectReason') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
            <textarea v-model="decide.reason" maxlength="1000" rows="2" class="textarea textarea-sm w-full" />
          </label>
          <div class="modal-action mt-1">
            <button type="button" class="btn btn-sm" @click="decideDialog?.close()">{{ t('common.cancel') }}</button>
            <button class="btn btn-primary btn-sm" :disabled="decide.busy">{{ t(decide.kind === 'accept' ? 'accounting.quotes.markAccepted' : 'accounting.quotes.markRejected') }}</button>
          </div>
        </form>
        <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
      </dialog>
    </Teleport>
  </div>
</template>

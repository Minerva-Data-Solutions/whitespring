<script setup lang="ts">
// A quote (accounting-invoicing OR-8). A draft: edit the header and lines (the same editor as an invoice; the server
// computes everything), preview the PDF, delete it while it was never sent, or «Envia» (the first sending takes the
// number; «Desa i envia» saves first). Sent: a document to read with a summary first (total, validity, sending);
// «Marca com a acceptat» is the main action (optionally winning the planned project: the real project gets the quote's
// net as agreed amount) and «Més accions» holds «Revisa» (the next revision; the current one is kept, read only, under
// «Revisions»), «Torna a enviar» and «Marca com a rebutjat». Accepted: «Facturació» makes the invoices, by milestone or
// whole. Leaving with unsaved edits in the editor or in the billing plan asks once (useLeaveGuard). «Comparteix un enllaç»
// is in «Més accions», in the sending dialog and on the links card. The way back follows where the quote was opened from
// (`?from=`); the client's name opens the client. Only with the accounting flag; anyone else gets a 404, like /accounting.
import type { QuoteDocument, QuoteRevision } from '~/utils/documents'
import type { SummaryItem } from '~/components/DocumentSummary.vue'

const { t } = useI18n()
const route = useRoute()
const me = useMe()
const toasts = useToasts()
const { money, day, when } = useFormat()
const { confirm } = useConfirm()
const message = useErrorMessage()
if (!me.value?.canManageAccounting) throw createError({ statusCode: 404, statusMessage: 'not_found' })
const id = computed(() => String(route.params.id))
const [
  { data: quote, error, refresh },
  { data: revisions, refresh: refreshRevisions },
  { data: integrations },
  { data: areas, error: areasError, status: areasStatus, refresh: refreshAreas },
] = await Promise.all([
  useRead<QuoteDocument>(() => `/api/v1/quotes/${id.value}` as string),
  useRead<QuoteRevision[]>(() => `/api/v1/quotes/${id.value}/revisions` as string, { default: () => [] }),
  useRead<{ key: string, status: string }[]>('/api/v1/integrations', { default: () => [] }),
  // The areas are only needed to win the planned project: if they cannot be read, only that option waits (with a retry).
  useRead<{ id: string, name: string, kind: string, archivedAt: string | null }[]>('/api/v1/areas', { default: () => [] }),
])
const pdfReady = computed(() => integrations.value.some(i => i.key === 'pdf' && i.status === 'configured_pdf'))
// A sent revision's stored PDF downloads without Typst; only drafts (preview) need it.
const storedPdf = computed(() => quote.value?.status !== 'draft' && !!quote.value?.pdfSha256)
// «Proposa línies» (OR-10) only when this installation has a model on and the quote prices a planned project.
const aiReady = computed(() => integrations.value.some(i => i.key === 'assistant' && i.status === 'configured_assistant'))

const numberLabel = computed(() => (quote.value?.number ? `${quote.value.number}${quote.value.revision > 1 ? ` · v${quote.value.revision}` : ''}` : null))
const title = computed(() => (numberLabel.value ? t('accounting.quotes.numberTitle', { number: numberLabel.value }) : t('accounting.quotes.draftTitle')))
useHead({ title: () => numberLabel.value ?? (quote.value ? t('accounting.quotes.draftOf', { client: quote.value.client.name }) : t('accounting.tabs.quotes')) })

function replaced(q: QuoteDocument) {
  quote.value = q
}

const back = useDocumentBack('quotes', () => quote.value)
const here = computed(() => `/accounting/quotes/${id.value}`)

const editing = ref(false)
/** The billing plan has edits not saved yet (it can be edited on a sent or accepted quote too). */
const planDirty = ref(false)
const { saving, recovering, saveError, gone, save, recover, rebase, remove } = useDraftActions('quotes', quote)
/** The editor has a conflict open (409 stale): the header's one action is «Revisa el conflicte», which goes to its panel. */
const conflictOpen = ref(false)
const reviewConflict = () => document.getElementById('conflict-title')?.focus()
useLeaveGuard(() => (editing.value && !gone.value) || planDirty.value)
watch(() => quote.value?.status, (s) => { if (s !== 'draft') editing.value = false })
/** «Desa» and «Desa i envia»: the latter opens the sending dialog once the edits are saved. */
async function saveDraft(body: Record<string, unknown>, next: boolean) {
  if (!await save(body) || !next) return
  await nextTick()
  if (editing.value) return
  // The button that was pressed is gone with the edits: the focus goes to «Envia», where the dialog gives it back.
  document.getElementById('send-button')?.focus()
  void sendDialog.value?.open()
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

// ---- PDF: a draft's preview opens in a tab; a sent one's stored copy is saved
const { pdfBusy, pdf } = useDocumentPdf(() => `/api/v1/quotes/${id.value}/pdf`)

// ---- sending: the dialog asks the server for the default mail (with the number a draft will take)
const sendDialog = ref<{ open: () => Promise<void> }>()
const shareLinks = ref<{ open: () => void }>()
async function sent(doc: unknown) {
  replaced(doc as QuoteDocument)
}
const sentLine = useSentLine(() => quote.value, 'accounting.quotes')

// ---- «Més accions» of a sent quote
const moreActions = computed(() => [
  { key: 'revise', label: t('accounting.quotes.revise') },
  { key: 'send', label: t('accounting.quotes.sendAgain') },
  { key: 'share', label: t('accounting.share.action') },
  { key: 'reject', label: t('accounting.quotes.markRejected'), danger: true },
])
function onMore(key: string) {
  if (key === 'revise') void revise()
  else if (key === 'send') void sendDialog.value?.open()
  else if (key === 'share') shareLinks.value?.open()
  else openDecide('reject')
}

// ---- the summary of a sent quote: what to know before acting on it
const summary = computed<SummaryItem[]>(() => {
  const q = quote.value
  if (!q || q.status === 'draft') return []
  const items: SummaryItem[] = [
    { label: t('accounting.quotes.validUntil'), value: q.validUntil ? day(q.validUntil) : t('accounting.quotes.noValidity'), note: q.expired ? t('accounting.quotes.status.expired') : undefined, attention: q.expired },
    { label: t('accounting.document.sending'), value: q.sentAt ? t(q.sentVia === 'email' ? 'accounting.document.sentByEmail' : 'accounting.document.sentByHand') : t('accounting.quotes.notSentShort'), note: q.sentAt ? sentLine.value : undefined },
  ]
  if (q.decidedAt) items.push({ label: t('accounting.quotes.decision'), value: t(`accounting.quotes.status.${q.status}`), note: [when(q.decidedAt), q.rejectReason].filter(Boolean).join(' · ') })
  if (q.status === 'accepted') items.push({ label: t('accounting.plan.pending'), value: money(q.pending, q.currency) })
  return items
})

// ---- the client's answer
const finance = computed(() => !!me.value?.canViewFinance)
const usableAreas = computed(() => areas.value.filter(a => !a.archivedAt && a.kind === 'business'))
const canWin = computed(() => finance.value && !areasError.value && usableAreas.value.length > 0)
const winHelp = computed(() => {
  if (!finance.value) return t('accounting.quotes.winNoFinance')
  if (areasError.value) return t('accounting.quotes.winAreasFailed')
  if (!usableAreas.value.length) return areasStatus.value === 'pending' ? t('app.loading') : t('accounting.quotes.winNoAreas')
  return t('accounting.quotes.winHelp', { net: money(quote.value!.netTotal, quote.value!.currency) })
})
const decideDialog = ref<HTMLDialogElement>()
const decide = reactive({ open: false, kind: 'accept' as 'accept' | 'reject', win: false, areaId: '', startDate: '', reason: '', busy: false, error: '' })
watch(usableAreas, (list) => { if (!decide.areaId && list[0]) decide.areaId = list[0].id })
function openDecide(kind: 'accept' | 'reject') {
  Object.assign(decide, { open: true, kind, win: false, areaId: usableAreas.value[0]?.id ?? '', startDate: '', reason: '', busy: false, error: '' })
  if (areasError.value) void refreshAreas()
  void nextTick(() => decideDialog.value?.showModal())
}
async function submitDecide() {
  const q = quote.value
  if (!q) return
  decide.busy = true
  decide.error = ''
  try {
    const body = decide.kind === 'accept'
      ? { version: q.version, ...(decide.win ? { winPlanned: true, areaId: decide.areaId, ...(decide.startDate ? { startDate: decide.startDate } : {}) } : {}) }
      : { version: q.version, ...(decide.reason.trim() ? { reason: decide.reason.trim() } : {}) }
    replaced(await $fetch<QuoteDocument>(`/api/v1/quotes/${q.id}/${decide.kind}` as string, { method: 'POST', headers: decide.kind === 'accept' ? { 'Idempotency-Key': newKey() } : undefined, body }))
    decideDialog.value?.close()
    toasts.success(t(decide.kind === 'accept' ? (decide.win ? 'accounting.quotes.acceptedWon' : 'accounting.quotes.accepted') : 'accounting.quotes.rejected'))
  }
  // Said in the dialog, which stays open with what was chosen.
  catch (e) {
    decide.error = message(e)
    void nextTick(() => document.getElementById('decide-error')?.focus())
  }
  finally { decide.busy = false }
}
</script>

<template>
  <PageError v-if="error" :error="error" :back="back" @retry="refresh()" />
  <div v-else-if="quote" class="flex flex-col gap-4 sm:gap-5">
    <PageHeader stack :title="title" :back="back">
      <span class="inline-flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <span class="min-w-0 break-words"><NuxtLink :to="`/clients/${quote.client.id}`" class="link">{{ quote.client.name }}</NuxtLink> · {{ quote.legalEntity.name }}<template v-if="quote.plannedProject"> · {{ t('accounting.quotes.plannedProject') }}: <NuxtLink :to="`/clients/${quote.client.id}`" class="link">{{ quote.plannedProject.name }}</NuxtLink></template><template v-if="quote.project"> · {{ t('common.project') }}: <NuxtLink :to="`/projects/${quote.project.id}`" class="link">{{ quote.project.name }}</NuxtLink></template></span>
        <QuoteStatusBadge :status="quote.status" :expired="quote.expired" />
      </span>
      <template #actions>
        <template v-if="quote.status === 'draft' && conflictOpen">
          <button type="button" class="btn btn-primary btn-sm" aria-describedby="quote-unsaved" @click="reviewConflict">{{ t('accounting.conflict.review') }}</button>
          <button v-if="!quote.number" type="button" class="btn btn-ghost btn-sm" @click="remove"><AppIcon name="trash" :size="16" />{{ t('accounting.quotes.delete') }}</button>
        </template>
        <template v-else-if="quote.status === 'draft'">
          <button id="send-button" type="button" class="btn btn-primary btn-sm" :disabled="editing || !pdfReady" :aria-describedby="!pdfReady ? 'pdf-unavailable' : editing ? 'quote-unsaved' : undefined" @click="sendDialog?.open()">{{ t('accounting.send.action') }}</button>
          <button type="button" class="btn btn-sm" :disabled="!pdfReady || pdfBusy || editing" :aria-describedby="!pdfReady ? 'pdf-unavailable' : editing ? 'quote-unsaved' : undefined" @click="pdf('preview')"><AppIcon name="invoice" :size="16" />{{ t('accounting.pdf.preview') }}</button>
          <button v-if="!quote.number" type="button" class="btn btn-ghost btn-sm" @click="remove"><AppIcon name="trash" :size="16" />{{ t('accounting.quotes.delete') }}</button>
        </template>
        <template v-else>
          <button v-if="quote.status === 'sent'" type="button" class="btn btn-primary btn-sm" @click="openDecide('accept')">{{ t('accounting.quotes.markAccepted') }}</button>
          <button type="button" class="btn btn-sm" :disabled="(!pdfReady && !storedPdf) || pdfBusy" :aria-describedby="!pdfReady && !storedPdf ? 'pdf-unavailable' : undefined" @click="pdf('download')"><AppIcon name="download" :size="16" />{{ t('accounting.pdf.download') }}</button>
          <ActionMenu v-if="quote.status === 'sent'" id="quote-more" :items="moreActions" @pick="onMore" />
        </template>
      </template>
    </PageHeader>
    <p v-if="quote.status === 'draft' && (editing || conflictOpen)" id="quote-unsaved" class="text-sm -mt-1" :class="conflictOpen ? 'font-semibold' : 'muted'">{{ conflictOpen ? t('accounting.conflict.pending') : t('accounting.quotes.saveFirst') }}</p>
    <div v-if="!pdfReady" id="pdf-unavailable" role="note" class="alert alert-warning block">
      <p class="font-semibold">{{ t('accounting.pdf.unavailableTitle') }}</p>
      <p class="text-sm">{{ t('accounting.quotes.pdfUnavailable') }}</p>
    </div>

    <template v-if="quote.status !== 'draft'">
      <DocumentSummary :total="money(quote.total, quote.currency)" :items="summary" :footnote="quote.number ? t('accounting.quotes.revisionLine', { number: quote.number, n: quote.revision }) : undefined" />
      <p v-if="quote.expired" role="note" class="alert alert-warning text-sm">{{ t('accounting.quotes.expiredHelp', { date: day(quote.validUntil) }) }}</p>
      <ShareLinks ref="shareLinks" :key="`${quote.id}-${quote.revision}`" :base="`/api/v1/quotes/${quote.id}`" :number="numberLabel" />
      <!-- Once sent, invoicing is what matters; then the document itself. -->
      <QuoteBillingPlan :quote="quote" :back-to="here" @changed="replaced" @dirty="planDirty = $event" />
      <DocumentReadView kind="quote" :doc="quote" />
    </template>
    <template v-else>
      <DocumentEditor
        kind="quote" :doc="quote" :calc-extra="{ quoteId: quote.id }" :saving="saving" :save-error="saveError" :fixed-client="!!quote.number"
        :next-label="pdfReady ? t('accounting.quotes.saveAndSend') : undefined" :suggest-for="aiReady && quote.plannedProject ? quote.id : undefined"
        :recovering="recovering" @save="saveDraft" @dirty="editing = $event" @rebase="rebase($event as QuoteDocument)" @conflict="conflictOpen = $event" @recover="recover"
      />
      <QuoteBillingPlan :quote="quote" :blocked="editing" :back-to="here" @changed="replaced" @dirty="planDirty = $event" />
    </template>
    <SendDialog
      v-if="quote.status === 'draft' || quote.status === 'sent'" ref="sendDialog" kind="quote" :version="quote.version" :base="`/api/v1/quotes/${quote.id}`" :number="numberLabel"
      :resend="quote.status === 'sent'" :can-share="quote.status === 'sent'" @sent="sent" @share="shareLinks?.open()"
    />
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
                <input v-model="decide.win" type="checkbox" class="checkbox checkbox-sm mt-0.5" :disabled="!canWin" aria-describedby="decide-win-help">
                <span>{{ t('accounting.quotes.winPlanned', { name: quote.plannedProject.name }) }}</span>
              </label>
              <p id="decide-win-help" class="text-meta -mt-2" :class="areasError && finance ? 'font-semibold' : 'muted'">{{ winHelp }}</p>
              <LoadError v-if="areasError && finance" compact :text="t('accounting.quotes.areasFailed')" class="-mt-1" @retry="refreshAreas()" />
              <label v-if="decide.win && canWin" class="form-control"><span class="label">{{ t('planned.area') }}</span>
                <select v-model="decide.areaId" required class="select select-sm w-full"><option v-for="a in usableAreas" :key="a.id" :value="a.id">{{ a.name }}</option></select>
              </label>
              <!-- v0.37.0: an offer that sells a service is won with its day 0 (the project is born dated). -->
              <label v-if="decide.win && canWin && quote.plannedProject.withService" class="form-control"><span class="label">{{ t('offer.startDate') }}</span>
                <input v-model="decide.startDate" type="date" required class="input input-sm w-full" aria-describedby="decide-start-help">
                <span id="decide-start-help" class="text-meta muted">{{ t('offer.startDateHelp') }}</span>
              </label>
            </template>
          </template>
          <label v-else class="form-control"><span class="label">{{ t('accounting.quotes.rejectReason') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
            <textarea v-model="decide.reason" maxlength="1000" rows="2" class="textarea textarea-sm w-full" />
          </label>
          <p v-if="decide.error" id="decide-error" role="alert" tabindex="-1" class="text-sm text-error font-semibold">{{ decide.error }}</p>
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

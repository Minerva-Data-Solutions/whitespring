<script setup lang="ts">
// An invoice or a credit note (accounting-invoicing OR-3, OR-4). A draft: edit the header and the lines, see the
// server's totals, delete it, or issue it («Emet»: the confirmation shows what gets frozen — recipient, the number the
// server says it will get, date, due date, base, taxes and total; a credit note also what it leaves of its invoice).
// «Desa i revisa l'emissió» saves and then opens that same confirmation. Issued: a document to read (DocumentReadView)
// with a summary first (total, pending, due date, sending); an invoice is corrected with «Rectifica» (a credit-note
// draft). An issued invoice lists its payments («Cobraments», OR-6): register one, delete a wrong one; the payment
// state and what is pending come from the server. «Vista prèvia» / «Baixa el PDF» (OR-5) fetch the PDF the server makes
// (a draft's with a watermark; an issued one's is the copy stored when it was issued); without Typst on the server, the
// page says so and issuing is off. «Envia» (OR-7) mails the stored PDF (or marks it as sent when there is no SMTP) and
// «Comparteix un enllaç» makes signed links to it. Only with the accounting flag; anyone else gets a 404, like /accounting.
import type { InvoiceDocument, InvoicePayment } from '~/utils/documents'
import type { SummaryItem } from '~/components/DocumentSummary.vue'

const { t, locale } = useI18n()
const route = useRoute()
const me = useMe()
const toasts = useToasts()
const { money, day, when } = useFormat()
const { confirm } = useConfirm()
if (!me.value?.canManageAccounting) throw createError({ statusCode: 404, statusMessage: 'not_found' })
const id = computed(() => String(route.params.id))
const { data: invoice, error, refresh } = await useFetch<InvoiceDocument>(() => `/api/v1/invoices/${id.value}` as string)

const { data: integrations } = await useFetch<{ key: string, status: string }[]>('/api/v1/integrations', { default: () => [] })
const pdfReady = computed(() => integrations.value.some(i => i.key === 'pdf' && i.status === 'configured_pdf'))

const isCredit = computed(() => invoice.value?.kind === 'credit_note')
const title = computed(() => {
  const inv = invoice.value
  if (!inv) return t('accounting.tabs.invoices')
  if (inv.number) return t(isCredit.value ? 'accounting.issue.creditNoteNumber' : 'accounting.issue.invoiceNumber', { number: inv.number })
  return t(isCredit.value ? 'accounting.issue.creditNoteDraft' : 'accounting.invoices.draftTitle')
})
useHead({ title: () => invoice.value?.number ?? (invoice.value ? t('accounting.invoices.draftOf', { client: invoice.value.client.name }) : t('accounting.tabs.invoices')) })

const editing = ref(false)
const { saving, saveError, gone, save, remove } = useDraftActions('invoices', invoice)
/** «Desa» and «Desa i revisa l'emissió»: the latter opens the issue confirmation once the edits are saved (never skips it). */
async function saveDraft(body: Record<string, unknown>, next: boolean) {
  if (!await save(body) || !next) return
  await nextTick()
  if (editing.value) return
  // The button that was pressed is gone with the edits: the focus goes to «Emet», where the confirmation gives it back.
  document.getElementById('issue-button')?.focus()
  void issue()
}

// ---- issuing: the server previews the number, the dates and the totals and checks everything first; nothing is computed here
const missing = ref<string[]>([])
const issuing = ref(false)
async function issue() {
  const inv = invoice.value
  // «Emet» is not disabled while busy (a focused button that turns disabled loses the focus, and the confirmation could
  // not give it back): a second press is ignored here instead.
  if (!inv || issuing.value) return
  missing.value = []
  issuing.value = true
  try {
    let preview: InvoiceDocument
    try {
      preview = await $fetch<InvoiceDocument>(`/api/v1/invoices/${inv.id}/issue` as string, { method: 'POST', body: { version: inv.version, preview: true } })
    }
    catch (e) {
      const data = (e as { data?: { data?: { code?: string, missing?: string[] } } }).data?.data
      if (data?.code === 'fiscal_data_missing') missing.value = data.missing ?? []
      else toasts.error(e)
      return
    }
    const cur = preview.currency
    const after = preview.rectifiesAfter
    const rows = [
      { label: t('accounting.issue.customer'), value: preview.customer?.legalName ?? preview.customer?.name ?? '' },
      { label: t('accounting.issue.number'), value: preview.number ?? '' },
      { label: t('accounting.document.issueDate'), value: day(preview.issueDate) },
      ...(isCredit.value ? [] : [{ label: t('accounting.document.dueDate'), value: preview.dueDate ? day(preview.dueDate) : t('accounting.payments.noDue') }]),
      { label: t('accounting.document.net'), value: money(preview.netTotal, cur) },
      { label: t('accounting.document.taxTotal'), value: money(preview.taxTotal, cur) },
      { label: t(isCredit.value ? 'accounting.issue.creditTotal' : 'accounting.document.total'), value: money(preview.total, cur), strong: true },
      ...(isCredit.value && preview.rectifies && after
        ? [
            { label: t('accounting.issue.original'), value: `${preview.rectifies.number ?? ''} · ${money(preview.rectifies.total, cur)}` },
            { label: t('accounting.issue.remainingBefore'), value: money(after.remainingBefore, cur) },
            { label: t('accounting.issue.remainingAfter'), value: money(after.remainingAfter, cur), strong: true },
          ]
        : []),
    ]
    const notes = [
      after?.cancels ? t('accounting.issue.cancels', { number: preview.rectifies?.number ?? '' }) : '',
      inv.warnings.includes('original_older_than_3_years') ? t('accounting.issue.olderThan3Years') : '',
    ].filter(Boolean)
    if (!await confirm({
      title: t('accounting.issue.confirmTitle', { number: preview.number }), text: t('accounting.issue.confirmLocked'), rows, notes,
      confirmLabel: t(isCredit.value ? 'accounting.issue.issueCredit' : 'accounting.issue.issueInvoice'),
    })) return
    invoice.value = await $fetch<InvoiceDocument>(`/api/v1/invoices/${inv.id}/issue` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { version: inv.version } })
    toasts.success(t('accounting.issue.issued', { number: invoice.value.number }))
  }
  catch (e) { toasts.error(e) }
  finally { issuing.value = false }
}

const { pdfBusy, pdf } = useDocumentPdf(() => `/api/v1/invoices/${id.value}/pdf`)

// ---- «Rectifica»: a credit-note draft, for the total (cancels the invoice when issued) or for a difference
const rectifyDialog = ref<HTMLDialogElement>()
const rectify = reactive({ open: false, reason: '', full: 'full' as 'full' | 'partial', busy: false })
function openRectify() {
  Object.assign(rectify, { open: true, reason: '', full: 'full', busy: false })
  void nextTick(() => rectifyDialog.value?.showModal())
}
async function createCreditNote() {
  if (!invoice.value) return
  rectify.busy = true
  try {
    const cn = await $fetch<InvoiceDocument>(`/api/v1/invoices/${invoice.value.id}/credit-notes` as string, {
      method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { reason: rectify.reason.trim(), full: rectify.full === 'full' },
    })
    rectifyDialog.value?.close()
    toasts.success(t('accounting.rectify.created'))
    await navigateTo(`/accounting/invoices/${cn.id}`)
  }
  catch (e) { toasts.error(e) }
  finally { rectify.busy = false }
}

// ---- payments: the list and the state come from the server; the dialog posts, then both are read again. A failed
// read of the list says so (never «no payments» while the summary shows money paid) and offers to try again.
const paymentDialog = ref<{ open: () => Promise<void> }>()
const hasPayments = computed(() => invoice.value?.kind === 'invoice' && invoice.value.status !== 'draft')
const { data: payments, error: paymentsError, status: paymentsStatus, refresh: refreshPayments } = await useFetch<{ items: InvoicePayment[] }>(() => `/api/v1/invoices/${id.value}/payments` as string, { default: () => ({ items: [] }) })
async function paymentsChanged() {
  await Promise.all([refresh(), refreshPayments()])
}
async function removePayment(p: InvoicePayment) {
  const amount = money(p.amount, invoice.value!.currency)
  if (!await confirm({ title: t('accounting.payments.deleteTitle'), text: t('accounting.payments.deleteText', { amount, date: day(p.paidOn) }), confirmLabel: t('accounting.payments.delete'), danger: true })) return
  try {
    await $fetch(`/api/v1/invoice-payments/${p.id}` as string, { method: 'DELETE' })
    toasts.success(t('accounting.payments.deleted'))
    await paymentsChanged()
  }
  catch (e) { toasts.error(e) }
}

// ---- sending (OR-7): the dialog asks the server for the default mail and returns the invoice with `sentAt`
const sendDialog = ref<{ open: () => Promise<void> }>()
function sent(doc: unknown) {
  invoice.value = doc as InvoiceDocument
}
const sentLine = useSentLine(() => invoice.value, 'accounting.send')

// ---- the summary of an issued document: what to know before acting on it
const summary = computed<SummaryItem[]>(() => {
  const inv = invoice.value
  if (!inv || inv.status === 'draft') return []
  const items: SummaryItem[] = []
  if (inv.kind === 'invoice') {
    if (inv.status === 'issued') items.push({ label: t('accounting.payments.pendingLong'), value: money(inv.pendingTotal, inv.currency) })
    items.push({ label: t('accounting.document.dueDate'), value: inv.dueDate ? day(inv.dueDate) : t('accounting.payments.noDue'), note: inv.overdue ? t('accounting.payments.status.overdue') : undefined, attention: inv.overdue })
    if (inv.creditedTotal && inv.creditedTotal !== '0.00') items.push({ label: t('accounting.issue.credited'), value: `−${money(inv.creditedTotal, inv.currency)}`, note: t('accounting.issue.remainingNote', { amount: money(inv.remainingTotal, inv.currency) }) })
  }
  else if (inv.rectifies) items.push({ label: t('accounting.rectify.rectifies'), value: inv.rectifies.number ?? '', to: `/accounting/invoices/${inv.rectifies.id}` })
  items.push({ label: t('accounting.document.sending'), value: inv.sentAt ? t(inv.sentVia === 'email' ? 'accounting.document.sentByEmail' : 'accounting.document.sentByHand') : t('accounting.send.notSentShort'), note: inv.sentAt ? sentLine.value : undefined })
  return items
})
const statusClass = { draft: 'pstatus-draft', issued: 'pstatus-active', cancelled: 'pstatus-archived' } as const
</script>

<template>
  <PageError v-if="error" :error="error" :back="{ to: '/accounting', label: t('accounting.title') }" @retry="refresh()" />
  <div v-else-if="invoice" class="flex flex-col gap-4 sm:gap-5">
    <PageHeader stack :title="title" :back="{ to: '/accounting', label: t('accounting.title') }">
      <span class="inline-flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <span>{{ invoice.client.name }} · {{ invoice.legalEntity.name }}<template v-if="invoice.quote"> · <NuxtLink :to="`/accounting/quotes/${invoice.quote.id}`" class="link">{{ t('accounting.quotes.fromQuote', { number: invoice.quote.number ?? '' }) }}</NuxtLink></template><template v-if="invoice.monthClose"> · {{ t('accounting.invoices.fromMonthClose', { month: formatMonth(invoice.monthClose.month, locale) }) }}</template></span>
        <span class="badge status-pill" :class="statusClass[invoice.status]">{{ t(`accounting.invoices.status.${invoice.status}`) }}</span>
        <PaymentBadge :status="invoice.paymentStatus" :overdue="invoice.overdue" />
      </span>
      <template #actions>
        <template v-if="invoice.status === 'draft'">
          <button id="issue-button" type="button" class="btn btn-primary btn-sm" :disabled="editing || !pdfReady" :aria-busy="issuing || undefined" :aria-describedby="!pdfReady ? 'pdf-unavailable' : editing ? 'issue-unsaved' : undefined" @click="issue">{{ t('accounting.issue.issue') }}</button>
          <button type="button" class="btn btn-sm" :disabled="!pdfReady || !!pdfBusy || editing" :aria-describedby="!pdfReady ? 'pdf-unavailable' : editing ? 'issue-unsaved' : undefined" @click="pdf('preview')"><AppIcon name="invoice" :size="16" />{{ t('accounting.pdf.preview') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" @click="remove"><AppIcon name="trash" :size="16" />{{ t('accounting.invoices.delete') }}</button>
        </template>
        <template v-else>
          <button v-if="invoice.status === 'issued'" type="button" class="btn btn-primary btn-sm" @click="sendDialog?.open()">{{ t('accounting.send.action') }}</button>
          <button type="button" class="btn btn-sm" :disabled="(!pdfReady && !invoice.pdfSha256) || !!pdfBusy" :aria-describedby="!pdfReady && !invoice.pdfSha256 ? 'pdf-unavailable' : undefined" @click="pdf('download')"><AppIcon name="download" :size="16" />{{ t('accounting.pdf.download') }}</button>
          <button v-if="invoice.kind === 'invoice' && invoice.status === 'issued'" type="button" class="btn btn-sm" @click="openRectify">{{ t('accounting.rectify.action') }}</button>
        </template>
      </template>
    </PageHeader>
    <p v-if="invoice.status === 'draft' && editing" id="issue-unsaved" class="text-sm muted -mt-1">{{ t('accounting.issue.saveFirst') }}</p>
    <div v-if="!pdfReady" id="pdf-unavailable" role="note" class="alert alert-warning flex-col items-start gap-1">
      <p class="font-semibold">{{ t('accounting.pdf.unavailableTitle') }}</p>
      <p class="text-sm">{{ t('accounting.pdf.unavailable') }}</p>
    </div>

    <div v-if="missing.length" role="alert" class="alert alert-warning flex-col items-start gap-1">
      <p class="font-semibold">{{ t('accounting.issue.missingTitle') }}</p>
      <ul class="list-disc pl-5 text-sm">
        <li v-for="m in missing" :key="m">{{ t(`accounting.issue.fields.${m.split('.')[0]}`) }}: {{ t(`accounting.issue.field.${m.split('.')[1]}`) }}</li>
      </ul>
      <p class="text-sm">{{ t('accounting.issue.missingHelp') }}</p>
    </div>

    <DocumentSummary
      v-if="invoice.status !== 'draft'" :total="money(invoice.total, invoice.currency)" :items="summary"
      :footnote="t('accounting.issue.issuedAt', { at: when(invoice.issuedAt) })"
    />

    <section v-if="isCredit" class="card bg-base-100" aria-labelledby="h-rectifies">
      <div class="card-body gap-2">
        <h2 id="h-rectifies" class="section-title">{{ t('accounting.rectify.rectifies') }}</h2>
        <p v-if="invoice.rectifies" class="text-sm">
          <NuxtLink :to="`/accounting/invoices/${invoice.rectifies.id}`" class="link">{{ invoice.rectifies.number }}</NuxtLink>
          · {{ day(invoice.rectifies.issueDate) }} · <span class="num">{{ money(invoice.rectifies.total, invoice.currency) }}</span>
        </p>
        <p class="text-sm"><span class="font-semibold">{{ t('accounting.rectify.reason') }}:</span> {{ invoice.rectifyReason }}</p>
        <p v-if="invoice.warnings.includes('original_older_than_3_years')" role="note" class="alert alert-warning text-sm">{{ t('accounting.issue.olderThan3Years') }}</p>
        <p v-if="invoice.status === 'draft'" class="text-meta muted">{{ t('accounting.rectify.draftHelp') }}</p>
      </div>
    </section>

    <section v-if="hasPayments" class="card bg-base-100" aria-labelledby="h-payments">
      <div class="card-body gap-3">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 id="h-payments" class="section-title">{{ t('accounting.payments.title') }}</h2>
            <p class="text-meta muted mt-1">{{ t('accounting.payments.help') }}</p>
          </div>
          <button v-if="invoice.paymentStatus && invoice.paymentStatus !== 'paid'" type="button" class="btn btn-primary btn-sm" @click="paymentDialog?.open()"><AppIcon name="plus" :size="16" />{{ t('accounting.payments.register') }}</button>
        </div>
        <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm max-w-sm">
          <dt>{{ t('accounting.payments.paid') }}</dt><dd class="num text-right">{{ money(invoice.paidTotal, invoice.currency) }}</dd>
          <dt class="font-semibold">{{ t('accounting.payments.pending') }}</dt><dd class="num text-right font-semibold">{{ money(invoice.pendingTotal, invoice.currency) }}</dd>
        </dl>
        <LoadError v-if="paymentsError" compact :text="t('accounting.payments.loadFailed')" @retry="refreshPayments()" />
        <p v-else-if="paymentsStatus === 'pending' && !payments.items.length" class="text-sm muted" role="status">{{ t('app.loading') }}</p>
        <p v-else-if="!payments.items.length" class="text-sm muted">{{ t('accounting.payments.none') }}</p>
        <ul v-else class="rows">
          <li v-for="p in payments.items" :key="p.id" class="flex items-center gap-x-3 sm:gap-x-4">
            <div class="flex-1 min-w-0 text-sm">
              <span class="font-semibold">{{ day(p.paidOn) }}</span> · {{ t(`accounting.payments.methods.${p.method}`) }}<template v-if="p.bankAccount"> · {{ p.bankAccount.name }}</template>
              <div v-if="p.note" class="text-meta muted">{{ p.note }}</div>
            </div>
            <span class="num font-semibold">{{ money(p.amount, invoice.currency) }}</span>
            <button type="button" class="btn btn-ghost btn-sm btn-square text-error" :aria-label="t('accounting.payments.deleteLabel', { amount: money(p.amount, invoice.currency), date: day(p.paidOn) })" @click="removePayment(p)"><AppIcon name="trash" :size="16" /></button>
          </li>
        </ul>
      </div>
    </section>
    <PaymentDialog v-if="hasPayments" ref="paymentDialog" :invoice="invoice" @saved="paymentsChanged" />

    <DocumentEditor
      v-if="invoice.status === 'draft'" kind="invoice" :doc="invoice" :calc-extra="{ invoiceId: invoice.id }" :saving="saving" :save-error="saveError" :guard="!gone"
      :next-label="pdfReady ? t('accounting.issue.saveAndReview') : undefined" :fixed-client="isCredit || !!invoice.quote || !!invoice.monthClose" :fixed-currency="isCredit || !!invoice.quote || !!invoice.monthClose"
      @save="saveDraft" @dirty="editing = $event"
    />
    <DocumentReadView v-else kind="invoice" :doc="invoice" />

    <section v-if="invoice.kind === 'invoice' && invoice.creditNotes.length" class="card bg-base-100" aria-labelledby="h-credit-notes">
      <div class="card-body gap-2">
        <h2 id="h-credit-notes" class="section-title">{{ t('accounting.issue.creditNotes') }}</h2>
        <ul class="rows text-sm">
          <li v-for="c in invoice.creditNotes" :key="c.id" class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <NuxtLink :to="`/accounting/invoices/${c.id}`" class="link font-semibold">{{ c.number ?? t('accounting.issue.creditNoteDraft') }}</NuxtLink>
            <span v-if="c.status" class="badge badge-sm status-pill" :class="statusClass[c.status]">{{ t(`accounting.invoices.status.${c.status}`) }}</span>
            <span class="num ml-auto">{{ money(c.total, invoice.currency) }}</span>
          </li>
        </ul>
      </div>
    </section>

    <ShareLinks v-if="invoice.status !== 'draft'" :base="`/api/v1/invoices/${invoice.id}`" />
    <SendDialog v-if="invoice.status === 'issued'" ref="sendDialog" :base="`/api/v1/invoices/${invoice.id}`" :number="invoice.number" @sent="sent" />

    <Teleport to="body">
      <dialog ref="rectifyDialog" class="modal" aria-labelledby="rectify-title" @close="rectify.open = false">
        <form v-if="rectify.open" class="modal-box max-w-md flex flex-col gap-4" v-submit="createCreditNote">
          <div>
            <h2 id="rectify-title" class="section-title">{{ t('accounting.rectify.title', { number: invoice.number }) }}</h2>
            <p class="text-sm muted mt-1">{{ t('accounting.rectify.intro') }}</p>
          </div>
          <label class="form-control"><span class="label">{{ t('accounting.rectify.reason') }}</span>
            <textarea v-model="rectify.reason" required maxlength="1000" rows="2" class="textarea textarea-sm w-full" />
          </label>
          <fieldset class="flex flex-col gap-2">
            <legend class="label">{{ t('accounting.rectify.scope') }}</legend>
            <label class="flex items-start gap-2 text-sm"><input v-model="rectify.full" type="radio" value="full" class="radio radio-sm mt-0.5"><span>{{ t('accounting.rectify.full') }}</span></label>
            <label class="flex items-start gap-2 text-sm"><input v-model="rectify.full" type="radio" value="partial" class="radio radio-sm mt-0.5"><span>{{ t('accounting.rectify.partial') }}</span></label>
          </fieldset>
          <div class="modal-action mt-1">
            <button type="button" class="btn btn-sm" @click="rectifyDialog?.close()">{{ t('common.cancel') }}</button>
            <button class="btn btn-primary btn-sm" :disabled="rectify.busy">{{ t('accounting.rectify.create') }}</button>
          </div>
        </form>
        <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
      </dialog>
    </Teleport>
  </div>
</template>

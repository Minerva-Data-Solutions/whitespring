<script setup lang="ts">
// An invoice or a credit note (accounting-invoicing OR-3, OR-4). A draft: edit the header and the lines, see the
// server's totals, delete it, or issue it («Emet»: the dialog shows the number the server says it will get). Issued:
// read only, with its number and the fiscal data frozen when it was issued; an invoice is corrected with «Rectifica»
// (a credit-note draft). An issued invoice lists its payments («Cobraments», OR-6): register one, delete a wrong one;
// the payment state and what is pending come from the server. «Vista prèvia» / «Baixa el PDF» (OR-5) fetch the PDF the
// server makes (a draft's with a watermark; an issued one's is the copy stored when it was issued); without Typst on the
// server, the page says so and issuing is off. «Envia» (OR-7) mails the stored PDF (or marks it as sent when there is no
// SMTP) and «Comparteix un enllaç» makes signed links to it. Only with the accounting flag; anyone else gets a 404, like
// /accounting.
import type { InvoiceDocument, InvoicePayment, PartySnapshot } from '~/utils/documents'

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

const saving = ref(false)
const editing = ref(false)
async function save(body: Record<string, unknown>) {
  if (!invoice.value) return
  saving.value = true
  try {
    invoice.value = await $fetch<InvoiceDocument>(`/api/v1/invoices/${id.value}` as string, { method: 'PATCH', body: { ...body, version: invoice.value.version } })
    toasts.success(t('common.saved'))
  }
  catch (e) { toasts.error(e) }
  finally { saving.value = false }
}

async function remove() {
  if (!invoice.value) return
  if (!await confirm({ title: t('accounting.invoices.deleteTitle'), text: t('accounting.invoices.deleteText'), confirmLabel: t('accounting.invoices.delete'), danger: true })) return
  try {
    await $fetch(`/api/v1/invoices/${id.value}` as string, { method: 'DELETE', query: { version: invoice.value.version } })
    toasts.success(t('accounting.invoices.deleted'))
    await navigateTo('/accounting')
  }
  catch (e) { toasts.error(e) }
}

// ---- issuing: the server previews the number and checks everything first; nothing is computed here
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
    const text = [
      t('accounting.issue.confirmText', { date: day(preview.issueDate), client: preview.customer?.legalName ?? preview.customer?.name ?? '' }),
      isCredit.value ? t('accounting.issue.confirmCredit', { number: inv.rectifies?.number ?? '' }) : '',
      inv.warnings.includes('original_older_than_3_years') ? t('accounting.issue.olderThan3Years') : '',
    ].filter(Boolean).join(' ')
    if (!await confirm({ title: t('accounting.issue.confirmTitle', { number: preview.number }), text, confirmLabel: t('accounting.issue.issue') })) return
    invoice.value = await $fetch<InvoiceDocument>(`/api/v1/invoices/${inv.id}/issue` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { version: inv.version } })
    toasts.success(t('accounting.issue.issued', { number: invoice.value.number }))
  }
  catch (e) { toasts.error(e) }
  finally { issuing.value = false }
}

// ---- PDF: fetched with the session, then shown or saved from a blob (the response itself is a sandboxed attachment)
const pdfBusy = ref<'preview' | 'download' | null>(null)
async function fetchPdf() {
  const res = await fetch(`/api/v1/invoices/${id.value}/pdf`, { credentials: 'same-origin' })
  if (!res.ok) throw { statusCode: res.status, data: await res.json().catch(() => ({})) }
  const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? 'document.pdf'
  return { url: URL.createObjectURL(new Blob([await res.blob()], { type: 'application/pdf' })), name }
}
function saveAs(url: string, name: string) {
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
}
async function pdf(mode: 'preview' | 'download') {
  // Opened before the request so the browser still counts it as the person's click (no pop-up blocker).
  const win = mode === 'preview' ? window.open('', '_blank') : null
  pdfBusy.value = mode
  try {
    const { url, name } = await fetchPdf()
    if (win) win.location.href = url
    else {
      if (mode === 'preview') toasts.warning(t('accounting.pdf.popupBlocked'))
      saveAs(url, name)
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
  catch (e) {
    win?.close()
    toasts.error(e)
  }
  finally { pdfBusy.value = null }
}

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

// ---- payments: the list and the state come from the server; the dialog posts, then both are read again
const paymentDialog = ref<{ open: () => Promise<void> }>()
const hasPayments = computed(() => invoice.value?.kind === 'invoice' && invoice.value.status !== 'draft')
const { data: payments, refresh: refreshPayments } = await useFetch<{ items: InvoicePayment[] }>(() => `/api/v1/invoices/${id.value}/payments` as string, { default: () => ({ items: [] }) })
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
const sentLine = computed(() => {
  const inv = invoice.value
  if (!inv?.sentAt) return t('accounting.send.notSent')
  const to = (inv.sentTo ?? []).join(', ')
  if (inv.sentVia === 'email') return t('accounting.send.sentEmail', { when: when(inv.sentAt), to })
  return to ? t('accounting.send.sentManualTo', { when: when(inv.sentAt), to }) : t('accounting.send.sentManual', { when: when(inv.sentAt) })
})

const address = (p: PartySnapshot) => [p.addressLine1, p.addressLine2, [p.postalCode, p.city].filter(Boolean).join(' '), p.region, p.country].filter(Boolean).join(', ')
const statusClass = { draft: 'pstatus-draft', issued: 'pstatus-active', cancelled: 'pstatus-archived' } as const
</script>

<template>
  <PageError v-if="error" :error="error" :back="{ to: '/accounting', label: t('accounting.title') }" @retry="refresh()" />
  <div v-else-if="invoice" class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="title" :back="{ to: '/accounting', label: t('accounting.title') }">
      {{ invoice.client.name }} · {{ invoice.legalEntity.name }}<template v-if="invoice.quote"> · <NuxtLink :to="`/accounting/quotes/${invoice.quote.id}`" class="link">{{ t('accounting.quotes.fromQuote', { number: invoice.quote.number ?? '' }) }}</NuxtLink></template><template v-if="invoice.monthClose"> · {{ t('accounting.invoices.fromMonthClose', { month: formatMonth(invoice.monthClose.month, locale) }) }}</template>
      <template #actions>
        <span class="badge status-pill" :class="statusClass[invoice.status]">{{ t(`accounting.invoices.status.${invoice.status}`) }}</span>
        <PaymentBadge :status="invoice.paymentStatus" :overdue="invoice.overdue" />
        <button v-if="invoice.status === 'draft'" type="button" class="btn btn-sm" :disabled="!pdfReady || !!pdfBusy || editing" :aria-describedby="!pdfReady ? 'pdf-unavailable' : editing ? 'issue-unsaved' : undefined" @click="pdf('preview')"><AppIcon name="invoice" :size="16" />{{ t('accounting.pdf.preview') }}</button>
        <button v-else type="button" class="btn btn-sm" :disabled="!pdfReady || !!pdfBusy" :aria-describedby="!pdfReady ? 'pdf-unavailable' : undefined" @click="pdf('download')"><AppIcon name="download" :size="16" />{{ t('accounting.pdf.download') }}</button>
        <template v-if="invoice.status === 'draft'">
          <button type="button" class="btn btn-ghost btn-sm" @click="remove"><AppIcon name="trash" :size="16" />{{ t('accounting.invoices.delete') }}</button>
          <button type="button" class="btn btn-primary btn-sm" :disabled="editing || !pdfReady" :aria-busy="issuing || undefined" :aria-describedby="!pdfReady ? 'pdf-unavailable' : editing ? 'issue-unsaved' : undefined" @click="issue">{{ t('accounting.issue.issue') }}</button>
        </template>
        <button v-else-if="invoice.kind === 'invoice' && invoice.status === 'issued'" type="button" class="btn btn-sm" @click="openRectify">{{ t('accounting.rectify.action') }}</button>
        <button v-if="invoice.status === 'issued'" type="button" class="btn btn-primary btn-sm" @click="sendDialog?.open()">{{ t('accounting.send.action') }}</button>
      </template>
    </PageHeader>
    <p v-if="invoice.status === 'draft' && editing" id="issue-unsaved" class="text-sm muted">{{ t('accounting.issue.saveFirst') }}</p>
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

    <section v-if="invoice.status !== 'draft'" class="card bg-base-100" aria-labelledby="h-issued">
      <div class="card-body gap-3">
        <h2 id="h-issued" class="section-title">{{ t('accounting.issue.issuedTitle') }}</h2>
        <p class="text-sm">{{ t('accounting.issue.issuedLine', { number: invoice.number, date: day(invoice.issueDate), at: when(invoice.issuedAt) }) }}</p>
        <p class="text-sm muted">{{ t('accounting.invoices.lockedHelp') }} {{ t('accounting.pdf.issuedHelp') }}</p>
        <p class="text-sm">{{ sentLine }}</p>
        <div class="grid sm:grid-cols-2 gap-4">
          <div v-for="[label, p] in ([[t('accounting.issue.issuer'), invoice.issuer], [t('accounting.issue.customer'), invoice.customer]] as const)" :key="label" class="text-sm">
            <h3 class="font-semibold">{{ label }}</h3>
            <template v-if="p">
              <p>{{ p.legalName ?? p.name }}</p>
              <p v-if="p.taxId">{{ t('accounting.issue.taxId') }}: {{ p.taxId }}</p>
              <p>{{ address(p) }}</p>
              <p v-if="p.registryText" class="muted">{{ p.registryText }}</p>
            </template>
          </div>
        </div>
        <template v-if="invoice.kind === 'invoice'">
          <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm max-w-sm">
            <dt>{{ t('accounting.issue.credited') }}</dt><dd class="num text-right">{{ money(invoice.creditedTotal, invoice.currency) }}</dd>
            <dt class="font-semibold">{{ t('accounting.issue.remaining') }}</dt><dd class="num text-right font-semibold">{{ money(invoice.remainingTotal, invoice.currency) }}</dd>
          </dl>
          <div v-if="invoice.creditNotes.length">
            <h3 class="font-semibold text-sm">{{ t('accounting.issue.creditNotes') }}</h3>
            <ul class="text-sm">
              <li v-for="c in invoice.creditNotes" :key="c.id">
                <NuxtLink :to="`/accounting/invoices/${c.id}`" class="link">{{ c.number ?? t('accounting.issue.creditNoteDraft') }}</NuxtLink>
                · <span class="num">{{ money(c.total, invoice.currency) }}</span>
                <span v-if="c.status" class="badge badge-sm status-pill ml-1" :class="statusClass[c.status]">{{ t(`accounting.invoices.status.${c.status}`) }}</span>
              </li>
            </ul>
          </div>
        </template>
      </div>
    </section>

    <section v-if="hasPayments" class="card bg-base-100" aria-labelledby="h-payments">
      <div class="card-body gap-3">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 id="h-payments" class="section-title">{{ t('accounting.payments.title') }}</h2>
            <p class="text-sm muted mt-1">{{ t('accounting.payments.help') }}</p>
          </div>
          <button v-if="invoice.paymentStatus && invoice.paymentStatus !== 'paid'" type="button" class="btn btn-primary btn-sm" @click="paymentDialog?.open()"><AppIcon name="plus" :size="16" />{{ t('accounting.payments.register') }}</button>
        </div>
        <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm max-w-sm">
          <dt>{{ t('accounting.payments.paid') }}</dt><dd class="num text-right">{{ money(invoice.paidTotal, invoice.currency) }}</dd>
          <dt class="font-semibold">{{ t('accounting.payments.pending') }}</dt><dd class="num text-right font-semibold">{{ money(invoice.pendingTotal, invoice.currency) }}</dd>
          <dt>{{ t('accounting.document.dueDate') }}</dt><dd class="text-right">{{ invoice.dueDate ? day(invoice.dueDate) : t('accounting.payments.noDue') }}</dd>
        </dl>
        <p v-if="!payments.items.length" class="text-sm muted">{{ t('accounting.payments.none') }}</p>
        <ul v-else class="rows">
          <li v-for="p in payments.items" :key="p.id" class="flex flex-wrap items-center gap-x-4 gap-y-1">
            <div class="flex-1 min-w-48 text-sm">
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
    <ShareLinks v-if="invoice.status !== 'draft'" :base="`/api/v1/invoices/${invoice.id}`" />
    <SendDialog v-if="invoice.status === 'issued'" ref="sendDialog" :base="`/api/v1/invoices/${invoice.id}`" :number="invoice.number" @sent="sent" />

    <DocumentEditor kind="invoice" :doc="invoice" :readonly="invoice.status !== 'draft'" :calc-extra="{ invoiceId: invoice.id }" :saving="saving" @save="save" @dirty="editing = $event" />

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

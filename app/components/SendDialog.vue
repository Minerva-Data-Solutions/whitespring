<script setup lang="ts">
// «Envia» (accounting-invoicing OR-7): the mail the server would send by default (recipients, subject and text from
// GET …/mail-draft), editable, with the stored PDF attached. Without SMTP the dialog says so (one block, text under the
// title) and walks through sending by hand, in the order that gives the client the right PDF:
// - a document whose PDF already exists (an issued invoice, a quote already sent: `resend`): «Baixa el PDF», send it
//   from your own mail, then «Marca com a enviada» — or, when it was sent before, «Registra el reenviament»;
// - a quote draft gets its PDF (and, the first time, its number) when it is marked as sent, so it goes the other way
//   round: «Marca com a enviat» first, then the dialog stays open on «Baixa el PDF». Only that first sending explains
//   the number; a revision says it keeps it.
// With SMTP the «mark as sent» path stays available for documents sent another way. A mail draft that cannot be read
// keeps the dialog open with «Torna-ho a provar»; a refused sending is said in the dialog, next to the recipients when
// it is about them. `canShare`: «Comparteix un enllaç» is offered as the other way to send it (the page opens it).
// `base` is the document's API path (`/api/v1/invoices/<id>` or `/api/v1/quotes/<id>`); `kind="quote"` uses the quote
// wording (OR-8).
interface MailDraft { to: string[], cc: string[], subject: string, message: string, attachmentName: string, mailAvailable: boolean }
const props = defineProps<{ base: string, number: string | null, kind?: 'invoice' | 'quote', version?: number, resend?: boolean, canShare?: boolean }>()
const emit = defineEmits<{ sent: [doc: unknown], share: [] }>()

const { t } = useI18n()
const toasts = useToasts()
const message = useErrorMessage()
const isQuote = computed(() => props.kind === 'quote')
/** What this sending is, fixed when the dialog opens: marking a draft as sent turns the page's document into a sent one,
 *  and the dialog must stay on the path it started (a quote's «Baixa el PDF» step after marking it). */
const resend = ref(false)
const hadNumber = ref(false)
/** The PDF exists before it is marked: always for an invoice (issued), for a quote once sent. */
const pdfFirst = computed(() => !isQuote.value || resend.value)
/** Where this sending stands: a quote draft without a number, a revision (keeps it), or a document already sent. */
const phase = computed(() => (resend.value ? 'resend' : isQuote.value && hadNumber.value ? 'revision' : 'first'))
const { pdfBusy, pdf } = useDocumentPdf(() => `${props.base}/pdf`)

const title = computed(() => t(resend.value ? (isQuote.value ? 'accounting.send.quote.titleResend' : 'accounting.send.titleResend') : isQuote.value ? 'accounting.send.quote.title' : 'accounting.send.title', { number: props.number ?? '' }))
const intro = computed(() => (isQuote.value ? t(`accounting.send.quote.intro.${phase.value}`) : t(resend.value ? 'accounting.send.introResend' : 'accounting.send.intro')))
const noSmtp = computed(() => (isQuote.value ? t(`accounting.send.quote.noSmtp.${phase.value}`) : t(resend.value ? 'accounting.send.noSmtpResend' : 'accounting.send.noSmtp')))
const manualLabel = computed(() => t(isQuote.value ? 'accounting.send.quote.manual' : 'accounting.send.manual'))
/** The button that records it: «Marca com a enviada/enviat», or «Registra el reenviament». */
const markLabel = computed(() => t(resend.value ? 'accounting.send.markResent' : isQuote.value ? 'accounting.send.quote.markSent' : 'accounting.send.markSent'))
const markStep = computed(() => t(resend.value ? 'accounting.send.stepResent' : 'accounting.send.stepMark'))

const dialog = ref<HTMLDialogElement>()
const downloadButton = ref<HTMLButtonElement>()
const form = reactive({ open: false, ready: false, failed: false, busy: false, done: false, to: '', cc: '', subject: '', message: '', manual: false, mailAvailable: true, attachmentName: '' })
/** A refused sending, kept in the dialog: on the field it is about (`to`, `cc`, `subject`) or above the buttons. */
const sendError = ref<{ field: 'to' | 'cc' | 'subject' | null, message: string } | null>(null)

defineExpose({ open })
async function open() {
  resend.value = !!props.resend
  hadNumber.value = !!props.number
  Object.assign(form, { open: true, ready: false, failed: false, busy: false, done: false, to: '', cc: '', subject: '', message: '', manual: false, mailAvailable: true, attachmentName: '' })
  sendError.value = null
  void nextTick(() => dialog.value?.showModal())
  await load()
}
async function load() {
  form.failed = false
  try {
    const d = await $fetch<MailDraft>(`${props.base}/mail-draft` as string)
    Object.assign(form, { ready: true, to: d.to.join(', '), cc: d.cc.join(', '), subject: d.subject, message: d.message, mailAvailable: d.mailAvailable, manual: !d.mailAvailable, attachmentName: d.attachmentName })
  }
  catch {
    form.failed = true
    void nextTick(() => document.getElementById('send-retry')?.focus())
  }
}
watch(() => [form.to, form.cc, form.subject, form.manual], () => { if (sendError.value?.field) sendError.value = null })

const split = (s: string) => s.split(/[,;\s]+/).map(x => x.trim()).filter(Boolean)
/** Which field a refusal is about: no recipients, or an address (or the subject) the API does not take. */
function fieldOf(e: unknown): 'to' | 'cc' | 'subject' | null {
  const code = errorCode(e)
  if (code === 'recipients_required') return 'to'
  if (code !== 'validation_error') return null
  const issues = (e as { data?: { data?: { issues?: { path: string }[] } } }).data?.data?.issues ?? []
  const first = issues.map(i => i.path.split('.')[0]).find(p => p === 'to' || p === 'cc' || p === 'subject')
  return (first as 'to' | 'cc' | 'subject' | undefined) ?? null
}
async function submit() {
  if (form.done || !form.ready) return
  form.busy = true
  sendError.value = null
  try {
    const reviewed = props.version === undefined ? {} : { version: props.version }
    const body = form.manual
      ? { sentManually: true, to: split(form.to), ...reviewed }
      : { to: split(form.to), cc: split(form.cc), subject: form.subject.trim(), message: form.message.trim(), ...reviewed }
    const doc = await $fetch<unknown>(`${props.base}/send` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body })
    toasts.success(t(form.manual ? (resend.value ? 'accounting.send.resentMarked' : isQuote.value ? 'accounting.send.quote.marked' : 'accounting.send.marked') : 'accounting.send.queued'))
    emit('sent', doc)
    if (form.manual && !pdfFirst.value) {
      // The quote now has its number and its PDF: the dialog stays on the step that is left, «Baixa el PDF».
      form.done = true
      void nextTick(() => downloadButton.value?.focus())
    }
    else dialog.value?.close()
  }
  catch (e) {
    const field = fieldOf(e)
    const code = errorCode(e)
    sendError.value = { field, message: field && code === 'validation_error' ? t(`accounting.send.invalid.${field}`) : message(e) }
    void nextTick(() => document.getElementById(field ? `send-${field}` : 'send-error')?.focus())
  }
  finally { form.busy = false }
}
const describedBy = (field: 'to' | 'cc' | 'subject', ...ids: string[]) => [...ids, sendError.value?.field === field ? `send-${field}-error` : ''].filter(Boolean).join(' ') || undefined
function share() {
  dialog.value?.close()
  emit('share')
}
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="modal" aria-labelledby="send-title" @close="form.open = false">
      <form v-if="form.open" class="modal-box max-w-lg flex flex-col gap-4" :aria-busy="(!form.ready && !form.failed) || undefined" v-submit="submit">
        <div>
          <h2 id="send-title" class="section-title">{{ title }}</h2>
          <p v-if="form.ready && form.mailAvailable && !form.manual" class="text-sm muted mt-1">{{ intro }}</p>
        </div>

        <!-- The mail draft could not be read: the dialog stays, says so and offers to try again. -->
        <div v-if="form.failed" role="alert" class="flex flex-col gap-2 rounded-box border-[1.5px] border-[var(--line)] p-3">
          <p class="font-semibold text-sm flex items-center gap-2"><AppIcon name="warn" :size="16" />{{ t('accounting.send.loadFailed') }}</p>
          <p class="text-sm muted">{{ t('accounting.send.loadFailedHelp') }}</p>
          <button id="send-retry" type="button" class="btn btn-sm self-start" @click="load">{{ t('common.retry') }}</button>
        </div>
        <p v-else-if="!form.ready" role="status" class="text-sm muted">{{ t('app.loading') }}</p>

        <template v-if="form.ready">
          <!-- `block`: the alert's own grid would put the title and the text side by side. -->
          <div v-if="!form.mailAvailable" role="note" class="alert alert-warning block">
            <p class="font-semibold">{{ t('accounting.send.noSmtpTitle') }}</p>
            <p class="text-sm mt-1">{{ noSmtp }}</p>
          </div>
          <label v-if="form.mailAvailable" class="flex items-start gap-2 text-sm">
            <input v-model="form.manual" type="checkbox" class="checkbox checkbox-sm mt-0.5" :disabled="form.done">
            <span>{{ manualLabel }}</span>
          </label>

          <!-- By hand: numbered steps, in the order that gives the client the right PDF. -->
          <ol v-if="form.manual" class="flex flex-col gap-3" :aria-label="t('accounting.send.stepsLabel')">
            <li v-if="pdfFirst" class="task-step">
              <h3 class="task-step-title"><span class="task-step-n" aria-hidden="true">1</span>{{ t('accounting.send.stepPdf') }}</h3>
              <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <button type="button" class="btn btn-sm" :disabled="pdfBusy" :aria-busy="pdfBusy || undefined" @click="pdf('download')"><AppIcon name="download" :size="16" />{{ t('accounting.pdf.download') }}</button>
                <span v-if="form.attachmentName" class="text-meta muted break-all">{{ form.attachmentName }}</span>
              </div>
            </li>
            <li v-if="pdfFirst" class="task-step">
              <h3 class="task-step-title"><span class="task-step-n" aria-hidden="true">2</span>{{ t('accounting.send.stepSend') }}</h3>
            </li>
            <li class="task-step">
              <h3 class="task-step-title"><span class="task-step-n" aria-hidden="true">{{ pdfFirst ? 3 : 1 }}</span>{{ pdfFirst ? markStep : t('accounting.send.quote.stepMark') }}</h3>
              <p v-if="!pdfFirst" class="text-meta muted -mt-1">{{ t(`accounting.send.quote.stepMarkHelp.${phase}`) }}</p>
              <label class="form-control"><span class="label">{{ t('accounting.send.toOptional') }}</span>
                <input
                  id="send-to" v-model="form.to" :disabled="form.done" inputmode="email" autocomplete="off" maxlength="2600" class="input input-sm w-full"
                  :aria-invalid="sendError?.field === 'to' || undefined" :aria-describedby="describedBy('to', 'send-addresses-help', 'send-manual-help')"
                >
              </label>
              <p v-if="sendError?.field === 'to'" id="send-to-error" role="alert" class="text-sm text-error font-semibold -mt-1">{{ sendError.message }}</p>
              <p id="send-addresses-help" class="text-meta muted -mt-1">{{ t('accounting.send.addressesHelp') }}</p>
              <p v-if="pdfFirst" id="send-manual-help" class="text-meta muted -mt-1">{{ t('accounting.send.manualHelp') }}</p>
            </li>
            <li v-if="!pdfFirst" class="task-step" :class="{ 'opacity-70': !form.done }">
              <h3 class="task-step-title"><span class="task-step-n" aria-hidden="true">2</span>{{ t('accounting.send.quote.stepSend') }}</h3>
              <p id="send-manual-help" class="text-meta muted -mt-1">{{ form.done ? t('accounting.send.quote.doneHelp') : t('accounting.send.quote.afterMark') }}</p>
              <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <button ref="downloadButton" type="button" class="btn btn-sm" :class="{ 'btn-primary': form.done }" :disabled="!form.done || pdfBusy" :aria-busy="pdfBusy || undefined" @click="pdf('download')"><AppIcon name="download" :size="16" />{{ t('accounting.pdf.download') }}</button>
              </div>
            </li>
          </ol>

          <template v-else>
            <label class="form-control"><span class="label">{{ t('accounting.send.to') }}</span>
              <input
                id="send-to" v-model="form.to" required inputmode="email" autocomplete="off" maxlength="2600" class="input input-sm w-full"
                :aria-invalid="sendError?.field === 'to' || undefined" :aria-describedby="describedBy('to', 'send-addresses-help')"
              >
            </label>
            <p v-if="sendError?.field === 'to'" id="send-to-error" role="alert" class="text-sm text-error font-semibold -mt-2">{{ sendError.message }}</p>
            <label class="form-control"><span class="label">{{ t('accounting.send.cc') }}</span>
              <input
                id="send-cc" v-model="form.cc" inputmode="email" autocomplete="off" maxlength="2600" class="input input-sm w-full"
                :aria-invalid="sendError?.field === 'cc' || undefined" :aria-describedby="describedBy('cc', 'send-addresses-help')"
              >
            </label>
            <p v-if="sendError?.field === 'cc'" id="send-cc-error" role="alert" class="text-sm text-error font-semibold -mt-2">{{ sendError.message }}</p>
            <p id="send-addresses-help" class="text-meta muted -mt-2">{{ t('accounting.send.addressesHelp') }}</p>
            <label class="form-control"><span class="label">{{ t('accounting.send.subject') }}</span>
              <input
                id="send-subject" v-model="form.subject" required maxlength="200" class="input input-sm w-full"
                :aria-invalid="sendError?.field === 'subject' || undefined" :aria-describedby="describedBy('subject')"
              >
            </label>
            <p v-if="sendError?.field === 'subject'" id="send-subject-error" role="alert" class="text-sm text-error font-semibold -mt-2">{{ sendError.message }}</p>
            <label class="form-control"><span class="label">{{ t('accounting.send.message') }}</span>
              <textarea v-model="form.message" required maxlength="5000" rows="7" class="textarea textarea-sm w-full" />
            </label>
            <p v-if="form.attachmentName" class="text-sm"><AppIcon name="invoice" :size="16" class="inline align-text-bottom" /> {{ t('accounting.send.attachment', { name: form.attachmentName }) }}</p>
          </template>
        </template>

        <p v-if="sendError && !sendError.field" id="send-error" role="alert" tabindex="-1" class="text-sm text-error font-semibold">{{ sendError.message }}</p>

        <!-- The other way to send it: a link the client opens (same component as the page's «Enllaços per compartir»). -->
        <div v-if="canShare" class="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--line)] pt-3 text-sm">
          <span class="muted flex-1 min-w-40">{{ t('accounting.send.orShare') }}</span>
          <button type="button" class="btn btn-sm" @click="share">{{ t('accounting.share.action') }}</button>
        </div>

        <div class="modal-action mt-0">
          <template v-if="form.done">
            <button type="button" class="btn btn-sm" @click="dialog?.close()">{{ t('common.close') }}</button>
          </template>
          <template v-else>
            <button type="button" class="btn btn-sm" @click="dialog?.close()">{{ t('common.cancel') }}</button>
            <button v-if="!form.failed" class="btn btn-primary btn-sm" :disabled="!form.ready" :aria-busy="form.busy || undefined">{{ form.manual ? markLabel : t('accounting.send.submit') }}</button>
          </template>
        </div>
      </form>
      <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
    </dialog>
  </Teleport>
</template>

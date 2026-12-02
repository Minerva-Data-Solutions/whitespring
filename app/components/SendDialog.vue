<script setup lang="ts">
// «Envia» (accounting-invoicing OR-7): the mail the server would send by default (recipients, subject and text from
// GET …/mail-draft), editable, with the stored PDF attached. Without SMTP the dialog says so (one block, text under the
// title) and walks through sending by hand: for an invoice, «Baixa el PDF» (the stored copy, from the dialog itself),
// send it from your own mail, then «Marca com a enviada» (nothing is mailed; the date and recipients are kept). A quote
// gets its number and its PDF when it is marked as sent, so it goes the other way round: «Marca com a enviat» first, then
// the dialog stays open on «Baixa el PDF». With SMTP the «mark as sent» path stays available for documents sent another
// way. `base` is the document's API path (`/api/v1/invoices/<id>` or `/api/v1/quotes/<id>`); `kind="quote"` uses the
// quote wording (OR-8).
interface MailDraft { to: string[], cc: string[], subject: string, message: string, attachmentName: string, mailAvailable: boolean }
const props = defineProps<{ base: string, number: string | null, kind?: 'invoice' | 'quote', version?: number }>()
const emit = defineEmits<{ sent: [doc: unknown] }>()

const { t } = useI18n()
/** The quote's own wording where it differs from an invoice's. */
const tk = (key: 'title' | 'intro' | 'noSmtp' | 'manual' | 'markSent' | 'marked' | 'stepMark' | 'stepMarkHelp' | 'stepSend' | 'doneHelp') => (props.kind === 'quote' ? `accounting.send.quote.${key}` : `accounting.send.${key}`)
const toasts = useToasts()
/** An invoice's PDF is final before it is sent; a quote's, once it is marked as sent (it takes its number then). */
const pdfFirst = computed(() => props.kind !== 'quote')
const { pdfBusy, pdf } = useDocumentPdf(() => `${props.base}/pdf`)

const dialog = ref<HTMLDialogElement>()
const downloadButton = ref<HTMLButtonElement>()
const form = reactive({ open: false, ready: false, busy: false, done: false, to: '', cc: '', subject: '', message: '', manual: false, mailAvailable: true, attachmentName: '' })

defineExpose({ open })
async function open() {
  Object.assign(form, { open: true, ready: false, busy: false, done: false, to: '', cc: '', subject: '', message: '', manual: false, mailAvailable: true, attachmentName: '' })
  void nextTick(() => dialog.value?.showModal())
  try {
    const d = await $fetch<MailDraft>(`${props.base}/mail-draft` as string)
    Object.assign(form, { ready: true, to: d.to.join(', '), cc: d.cc.join(', '), subject: d.subject, message: d.message, mailAvailable: d.mailAvailable, manual: !d.mailAvailable, attachmentName: d.attachmentName })
  }
  catch (e) {
    toasts.error(e)
    dialog.value?.close()
  }
}

const split = (s: string) => s.split(/[,;\s]+/).map(x => x.trim()).filter(Boolean)
async function submit() {
  if (form.done) return
  form.busy = true
  try {
    const reviewed = props.version === undefined ? {} : { version: props.version }
    const body = form.manual
      ? { sentManually: true, to: split(form.to), ...reviewed }
      : { to: split(form.to), cc: split(form.cc), subject: form.subject.trim(), message: form.message.trim(), ...reviewed }
    const doc = await $fetch<unknown>(`${props.base}/send` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body })
    toasts.success(t(form.manual ? tk('marked') : 'accounting.send.queued'))
    emit('sent', doc)
    if (form.manual && !pdfFirst.value) {
      // The quote now has its number and its PDF: the dialog stays on the step that is left, «Baixa el PDF».
      form.done = true
      void nextTick(() => downloadButton.value?.focus())
    }
    else dialog.value?.close()
  }
  catch (e) { toasts.error(e) }
  finally { form.busy = false }
}
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="modal" aria-labelledby="send-title" @close="form.open = false">
      <form v-if="form.open" class="modal-box max-w-lg flex flex-col gap-4" :aria-busy="!form.ready || undefined" v-submit="submit">
        <div>
          <h2 id="send-title" class="section-title">{{ t(tk('title'), { number: number ?? '' }) }}</h2>
          <p v-if="form.mailAvailable && !form.manual" class="text-sm muted mt-1">{{ t(tk('intro')) }}</p>
        </div>
        <!-- `block`: the alert's own grid would put the title and the text side by side. -->
        <div v-if="form.ready && !form.mailAvailable" role="note" class="alert alert-warning block">
          <p class="font-semibold">{{ t('accounting.send.noSmtpTitle') }}</p>
          <p class="text-sm mt-1">{{ t(tk('noSmtp')) }}</p>
        </div>
        <label v-if="form.mailAvailable" class="flex items-start gap-2 text-sm">
          <input v-model="form.manual" type="checkbox" class="checkbox checkbox-sm mt-0.5" :disabled="form.done">
          <span>{{ t(tk('manual')) }}</span>
        </label>

        <!-- By hand: numbered steps, in the order that gives the client the right PDF. -->
        <ol v-if="form.manual" class="flex flex-col gap-3" :aria-label="t('accounting.send.stepsLabel')">
          <li v-if="pdfFirst" class="task-step">
            <h3 class="task-step-title"><span class="task-step-n" aria-hidden="true">1</span>{{ t('accounting.send.stepPdf') }}</h3>
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <button type="button" class="btn btn-sm" :disabled="!form.ready || pdfBusy" :aria-busy="pdfBusy || undefined" @click="pdf('download')"><AppIcon name="download" :size="16" />{{ t('accounting.pdf.download') }}</button>
              <span v-if="form.attachmentName" class="text-meta muted break-all">{{ form.attachmentName }}</span>
            </div>
          </li>
          <li class="task-step">
            <h3 class="task-step-title"><span class="task-step-n" aria-hidden="true">{{ pdfFirst ? 2 : 1 }}</span>{{ t(pdfFirst ? tk('stepSend') : tk('stepMark')) }}</h3>
            <p v-if="!pdfFirst" class="text-meta muted -mt-1">{{ t(tk('stepMarkHelp')) }}</p>
            <label class="form-control"><span class="label">{{ t('accounting.send.toOptional') }}</span>
              <input v-model="form.to" :disabled="!form.ready || form.done" inputmode="email" autocomplete="off" maxlength="2600" class="input input-sm w-full" aria-describedby="send-addresses-help send-manual-help">
            </label>
            <p id="send-addresses-help" class="text-meta muted -mt-1">{{ t('accounting.send.addressesHelp') }}</p>
          </li>
          <li class="task-step" :class="{ 'opacity-70': !pdfFirst && !form.done }">
            <h3 class="task-step-title">
              <span class="task-step-n" aria-hidden="true">{{ pdfFirst ? 3 : 2 }}</span>{{ t(pdfFirst ? 'accounting.send.stepMark' : tk('stepSend')) }}
            </h3>
            <p id="send-manual-help" class="text-meta muted -mt-1">{{ pdfFirst ? t('accounting.send.manualHelp') : form.done ? t(tk('doneHelp')) : t('accounting.send.quote.afterMark') }}</p>
            <div v-if="!pdfFirst" class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <button ref="downloadButton" type="button" class="btn btn-sm" :class="{ 'btn-primary': form.done }" :disabled="!form.done || pdfBusy" :aria-busy="pdfBusy || undefined" @click="pdf('download')"><AppIcon name="download" :size="16" />{{ t('accounting.pdf.download') }}</button>
            </div>
          </li>
        </ol>

        <template v-else>
          <label class="form-control"><span class="label">{{ t('accounting.send.to') }}</span>
            <input v-model="form.to" required :disabled="!form.ready" inputmode="email" autocomplete="off" maxlength="2600" class="input input-sm w-full" aria-describedby="send-addresses-help">
          </label>
          <label class="form-control"><span class="label">{{ t('accounting.send.cc') }}</span>
            <input v-model="form.cc" :disabled="!form.ready" inputmode="email" autocomplete="off" maxlength="2600" class="input input-sm w-full" aria-describedby="send-addresses-help">
          </label>
          <p id="send-addresses-help" class="text-meta muted -mt-2">{{ t('accounting.send.addressesHelp') }}</p>
          <label class="form-control"><span class="label">{{ t('accounting.send.subject') }}</span>
            <input v-model="form.subject" required :disabled="!form.ready" maxlength="200" class="input input-sm w-full">
          </label>
          <label class="form-control"><span class="label">{{ t('accounting.send.message') }}</span>
            <textarea v-model="form.message" required :disabled="!form.ready" maxlength="5000" rows="7" class="textarea textarea-sm w-full" />
          </label>
          <p v-if="form.attachmentName" class="text-sm"><AppIcon name="invoice" :size="16" class="inline align-text-bottom" /> {{ t('accounting.send.attachment', { name: form.attachmentName }) }}</p>
        </template>

        <div class="modal-action mt-1">
          <template v-if="form.done">
            <button type="button" class="btn btn-sm" @click="dialog?.close()">{{ t('common.close') }}</button>
          </template>
          <template v-else>
            <button type="button" class="btn btn-sm" @click="dialog?.close()">{{ t('common.cancel') }}</button>
            <button class="btn btn-primary btn-sm" :disabled="form.busy || !form.ready">{{ form.manual ? t(tk('markSent')) : t('accounting.send.submit') }}</button>
          </template>
        </div>
      </form>
      <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
    </dialog>
  </Teleport>
</template>

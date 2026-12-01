<script setup lang="ts">
// «Envia» (accounting-invoicing OR-7): the mail the server would send by default (recipients, subject and text from
// GET …/mail-draft), editable, with the stored PDF attached. Without SMTP the dialog says so and only offers «Marca com
// a enviada» (nothing is mailed); with SMTP that option stays available for documents sent another way. `base` is the
// document's API path (`/api/v1/invoices/<id>` or `/api/v1/quotes/<id>`); `kind="quote"` uses the quote wording (OR-8).
interface MailDraft { to: string[], cc: string[], subject: string, message: string, attachmentName: string, mailAvailable: boolean }
const props = defineProps<{ base: string, number: string | null, kind?: 'invoice' | 'quote', version?: number }>()
const emit = defineEmits<{ sent: [doc: unknown] }>()

const { t } = useI18n()
/** The quote's own wording where it differs from an invoice's. */
const tk = (key: 'title' | 'intro' | 'noSmtp' | 'manual' | 'markSent' | 'marked') => (props.kind === 'quote' ? `accounting.send.quote.${key}` : `accounting.send.${key}`)
const toasts = useToasts()

const dialog = ref<HTMLDialogElement>()
const form = reactive({ open: false, ready: false, busy: false, to: '', cc: '', subject: '', message: '', manual: false, mailAvailable: true, attachmentName: '' })

defineExpose({ open })
async function open() {
  Object.assign(form, { open: true, ready: false, busy: false, to: '', cc: '', subject: '', message: '', manual: false, mailAvailable: true, attachmentName: '' })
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
  form.busy = true
  try {
    const reviewed = props.version === undefined ? {} : { version: props.version }
    const body = form.manual
      ? { sentManually: true, to: split(form.to), ...reviewed }
      : { to: split(form.to), cc: split(form.cc), subject: form.subject.trim(), message: form.message.trim(), ...reviewed }
    const doc = await $fetch<unknown>(`${props.base}/send` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body })
    dialog.value?.close()
    toasts.success(t(form.manual ? tk('marked') : 'accounting.send.queued'))
    emit('sent', doc)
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
          <p v-if="form.mailAvailable" class="text-sm muted mt-1">{{ t(tk('intro')) }}</p>
        </div>
        <div v-if="form.ready && !form.mailAvailable" role="note" class="alert alert-warning flex-col items-start gap-1">
          <p class="font-semibold">{{ t('accounting.send.noSmtpTitle') }}</p>
          <p class="text-sm">{{ t(tk('noSmtp')) }}</p>
        </div>
        <label v-if="form.mailAvailable" class="flex items-start gap-2 text-sm">
          <input v-model="form.manual" type="checkbox" class="checkbox checkbox-sm mt-0.5" aria-describedby="send-manual-help">
          <span>{{ t(tk('manual')) }}</span>
        </label>
        <p v-if="form.manual" id="send-manual-help" class="text-meta muted -mt-2">{{ t('accounting.send.manualHelp') }}</p>
        <label class="form-control"><span class="label">{{ t('accounting.send.to') }}</span>
          <input v-model="form.to" :required="!form.manual" :disabled="!form.ready" inputmode="email" autocomplete="off" maxlength="2600" class="input input-sm w-full" aria-describedby="send-addresses-help">
        </label>
        <template v-if="!form.manual">
          <label class="form-control"><span class="label">{{ t('accounting.send.cc') }}</span>
            <input v-model="form.cc" :disabled="!form.ready" inputmode="email" autocomplete="off" maxlength="2600" class="input input-sm w-full" aria-describedby="send-addresses-help">
          </label>
        </template>
        <p id="send-addresses-help" class="text-meta muted -mt-2">{{ t('accounting.send.addressesHelp') }}</p>
        <template v-if="!form.manual">
          <label class="form-control"><span class="label">{{ t('accounting.send.subject') }}</span>
            <input v-model="form.subject" required :disabled="!form.ready" maxlength="200" class="input input-sm w-full">
          </label>
          <label class="form-control"><span class="label">{{ t('accounting.send.message') }}</span>
            <textarea v-model="form.message" required :disabled="!form.ready" maxlength="5000" rows="7" class="textarea textarea-sm w-full" />
          </label>
          <p v-if="form.attachmentName" class="text-sm"><AppIcon name="invoice" :size="16" class="inline align-text-bottom" /> {{ t('accounting.send.attachment', { name: form.attachmentName }) }}</p>
        </template>
        <div class="modal-action mt-1">
          <button type="button" class="btn btn-sm" @click="dialog?.close()">{{ t('common.cancel') }}</button>
          <button class="btn btn-primary btn-sm" :disabled="form.busy || !form.ready">{{ form.manual ? t(tk('markSent')) : t('accounting.send.submit') }}</button>
        </div>
      </form>
      <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
    </dialog>
  </Teleport>
</template>

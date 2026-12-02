<script setup lang="ts">
// The dialog behind useConfirm(). Esc and «Cancel·la» answer no; focus goes back to whatever opened it.
const { t } = useI18n()
const { pending } = useConfirm()
const dialog = ref<HTMLDialogElement>()
const reason = ref('')
let answered = false

watch(pending, (p) => {
  if (!p) return
  reason.value = ''
  answered = false
  void nextTick(() => dialog.value?.showModal())
})
function answer(ok: boolean) {
  if (answered) return
  answered = true
  pending.value?.resolve({ ok, reason: reason.value.trim() })
  dialog.value?.close()
  pending.value = null
}
</script>

<template>
  <dialog ref="dialog" class="modal" aria-labelledby="confirm-title" @close="answer(false)">
    <form v-if="pending" class="modal-box max-w-md flex flex-col gap-4" @submit.prevent="answer(true)">
      <h2 id="confirm-title">{{ pending.title }}</h2>
      <p v-if="pending.text" class="muted">{{ pending.text }}</p>
      <dl v-if="pending.rows?.length" class="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1.5 text-sm border-y border-base-300 py-3">
        <template v-for="(r, i) in pending.rows" :key="i">
          <dt :class="r.strong ? 'font-semibold' : 'muted'">{{ r.label }}</dt>
          <dd class="num text-right" :class="{ 'font-semibold': r.strong }">{{ r.value }}</dd>
        </template>
      </dl>
      <p v-for="(n, i) in pending.notes ?? []" :key="`n${i}`" role="note" class="alert alert-warning text-sm">{{ n }}</p>
      <label v-if="pending.reason" class="form-control">
        <span class="label">{{ pending.reason.label }}</span>
        <input v-model="reason" :required="pending.reason.required" maxlength="500" class="input input-sm w-full" :aria-describedby="pending.reason.help ? 'confirm-reason-help' : undefined">
        <span v-if="pending.reason.help" id="confirm-reason-help" class="text-meta muted">{{ pending.reason.help }}</span>
      </label>
      <div class="modal-action mt-1">
        <button type="button" class="btn btn-sm" @click="answer(false)">{{ t('common.cancel') }}</button>
        <button class="btn btn-sm" :class="pending.danger ? 'btn-error' : 'btn-primary'">{{ pending.confirmLabel ?? t('common.confirm') }}</button>
      </div>
    </form>
    <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
  </dialog>
</template>

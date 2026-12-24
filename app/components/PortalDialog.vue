<script setup lang="ts">
// A modal dialog of the portal, both sides (a bottom sheet on a phone): open while mounted. Esc, the backdrop and the close button ask to close
// (the parent decides); the focus goes back to whatever opened it.
defineProps<{ title: string, lead?: string, wide?: boolean }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const id = useId()
const dialog = ref<HTMLDialogElement>()
onMounted(() => dialog.value?.showModal())
onBeforeUnmount(() => dialog.value?.close())
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="modal modal-bottom sm:modal-middle" :aria-labelledby="id" @cancel.prevent="emit('close')">
      <div class="modal-box flex flex-col gap-4" :class="wide ? 'sm:max-w-4xl' : 'sm:max-w-xl'">
        <div class="flex items-start gap-3">
          <div class="mr-auto min-w-0">
            <h2 :id="id" class="section-title break-words">{{ title }}</h2>
            <p v-if="lead" class="text-sm muted mt-1">{{ lead }}</p>
          </div>
          <button type="button" class="btn btn-ghost btn-sm btn-square pointer-coarse:size-11" :aria-label="t('common.close')" @click="emit('close')"><AppIcon name="close" :size="16" /></button>
        </div>
        <slot />
      </div>
      <div class="modal-backdrop" aria-hidden="true" @click="emit('close')" />
    </dialog>
  </Teleport>
</template>

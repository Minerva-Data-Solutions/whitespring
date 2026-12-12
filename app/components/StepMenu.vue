<script setup lang="ts">
import type { StepRef } from '~/components/StepDialog.vue'
// The menu of an open next step (visual-redesign OR-11/12), in «Propers passos» and on the client record: edit it, turn
// it into a task or cancel it, each through the page's StepDialog.
interface Dialogs {
  open: (m: 'edit' | 'convert', c: { id: string, name: string }, s: StepRef) => unknown
  cancel: (c: { id: string, name: string }, s: StepRef) => unknown
}
const props = defineProps<{ id: string, label: string, step: StepRef, dialogs: Dialogs | null | undefined, text?: string, buttonClass?: string }>()
const { t } = useI18n()
const items = computed(() => [{ key: 'edit', label: t('crm.editEllipsis') }, { key: 'convert', label: t('nextStep.convert') }, { key: 'cancel', label: t('nextStep.cancel'), danger: true }])
function pick(key: string) {
  const c = { id: props.step.clientId, name: props.step.clientName }
  if (key === 'cancel') props.dialogs?.cancel(c, props.step)
  else props.dialogs?.open(key as 'edit' | 'convert', c, props.step)
}
</script>

<template>
  <MenuButton :id="id" :icon="text ? undefined : 'dots'" :text="text" :label="label" :items="items" :button-class="buttonClass" @pick="pick" />
</template>

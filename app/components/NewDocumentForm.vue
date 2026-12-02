<script setup lang="ts">
// «Nova factura» / «Nou pressupost» (accounting-invoicing OR-3, OR-8): the creation form a list reveals under its
// heading (a disclosure). It opens with the focus on the client; «Cancel·la» or Esc closes it, and the list gives the
// focus back to the button that opened it. Creating makes a draft and opens its editor (useDocumentList).
const props = defineProps<{
  id: string
  title: string
  help?: string
  /** The companies that can issue; the choice is asked only when there are several. */
  entities: { id: string, name: string }[]
  creating: boolean
  clientError?: string
  create: () => Promise<void>
}>()
const emit = defineEmits<{ close: [] }>()
const clientId = defineModel<string>('clientId', { required: true })
const legalEntityId = defineModel<string>('legalEntityId', { required: true })
const { t } = useI18n()
const root = ref<HTMLFormElement>()
onMounted(() => root.value?.querySelector<HTMLElement>('[role="combobox"]')?.focus())
</script>

<template>
  <form :id="props.id" ref="root" class="flex flex-col gap-3 rounded-box border border-[var(--line)] p-3 sm:p-4" :aria-labelledby="`${props.id}-title`" v-submit="props.create" @keydown.esc="emit('close')">
    <div>
      <h3 :id="`${props.id}-title`" class="font-semibold">{{ title }}</h3>
      <p v-if="help" class="text-sm muted mt-0.5">{{ help }}</p>
    </div>
    <div class="flex flex-wrap items-end gap-3">
      <SearchPicker source="clients" v-model="clientId" required :label="t('common.client')" :error="clientError" field-class="w-full sm:w-72" />
      <label v-if="entities.length > 1" class="form-control w-full sm:w-56"><span class="label">{{ t('accounting.entity') }}</span>
        <select v-model="legalEntityId" required class="select select-sm w-full">
          <option value="" disabled>{{ t('accounting.invoices.pickEntity') }}</option>
          <option v-for="e in entities" :key="e.id" :value="e.id">{{ e.name }}</option>
        </select>
      </label>
      <div class="flex gap-2">
        <button class="btn btn-primary btn-sm" :disabled="creating">{{ t('accounting.invoices.createDraft') }}</button>
        <button type="button" class="btn btn-ghost btn-sm" @click="emit('close')">{{ t('common.cancel') }}</button>
      </div>
    </div>
  </form>
</template>

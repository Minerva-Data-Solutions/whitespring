<script setup lang="ts">
// «Proposa línies» (accounting-invoicing OR-10): the server asks the configured model for lines from the planned
// project's description and the catalogue (POST /quotes/{id}/suggest-lines) and returns them; nothing is saved. The
// person ticks the ones they want and they are added to the draft being edited (saving it is still their call).
// Prices come only from the catalogue: a line without one is added with an empty price to type.
import type { DocumentUnit } from '~/utils/documents'

export interface SuggestedLine { catalogItemId: string | null, description: string, quantity: string, unit: DocumentUnit, unitPrice: string | null }
const props = defineProps<{ quoteId: string, currency: string }>()
const emit = defineEmits<{ add: [lines: SuggestedLine[]] }>()
const { t, locale } = useI18n()
const toasts = useToasts()

const busy = ref(false)
const result = ref<{ lines: SuggestedLine[], source: 'planned_project' | 'none' } | null>(null)
const picked = ref<boolean[]>([])
async function ask() {
  busy.value = true
  try {
    result.value = await $fetch<{ lines: SuggestedLine[], source: 'planned_project' | 'none' }>(`/api/v1/quotes/${props.quoteId}/suggest-lines` as string, { method: 'POST' })
    picked.value = result.value.lines.map(() => true)
  }
  catch (e) { toasts.error(e) }
  finally { busy.value = false }
}
function add() {
  const chosen = (result.value?.lines ?? []).filter((_, i) => picked.value[i])
  if (!chosen.length) return
  emit('add', chosen)
  toasts.success(t('accounting.quotes.suggestAdded'))
  result.value = null
}
const qty = (q: string) => plainDecimal(q)
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="h-suggest" :aria-busy="busy || undefined">
    <div class="card-body gap-3">
      <div class="flex flex-wrap items-center gap-3">
        <h2 id="h-suggest" class="section-title mr-auto">{{ t('accounting.quotes.suggestTitle') }}</h2>
        <button type="button" class="btn btn-sm gap-2" :disabled="busy" @click="ask"><AppIcon name="spark" :size="16" />{{ busy ? t('accounting.quotes.suggesting') : t('accounting.quotes.suggest') }}</button>
      </div>
      <p class="text-sm muted">{{ t('accounting.quotes.suggestHelp') }}</p>
      <template v-if="result">
        <p v-if="result.source === 'none'" class="text-sm" role="status">{{ t('accounting.quotes.suggestNone') }}</p>
        <p v-else-if="!result.lines.length" class="text-sm" role="status">{{ t('accounting.quotes.suggestEmpty') }}</p>
        <fieldset v-else class="flex flex-col gap-2">
          <legend class="sr-only">{{ t('accounting.quotes.suggestTitle') }}</legend>
          <label v-for="(l, i) in result.lines" :key="i" class="flex items-start gap-3 text-sm">
            <input v-model="picked[i]" type="checkbox" class="checkbox checkbox-sm mt-0.5">
            <span class="flex flex-col">
              <span class="break-words">{{ l.description }}</span>
              <span class="text-meta muted">
                <span class="num">{{ qty(l.quantity) }}</span> × {{ t(`accounting.units.${l.unit}`) }} ·
                <span v-if="l.unitPrice" class="num">{{ formatMoney(l.unitPrice, currency, locale) }}</span><span v-else>{{ t('accounting.quotes.suggestNoPrice') }}</span>
                <template v-if="l.catalogItemId"> · {{ t('accounting.quotes.suggestCatalog') }}</template>
              </span>
            </span>
          </label>
          <div><button type="button" class="btn btn-primary btn-sm" :disabled="!picked.some(Boolean)" @click="add">{{ t('accounting.quotes.suggestAdd') }}</button></div>
        </fieldset>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
// Accounting → Catàleg (OR-2): reusable items for quote and invoice lines. Anyone with the accounting flag manages it.
// A price is optional: an item without one shows «sense preu», never 0. Archived items stay (documents keep their lines).
interface Item { id: string, name: string, description: string | null, unit: 'hour' | 'day' | 'month' | 'unit', unitPrice: string | null, currency: string, active: boolean, version: number }

const UNITS = ['hour', 'day', 'month', 'unit'] as const
const { t } = useI18n()
const { money } = useFormat()
const toasts = useToasts()
const { confirm } = useConfirm()
// A new item's currency starts as the installation's (what the API uses when it is left out), shown, never a hint.
const settings = useSettings()
const defaultCurrency = computed(() => settings.value?.currency ?? '')

const showArchived = ref(false)
const q = ref('')
const query = computed(() => ({ ...(showArchived.value ? {} : { active: 'true' }), ...(q.value.trim() ? { q: q.value.trim() } : {}) }))
const { data: items, refresh, error, status } = await useRead<Item[]>('/api/v1/catalog-items', { query, default: () => [] })

const form = reactive({ editing: null as Item | null, name: '', description: '', unit: 'hour' as Item['unit'], unitPrice: '', currency: defaultCurrency.value })
const formEl = ref<HTMLFormElement | null>(null)
function reset() { Object.assign(form, { editing: null, name: '', description: '', unit: 'hour', unitPrice: '', currency: defaultCurrency.value }) }
// The form opens on demand («Nou article» or «Edita»), with the focus on the name; «Cancel·la», Esc or saving close it
// and the focus goes back to «Nou article».
const formOpen = ref(false)
const newButton = ref<HTMLButtonElement>()
function openForm() {
  formOpen.value = true
  void nextTick(() => formEl.value?.querySelector('input')?.focus())
}
function openNew() {
  if (formOpen.value && !form.editing) return closeForm()
  reset()
  openForm()
}
function edit(i: Item) {
  Object.assign(form, { editing: i, name: i.name, description: i.description ?? '', unit: i.unit, unitPrice: i.unitPrice ?? '', currency: i.currency })
  openForm()
}
function closeForm() {
  reset()
  formOpen.value = false
  void nextTick(() => newButton.value?.focus())
}

const isDefaultCurrency = computed(() => !!defaultCurrency.value && form.currency.trim().toUpperCase() === defaultCurrency.value)

async function save() {
  const target = form.editing
  const body = {
    name: form.name, description: form.description.trim() || null, unit: form.unit,
    unitPrice: form.unitPrice.trim() ? toApiAmount(form.unitPrice) : null, ...(form.currency ? { currency: form.currency.toUpperCase() } : {}),
  }
  try {
    if (target) await $fetch<unknown>(`/api/v1/catalog-items/${target.id}` as string, { method: 'PATCH', body: { ...body, version: target.version } })
    else await $fetch<unknown>('/api/v1/catalog-items' as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body })
    toasts.success(t('common.saved'))
    closeForm()
  }
  catch (e) { toasts.error(e) }
  await refresh()
}

async function setActive(i: Item, active: boolean) {
  if (!active && !(await confirm({ title: t('accounting.archiveItemTitle', { name: i.name }), text: t('accounting.archiveItemText'), confirmLabel: t('accounting.archive') }))) return
  try { await $fetch<unknown>(`/api/v1/catalog-items/${i.id}` as string, { method: 'PATCH', body: { active, version: i.version } }) }
  catch (e) { toasts.error(e) }
  await refresh()
}
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="h-catalog">
    <div class="card-body gap-4">
      <div class="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div class="flex-1 min-w-48"><h2 id="h-catalog" class="section-title">{{ t('accounting.catalogTitle') }}</h2><p class="text-sm muted mt-1">{{ t('accounting.catalogHelp') }}</p></div>
        <button ref="newButton" type="button" class="btn btn-primary btn-sm gap-2" :aria-expanded="formOpen && !form.editing" aria-controls="item-form" @click="openNew"><AppIcon name="plus" :size="16" />{{ t('accounting.newItem') }}</button>
      </div>

      <form v-if="formOpen" id="item-form" ref="formEl" class="unfold flex flex-col gap-3 rounded-box border border-[var(--line)] p-3 sm:p-4" aria-labelledby="h-item-form" v-submit="save" @keydown.esc="closeForm">
        <h3 id="h-item-form" class="font-semibold">{{ form.editing ? t('accounting.editItem', { name: form.editing.name }) : t('accounting.newItem') }}</h3>
        <div class="grid sm:grid-cols-2 gap-3">
          <label class="form-control sm:col-span-2"><span class="label">{{ t('common.name') }}</span><input v-model="form.name" required maxlength="200" class="input input-sm w-full"></label>
          <label class="form-control sm:col-span-2"><span class="label">{{ t('common.description') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><textarea v-model="form.description" maxlength="2000" rows="2" class="textarea textarea-sm w-full" /></label>
          <label class="form-control"><span class="label">{{ t('accounting.unit') }}</span>
            <select v-model="form.unit" class="select select-sm w-full">
              <option v-for="u in UNITS" :key="u" :value="u">{{ t(`accounting.unitsPlural.${u}`) }}</option>
            </select>
          </label>
          <div class="grid grid-cols-[1fr_auto] gap-3">
            <label class="form-control"><span class="label">{{ t('accounting.unitPrice') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
              <input v-model="form.unitPrice" inputmode="decimal" :pattern="AMOUNT_PATTERN" class="input input-sm w-full num" aria-describedby="item-price-help">
            </label>
            <label class="form-control"><span class="label">{{ t('accounting.document.currency') }}</span><input v-model="form.currency" pattern="[A-Za-z]{3}" maxlength="3" :required="!defaultCurrency" class="input input-sm w-24 uppercase" :aria-describedby="isDefaultCurrency ? 'item-currency-help' : undefined"></label>
          </div>
          <p class="text-meta muted sm:col-span-2"><span id="item-price-help">{{ t('accounting.unitPriceHelp') }}</span><template v-if="isDefaultCurrency">{{ ' ' }}<span id="item-currency-help">{{ t('accounting.currencyDefaultHelp', { currency: defaultCurrency }) }}</span></template></p>
        </div>
        <div class="flex gap-2">
          <button class="btn btn-primary btn-sm">{{ form.editing ? t('common.save') : t('common.add') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" @click="closeForm">{{ t('common.cancel') }}</button>
        </div>
      </form>

      <div class="flex flex-wrap items-center gap-3">
        <label class="input input-sm search-field flex-1 min-w-48 sm:flex-none sm:w-72"><AppIcon name="search" :size="16" /><span class="sr-only">{{ t('common.search') }}</span><input v-model="q" type="search" maxlength="100" :placeholder="t('accounting.catalogSearch')"></label>
        <label class="flex items-center gap-2 cursor-pointer text-sm min-h-8"><input v-model="showArchived" type="checkbox" class="checkbox checkbox-sm">{{ t('accounting.showArchived') }}</label>
      </div>
      <LoadError v-if="error" compact @retry="refresh()" />
      <p v-else-if="!items.length && status === 'pending'" class="text-sm muted" role="status">{{ t('accounting.filters.loading') }}</p>
      <p v-else-if="!items.length" class="text-sm muted" role="status">{{ q.trim() ? t('accounting.noCatalogMatch') : t('accounting.noCatalog') }}</p>
      <ul v-else class="rows">
        <li v-for="i in items" :key="i.id" class="flex flex-wrap items-center gap-x-4 gap-y-1" :class="{ 'opacity-70': !i.active }">
          <div class="flex-1 min-w-56">
            <div class="font-semibold">{{ i.name }}
              <span v-if="!i.active" class="badge badge-sm status-pill pstatus-archived ml-1 align-middle">{{ t('accounting.archived') }}</span>
            </div>
            <div class="text-meta muted">
              <span class="num">{{ i.unitPrice == null ? t('accounting.noPricePer', { unit: t(`accounting.units.${i.unit}`) }) : t('accounting.pricePer', { price: money(i.unitPrice, i.currency), unit: t(`accounting.units.${i.unit}`) }) }}</span>
            </div>
            <div v-if="i.description" class="text-meta muted whitespace-pre-line">{{ i.description }}</div>
          </div>
          <div class="flex flex-wrap gap-1">
            <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${t('common.edit')}: ${i.name}`" :aria-expanded="formOpen && form.editing?.id === i.id" aria-controls="item-form" @click="edit(i)">{{ t('common.edit') }}</button>
            <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${i.active ? t('accounting.archive') : t('accounting.unarchive')}: ${i.name}`" @click="setActive(i, !i.active)">{{ i.active ? t('accounting.archive') : t('accounting.unarchive') }}</button>
          </div>
        </li>
      </ul>
    </div>
  </section>
</template>

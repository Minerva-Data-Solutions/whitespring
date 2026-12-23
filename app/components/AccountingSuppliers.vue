<script setup lang="ts">
// Accounting → Proveïdors (accounting-expenses OR-1): who expenses are paid to, with fiscal data and the category and
// withholding proposed for their expenses. Anyone with the accounting flag manages them. A tax id another active
// supplier already has is saved anyway: the API answers with a warning and the page says which supplier. Archived
// suppliers stay (expenses keep them). The form opens on demand («Nou proveïdor» or «Edita») with the focus on the
// name; «Cancel·la», Esc or saving close it and the focus goes back to «Nou proveïdor».
interface Supplier {
  id: string, name: string, legalName: string | null, taxId: string | null, country: string | null, addressLine1: string | null,
  addressLine2: string | null, postalCode: string | null, city: string | null, region: string | null, email: string | null, phone: string | null,
  defaultCategoryId: string | null, defaultWithholdingTypeId: string | null, notes: string | null, active: boolean, version: number
}
interface Saved extends Supplier { warnings: { code: 'supplier_tax_id_exists', supplierId: string }[] }
interface Category { id: string, name: string, active: boolean }
interface Entity { id: string, name: string, active: boolean }
interface Withholding { id: string, name: string, percent: string, active: boolean }

const { t, locale } = useI18n()
const toasts = useToasts()
const { confirm } = useConfirm()
const api = useApi()

const showArchived = ref(false)
const q = ref('')
const query = computed(() => ({ ...(showArchived.value ? {} : { active: 'true' }), ...(q.value.trim() ? { q: q.value.trim() } : {}) }))
const [{ data: suppliers, refresh, error, status }, { data: categories }, { data: withholdings }] = await Promise.all([
  useRead<Supplier[]>('/api/v1/suppliers', { query, default: () => [] }),
  useRead<Category[]>('/api/v1/expense-categories', { default: () => [] }),
  // A withholding type belongs to one company: the choice is grouped by company.
  useAsyncData('supplier-withholdings', async () => {
    const entities = await api<Entity[]>('/api/v1/legal-entities')
    const lists = await Promise.all(entities.map(e => api<Withholding[]>(`/api/v1/legal-entities/${e.id}/withholding-types` as string)))
    return entities.map((entity, i) => ({ entity, types: lists[i]! })).filter(g => g.types.length)
  }, { default: () => [] }),
])
const categoryName = (id: string | null) => categories.value.find(c => c.id === id)?.name
const withholdingName = (id: string | null) => {
  for (const g of withholdings.value) {
    const w = g.types.find(x => x.id === id)
    if (w) return `${w.name} · ${formatPercent(w.percent, locale.value)}`
  }
}

const blank = () => ({
  name: '', legalName: '', taxId: '', country: '', addressLine1: '', addressLine2: '', postalCode: '', city: '', region: '',
  email: '', phone: '', defaultCategoryId: '', defaultWithholdingTypeId: '', notes: '',
})
const form = reactive({ editing: null as Supplier | null, ...blank() })
const formEl = ref<HTMLFormElement | null>(null)
const formOpen = ref(false)
const newButton = ref<HTMLButtonElement>()
function openForm() {
  formOpen.value = true
  void nextTick(() => formEl.value?.querySelector('input')?.focus())
}
function openNew() {
  if (formOpen.value && !form.editing) return closeForm()
  Object.assign(form, { editing: null, ...blank() })
  openForm()
}
function edit(s: Supplier) {
  const v = (x: string | null) => x ?? ''
  Object.assign(form, {
    editing: s, name: s.name, legalName: v(s.legalName), taxId: v(s.taxId), country: v(s.country), addressLine1: v(s.addressLine1),
    addressLine2: v(s.addressLine2), postalCode: v(s.postalCode), city: v(s.city), region: v(s.region), email: v(s.email), phone: v(s.phone),
    defaultCategoryId: v(s.defaultCategoryId), defaultWithholdingTypeId: v(s.defaultWithholdingTypeId), notes: v(s.notes),
  })
  openForm()
}
function closeForm() {
  Object.assign(form, { editing: null, ...blank() })
  formOpen.value = false
  void nextTick(() => newButton.value?.focus())
}

// Options: the active ones, plus the one the supplier already has even if it was archived since.
const categoryOptions = computed(() => categories.value.filter(c => c.active || c.id === form.editing?.defaultCategoryId))
const withholdingGroups = computed(() => withholdings.value
  .map(g => ({ ...g, types: g.types.filter(w => w.active || w.id === form.editing?.defaultWithholdingTypeId) }))
  .filter(g => g.types.length))

const nul = (s: string) => (s.trim() ? s.trim() : null)
async function save() {
  const target = form.editing
  const body = {
    name: form.name, legalName: nul(form.legalName), taxId: nul(form.taxId), country: nul(form.country.toUpperCase()),
    addressLine1: nul(form.addressLine1), addressLine2: nul(form.addressLine2), postalCode: nul(form.postalCode), city: nul(form.city),
    region: nul(form.region), email: nul(form.email), phone: nul(form.phone), notes: nul(form.notes),
    defaultCategoryId: form.defaultCategoryId || null, defaultWithholdingTypeId: form.defaultWithholdingTypeId || null,
  }
  try {
    const saved = target
      ? await $fetch<Saved>(`/api/v1/suppliers/${target.id}` as string, { method: 'PATCH', body: { ...body, version: target.version } })
      : await $fetch<Saved>('/api/v1/suppliers' as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body })
    await refresh()
    if (saved.warnings.length) {
      const names = await Promise.all(saved.warnings.map(w => suppliers.value.find(s => s.id === w.supplierId)?.name
        ?? $fetch<Supplier>(`/api/v1/suppliers/${w.supplierId}` as string).then(s => s.name, () => '…')))
      toasts.warning(t('accounting.suppliers.taxIdRepeated', { names: names.join(', ') }))
    }
    else toasts.success(t('common.saved'))
    closeForm()
  }
  catch (e) { toasts.error(e); await refresh() }
}

async function setActive(s: Supplier, active: boolean) {
  if (!active && !(await confirm({ title: t('accounting.suppliers.archiveTitle', { name: s.name }), text: t('accounting.suppliers.archiveText'), confirmLabel: t('accounting.archive') }))) return
  try { await $fetch<unknown>(`/api/v1/suppliers/${s.id}` as string, { method: 'PATCH', body: { active, version: s.version } }) }
  catch (e) { toasts.error(e) }
  await refresh()
}
const place = (s: Supplier) => [s.city, s.country].filter(Boolean).join(' · ')
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="h-suppliers">
    <div class="card-body gap-4">
      <div class="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div class="flex-1 min-w-48"><h2 id="h-suppliers" class="section-title">{{ t('accounting.suppliers.title') }}</h2><p class="text-sm muted mt-1">{{ t('accounting.suppliers.help') }}</p></div>
        <button ref="newButton" type="button" class="btn btn-primary btn-sm gap-2" :aria-expanded="formOpen && !form.editing" aria-controls="supplier-form" @click="openNew"><AppIcon name="plus" :size="16" />{{ t('accounting.suppliers.new') }}</button>
      </div>

      <form v-if="formOpen" id="supplier-form" ref="formEl" class="unfold flex flex-col gap-3 rounded-box border border-[var(--line)] p-3 sm:p-4" aria-labelledby="h-supplier-form" v-submit="save" @keydown.esc="closeForm">
        <h3 id="h-supplier-form" class="font-semibold">{{ form.editing ? t('accounting.suppliers.edit', { name: form.editing.name }) : t('accounting.suppliers.new') }}</h3>
        <div class="grid sm:grid-cols-2 gap-3">
          <label class="form-control"><span class="label">{{ t('common.name') }}</span><input v-model="form.name" required maxlength="200" class="input input-sm w-full"></label>
          <label class="form-control"><span class="label">{{ t('clients.legalName') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.legalName" maxlength="200" class="input input-sm w-full" autocomplete="off"></label>
          <label class="form-control"><span class="label">{{ t('clients.taxId') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.taxId" maxlength="50" class="input input-sm w-full" autocomplete="off"></label>
          <label class="form-control"><span class="label">{{ t('accounting.suppliers.country') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.country" pattern="[A-Za-z]{2}" maxlength="2" class="input input-sm w-24 uppercase" autocomplete="off"></label>
          <label class="form-control sm:col-span-2"><span class="label">{{ t('accounting.address1') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.addressLine1" maxlength="200" class="input input-sm w-full" autocomplete="off"></label>
          <label class="form-control sm:col-span-2"><span class="label">{{ t('accounting.address2') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.addressLine2" maxlength="200" class="input input-sm w-full" autocomplete="off"></label>
          <label class="form-control"><span class="label">{{ t('accounting.postalCode') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.postalCode" maxlength="20" class="input input-sm w-full" autocomplete="off"></label>
          <label class="form-control"><span class="label">{{ t('accounting.city') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.city" maxlength="100" class="input input-sm w-full" autocomplete="off"></label>
          <label class="form-control"><span class="label">{{ t('accounting.region') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.region" maxlength="100" class="input input-sm w-full" autocomplete="off"></label>
          <label class="form-control"><span class="label">{{ t('common.email') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.email" type="email" class="input input-sm w-full" autocomplete="off"></label>
          <label class="form-control"><span class="label">{{ t('common.phone') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.phone" type="tel" maxlength="50" class="input input-sm w-full" autocomplete="off"></label>
        </div>
        <fieldset class="grid sm:grid-cols-2 gap-3">
          <legend class="font-semibold text-sm mb-2">{{ t('accounting.suppliers.defaults') }}</legend>
          <label class="form-control"><span class="label">{{ t('accounting.suppliers.defaultCategory') }}</span>
            <select v-model="form.defaultCategoryId" class="select select-sm w-full">
              <option value="">{{ t('accounting.suppliers.noDefault') }}</option>
              <option v-for="c in categoryOptions" :key="c.id" :value="c.id">{{ c.name }}{{ c.active ? '' : ` (${t('accounting.archived')})` }}</option>
            </select>
          </label>
          <label class="form-control"><span class="label">{{ t('accounting.suppliers.defaultWithholding') }}</span>
            <select v-model="form.defaultWithholdingTypeId" class="select select-sm w-full">
              <option value="">{{ t('accounting.suppliers.noDefault') }}</option>
              <optgroup v-for="g in withholdingGroups" :key="g.entity.id" :label="g.entity.name">
                <option v-for="w in g.types" :key="w.id" :value="w.id">{{ w.name }} · {{ formatPercent(w.percent, locale) }}{{ w.active ? '' : ` (${t('accounting.archived')})` }}</option>
              </optgroup>
            </select>
          </label>
        </fieldset>
        <label class="form-control"><span class="label">{{ t('common.notes') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><textarea v-model="form.notes" maxlength="5000" rows="2" class="textarea textarea-sm w-full" /></label>
        <div class="flex gap-2">
          <button class="btn btn-primary btn-sm">{{ form.editing ? t('common.save') : t('common.add') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" @click="closeForm">{{ t('common.cancel') }}</button>
        </div>
      </form>

      <div class="flex flex-wrap items-center gap-3">
        <label class="input input-sm search-field flex-1 min-w-48 sm:flex-none sm:w-72"><AppIcon name="search" :size="16" /><span class="sr-only">{{ t('common.search') }}</span><input v-model="q" type="search" maxlength="100" :placeholder="t('accounting.suppliers.search')"></label>
        <label class="flex items-center gap-2 cursor-pointer text-sm min-h-8"><input v-model="showArchived" type="checkbox" class="checkbox checkbox-sm">{{ t('accounting.showArchived') }}</label>
      </div>
      <LoadError v-if="error" compact @retry="refresh()" />
      <p v-else-if="!suppliers.length && status === 'pending'" class="text-sm muted" role="status">{{ t('accounting.suppliers.loading') }}</p>
      <p v-else-if="!suppliers.length" class="text-sm muted" role="status">{{ q.trim() ? t('accounting.suppliers.noMatch') : t('accounting.suppliers.none') }}</p>
      <ul v-else class="rows">
        <li v-for="s in suppliers" :key="s.id" class="flex flex-wrap items-center gap-x-4 gap-y-1" :class="{ 'opacity-70': !s.active }">
          <div class="flex-1 min-w-56">
            <div class="font-semibold">{{ s.name }}
              <span v-if="!s.active" class="badge badge-sm status-pill pstatus-archived ml-1 align-middle">{{ t('accounting.archived') }}</span>
            </div>
            <div class="text-meta muted">
              <span v-if="s.taxId" class="font-mono">{{ s.taxId }}</span><template v-if="s.taxId && (s.legalName || place(s))"> · </template>
              <template v-if="s.legalName">{{ s.legalName }}</template><template v-if="s.legalName && place(s)"> · </template>{{ place(s) }}
            </div>
            <div v-if="categoryName(s.defaultCategoryId) || withholdingName(s.defaultWithholdingTypeId)" class="text-meta muted">
              {{ [categoryName(s.defaultCategoryId), withholdingName(s.defaultWithholdingTypeId)].filter(Boolean).join(' · ') }}
            </div>
          </div>
          <div class="flex flex-wrap gap-1">
            <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${t('common.edit')}: ${s.name}`" :aria-expanded="formOpen && form.editing?.id === s.id" aria-controls="supplier-form" @click="edit(s)">{{ t('common.edit') }}</button>
            <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${s.active ? t('accounting.archive') : t('accounting.unarchive')}: ${s.name}`" @click="setActive(s, !s.active)">{{ s.active ? t('accounting.archive') : t('accounting.unarchive') }}</button>
          </div>
        </li>
      </ul>
    </div>
  </section>
</template>

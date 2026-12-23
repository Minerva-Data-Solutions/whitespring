<script setup lang="ts">
// Accounting → Configuració → Categories d'actiu (accounting-assets OR-1): the asset categories, shared by every company.
// As expense categories, anyone with the accounting flag edits them (agents too, by API). Each proposes a useful life in
// months and, optionally, a range in years (a life outside it warns, never blocks). Archived ones stay (assets keep them).
interface Category { id: string, name: string, kind: 'tangible' | 'intangible', defaultLifeMonths: number, minYears: number | null, maxYears: number | null, position: number, active: boolean, version: number }

const KINDS = ['tangible', 'intangible'] as const
const { t, locale } = useI18n()
const toasts = useToasts()
const { confirm } = useConfirm()

const showArchived = ref(false)
const query = computed(() => (showArchived.value ? {} : { active: 'true' }))
const { data: categories, refresh, error } = await useRead<Category[]>('/api/v1/asset-categories', { query, default: () => [] })

const blank = () => ({ editing: null as Category | null, name: '', kind: 'tangible' as Category['kind'], defaultLifeMonths: 60 as number | '', minYears: '' as number | '', maxYears: '' as number | '' })
const form = reactive(blank())
const formOpen = ref(false)
const addButton = ref<HTMLButtonElement>()
const formEl = ref<HTMLFormElement>()
function reset() { Object.assign(form, blank()) }
function openForm() {
  formOpen.value = true
  void nextTick(() => formEl.value?.querySelector('input')?.focus())
}
function toggle() {
  if (formOpen.value && !form.editing) return close()
  reset()
  openForm()
}
function close() {
  reset()
  formOpen.value = false
  void nextTick(() => addButton.value?.focus())
}
function edit(c: Category) {
  Object.assign(form, { editing: c, name: c.name, kind: c.kind, defaultLifeMonths: c.defaultLifeMonths, minYears: c.minYears ?? '', maxYears: c.maxYears ?? '' })
  openForm()
}
const years = (v: number | '') => (v === '' ? null : Number(v))
async function save() {
  const target = form.editing
  const body = { name: form.name, kind: form.kind, defaultLifeMonths: Number(form.defaultLifeMonths), minYears: years(form.minYears), maxYears: years(form.maxYears) }
  try {
    if (target) await $fetch<unknown>(`/api/v1/asset-categories/${target.id}` as string, { method: 'PATCH', body: { ...body, version: target.version } })
    else await $fetch<unknown>('/api/v1/asset-categories' as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body })
    toasts.success(t('common.saved'))
    close()
  }
  catch (e) { toasts.error(e) }
  await refresh()
}
async function setActive(c: Category, active: boolean) {
  if (!active && !(await confirm({ title: t('accounting.assetCategories.archiveTitle', { name: c.name }), text: t('accounting.assetCategories.archiveText'), confirmLabel: t('accounting.archive') }))) return
  try { await $fetch<unknown>(`/api/v1/asset-categories/${c.id}` as string, { method: 'PATCH', body: { active, version: c.version } }) }
  catch (e) { toasts.error(e) }
  await refresh()
}
const yearsOf = (months: number) => new Intl.NumberFormat(locale.value, { maximumFractionDigits: 1 }).format(months / 12)
function rangeOf(c: Category) {
  if (c.minYears != null && c.maxYears != null) return t('accounting.assetCategories.range', { min: c.minYears, max: c.maxYears })
  if (c.minYears != null) return t('accounting.assetCategories.rangeMin', { min: c.minYears })
  if (c.maxYears != null) return t('accounting.assetCategories.rangeMax', { max: c.maxYears })
  return ''
}
</script>

<template>
  <section id="cfg-asset-categories" class="card bg-base-100 scroll-mt-20" aria-labelledby="h-asset-categories">
    <div class="card-body gap-3">
      <div class="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div class="flex-1 min-w-48"><h2 id="h-asset-categories" class="section-title">{{ t('accounting.assetCategories.title') }}</h2><p class="text-sm muted mt-1">{{ t('accounting.assetCategories.help') }}</p></div>
        <button ref="addButton" type="button" class="btn btn-sm gap-2" :aria-expanded="formOpen && !form.editing" aria-controls="asset-category-form" @click="toggle"><AppIcon name="plus" :size="16" />{{ t('accounting.assetCategories.add') }}</button>
      </div>
      <form v-if="formOpen" id="asset-category-form" ref="formEl" class="unfold grid sm:grid-cols-2 gap-3 rounded-box border border-[var(--line)] p-3 sm:p-4" aria-labelledby="h-asset-category-form" v-submit="save" @keydown.esc="close">
        <h3 id="h-asset-category-form" class="font-semibold sm:col-span-2">{{ form.editing ? t('accounting.assetCategories.edit', { name: form.editing.name }) : t('accounting.assetCategories.new') }}</h3>
        <label class="form-control sm:col-span-2"><span class="label">{{ t('common.name') }}</span><input v-model="form.name" required maxlength="100" class="input input-sm w-full"></label>
        <label class="form-control"><span class="label">{{ t('accounting.assetCategories.kind') }}</span>
          <select v-model="form.kind" class="select select-sm w-full">
            <option v-for="k in KINDS" :key="k" :value="k">{{ t(`accounting.assetCategories.kinds.${k}`) }}</option>
          </select>
        </label>
        <label class="form-control"><span class="label">{{ t('accounting.assetCategories.life') }}</span>
          <span class="flex items-center gap-2"><input v-model.number="form.defaultLifeMonths" type="number" required min="1" max="1200" step="1" class="input input-sm w-28 num" aria-describedby="asset-category-life-help"><span aria-hidden="true">{{ t('accounting.assetCategories.months') }}</span></span>
          <span id="asset-category-life-help" class="text-meta muted">{{ t('accounting.assetCategories.lifeHelp') }}</span>
        </label>
        <label class="form-control"><span class="label">{{ t('accounting.assetCategories.minYears') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
          <input v-model.number="form.minYears" type="number" min="1" max="100" step="1" class="input input-sm w-28 num" aria-describedby="asset-category-range-help">
        </label>
        <label class="form-control"><span class="label">{{ t('accounting.assetCategories.maxYears') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
          <input v-model.number="form.maxYears" type="number" min="1" max="100" step="1" class="input input-sm w-28 num" aria-describedby="asset-category-range-help">
        </label>
        <p id="asset-category-range-help" class="text-meta muted sm:col-span-2">{{ t('accounting.assetCategories.rangeHelp') }}</p>
        <div class="sm:col-span-2 flex gap-2">
          <button class="btn btn-primary btn-sm">{{ form.editing ? t('common.save') : t('common.add') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" @click="close">{{ t('common.cancel') }}</button>
        </div>
      </form>
      <label class="flex items-center gap-2 cursor-pointer text-sm min-h-8 self-start"><input v-model="showArchived" type="checkbox" class="checkbox checkbox-sm">{{ t('accounting.showArchived') }}</label>
      <LoadError v-if="error" compact @retry="refresh()" />
      <p v-else-if="!categories.length" class="text-sm muted">{{ t('accounting.assetCategories.none') }}</p>
      <ul v-else class="rows">
        <li v-for="c in categories" :key="c.id" class="flex flex-wrap items-center gap-x-4 gap-y-1" :class="{ 'opacity-70': !c.active }">
          <div class="flex-1 min-w-56">
            <div class="font-semibold">{{ c.name }}
              <span v-if="c.kind === 'intangible'" class="badge badge-sm ml-1 align-middle">{{ t('accounting.assetCategories.kinds.intangible') }}</span>
              <span v-if="!c.active" class="badge badge-sm status-pill pstatus-archived ml-1 align-middle">{{ t('accounting.archived') }}</span>
            </div>
            <div class="text-meta muted num">
              {{ t('accounting.assetCategories.lifeOf', { months: c.defaultLifeMonths, years: yearsOf(c.defaultLifeMonths) }) }}<template v-if="rangeOf(c)"> · {{ rangeOf(c) }}</template>
            </div>
          </div>
          <div class="flex flex-wrap gap-1">
            <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${t('common.edit')}: ${c.name}`" :aria-expanded="formOpen && form.editing?.id === c.id" aria-controls="asset-category-form" @click="edit(c)">{{ t('common.edit') }}</button>
            <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${c.active ? t('accounting.archive') : t('accounting.unarchive')}: ${c.name}`" @click="setActive(c, !c.active)">{{ c.active ? t('accounting.archive') : t('accounting.unarchive') }}</button>
          </div>
        </li>
      </ul>
    </div>
  </section>
</template>

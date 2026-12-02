<script setup lang="ts">
// Accounting → Configuració → Categories (accounting-expenses OR-1): the expense categories, shared by every company.
// Unlike the rest of the configuration, anyone with the accounting flag edits them (agents too, by API). The
// deductible share is the part of the tax paid deducted by default; archived categories stay (expenses keep them).
interface Category { id: string, name: string, taxDeductiblePercent: string, kind: 'general' | 'entertainment', position: number, active: boolean, version: number }

const KINDS = ['general', 'entertainment'] as const
const { t, locale } = useI18n()
const toasts = useToasts()
const { confirm } = useConfirm()

const showArchived = ref(false)
const query = computed(() => (showArchived.value ? {} : { active: 'true' }))
const { data: categories, refresh, error } = await useFetch<Category[]>('/api/v1/expense-categories', { query, default: () => [] })

const form = reactive({ editing: null as Category | null, name: '', taxDeductiblePercent: '100', kind: 'general' as Category['kind'] })
const formOpen = ref(false)
const addButton = ref<HTMLButtonElement>()
const formEl = ref<HTMLFormElement>()
function reset() { Object.assign(form, { editing: null, name: '', taxDeductiblePercent: '100', kind: 'general' }) }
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
/** "50.00" → "50" in the edit field; sent back as typed (comma or point). */
const plain = (v: string) => (v.includes('.') ? v.replace(/\.?0+$/, '') : v)
function edit(c: Category) {
  Object.assign(form, { editing: c, name: c.name, taxDeductiblePercent: plain(c.taxDeductiblePercent), kind: c.kind })
  openForm()
}
async function save() {
  const target = form.editing
  const body = { name: form.name, taxDeductiblePercent: toApiAmount(form.taxDeductiblePercent), kind: form.kind }
  try {
    if (target) await $fetch<unknown>(`/api/v1/expense-categories/${target.id}` as string, { method: 'PATCH', body: { ...body, version: target.version } })
    else await $fetch<unknown>('/api/v1/expense-categories' as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body })
    toasts.success(t('common.saved'))
    close()
  }
  catch (e) { toasts.error(e) }
  await refresh()
}
async function setActive(c: Category, active: boolean) {
  if (!active && !(await confirm({ title: t('accounting.categories.archiveTitle', { name: c.name }), text: t('accounting.categories.archiveText'), confirmLabel: t('accounting.archive') }))) return
  try { await $fetch<unknown>(`/api/v1/expense-categories/${c.id}` as string, { method: 'PATCH', body: { active, version: c.version } }) }
  catch (e) { toasts.error(e) }
  await refresh()
}
</script>

<template>
  <section id="cfg-categories" class="card bg-base-100 scroll-mt-20" aria-labelledby="h-categories">
    <div class="card-body gap-3">
      <div class="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div class="flex-1 min-w-48"><h2 id="h-categories" class="section-title">{{ t('accounting.categories.title') }}</h2><p class="text-sm muted mt-1">{{ t('accounting.categories.help') }}</p></div>
        <button ref="addButton" type="button" class="btn btn-sm gap-2" :aria-expanded="formOpen && !form.editing" aria-controls="category-form" @click="toggle"><AppIcon name="plus" :size="16" />{{ t('accounting.categories.add') }}</button>
      </div>
      <form v-if="formOpen" id="category-form" ref="formEl" class="grid sm:grid-cols-2 gap-3 rounded-box border border-[var(--line)] p-3 sm:p-4" aria-labelledby="h-category-form" v-submit="save" @keydown.esc="close">
        <h3 id="h-category-form" class="font-semibold sm:col-span-2">{{ form.editing ? t('accounting.categories.edit', { name: form.editing.name }) : t('accounting.categories.new') }}</h3>
        <label class="form-control sm:col-span-2"><span class="label">{{ t('common.name') }}</span><input v-model="form.name" required maxlength="100" class="input input-sm w-full"></label>
        <label class="form-control"><span class="label">{{ t('accounting.categories.deductible') }}</span>
          <span class="flex items-center gap-2"><input v-model="form.taxDeductiblePercent" required inputmode="decimal" pattern="\d{1,3}([.,]\d{1,2})?" class="input input-sm w-28 num" aria-describedby="category-percent-help"><span aria-hidden="true">%</span></span>
          <span id="category-percent-help" class="text-meta muted">{{ t('accounting.categories.deductibleHelp') }}</span>
        </label>
        <label class="form-control"><span class="label">{{ t('accounting.categories.kind') }}</span>
          <select v-model="form.kind" class="select select-sm w-full" aria-describedby="category-kind-help">
            <option v-for="k in KINDS" :key="k" :value="k">{{ t(`accounting.categories.kinds.${k}`) }}</option>
          </select>
          <span id="category-kind-help" class="text-meta muted">{{ t('accounting.categories.kindHelp') }}</span>
        </label>
        <div class="sm:col-span-2 flex gap-2">
          <button class="btn btn-primary btn-sm">{{ form.editing ? t('common.save') : t('common.add') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" @click="close">{{ t('common.cancel') }}</button>
        </div>
      </form>
      <label class="flex items-center gap-2 cursor-pointer text-sm min-h-8 self-start"><input v-model="showArchived" type="checkbox" class="checkbox checkbox-sm">{{ t('accounting.showArchived') }}</label>
      <LoadError v-if="error" compact @retry="refresh()" />
      <p v-else-if="!categories.length" class="text-sm muted">{{ t('accounting.categories.none') }}</p>
      <ul v-else class="rows">
        <li v-for="c in categories" :key="c.id" class="flex flex-wrap items-center gap-x-4 gap-y-1" :class="{ 'opacity-70': !c.active }">
          <div class="flex-1 min-w-56">
            <div class="font-semibold">{{ c.name }}
              <span v-if="c.kind === 'entertainment'" class="badge badge-sm ml-1 align-middle">{{ t('accounting.categories.kinds.entertainment') }}</span>
              <span v-if="!c.active" class="badge badge-sm status-pill pstatus-archived ml-1 align-middle">{{ t('accounting.archived') }}</span>
            </div>
            <div class="text-meta muted num">{{ t('accounting.categories.deductibleOf', { percent: formatPercent(c.taxDeductiblePercent, locale) }) }}</div>
          </div>
          <div class="flex flex-wrap gap-1">
            <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${t('common.edit')}: ${c.name}`" :aria-expanded="formOpen && form.editing?.id === c.id" aria-controls="category-form" @click="edit(c)">{{ t('common.edit') }}</button>
            <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${c.active ? t('accounting.archive') : t('accounting.unarchive')}: ${c.name}`" @click="setActive(c, !c.active)">{{ c.active ? t('accounting.archive') : t('accounting.unarchive') }}</button>
          </div>
        </li>
      </ul>
    </div>
  </section>
</template>

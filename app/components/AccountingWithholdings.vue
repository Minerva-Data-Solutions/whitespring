<script setup lang="ts">
// Accounting → Configuració → Retencions (accounting-expenses OR-1): the issuing company's withholding types. Nothing
// comes preset. Everyone with the accounting flag reads them; only an admin changes them (the API decides). The form
// opens on demand, with the focus on its first field; «Cancel·la», Esc or saving close it.
interface Withholding { id: string, name: string, kind: 'professional' | 'rent' | 'non_resident' | 'other', percent: string, active: boolean, version: number }

const KINDS = ['professional', 'rent', 'non_resident', 'other'] as const
const props = defineProps<{ entityId: string, canEdit: boolean }>()
const { t, locale } = useI18n()
const toasts = useToasts()

const { data: types, refresh, error } = await useFetch<Withholding[]>(() => `/api/v1/legal-entities/${props.entityId}/withholding-types`, { default: () => [] })

const form = reactive({ editing: null as Withholding | null, name: '', kind: 'professional' as Withholding['kind'], percent: '' })
const formOpen = ref(false)
const addButton = ref<HTMLButtonElement>()
const formEl = ref<HTMLFormElement>()
function reset() { Object.assign(form, { editing: null, name: '', kind: 'professional', percent: '' }) }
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
const plain = (v: string) => (v.includes('.') ? v.replace(/\.?0+$/, '') : v)
function edit(w: Withholding) {
  Object.assign(form, { editing: w, name: w.name, kind: w.kind, percent: plain(w.percent) })
  openForm()
}
async function save() {
  const target = form.editing
  const body = { name: form.name, kind: form.kind, percent: toApiAmount(form.percent) }
  try {
    if (target) await $fetch<unknown>(`/api/v1/withholding-types/${target.id}` as string, { method: 'PATCH', body: { ...body, version: target.version } })
    else await $fetch<unknown>(`/api/v1/legal-entities/${props.entityId}/withholding-types` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body })
    toasts.success(t('common.saved'))
    close()
  }
  catch (e) { toasts.error(e) }
  await refresh()
}
async function setActive(w: Withholding, active: boolean) {
  try { await $fetch<unknown>(`/api/v1/withholding-types/${w.id}` as string, { method: 'PATCH', body: { active, version: w.version } }) }
  catch (e) { toasts.error(e) }
  await refresh()
}
watch(() => props.entityId, () => { reset(); formOpen.value = false })
</script>

<template>
  <section id="cfg-withholdings" class="card bg-base-100 scroll-mt-20" aria-labelledby="h-withholdings">
    <div class="card-body gap-3">
      <div class="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div class="flex-1 min-w-48"><h2 id="h-withholdings" class="section-title">{{ t('accounting.withholdings.title') }}</h2><p class="text-sm muted mt-1">{{ t('accounting.withholdings.help') }}</p></div>
        <button v-if="canEdit" ref="addButton" type="button" class="btn btn-sm gap-2" :aria-expanded="formOpen && !form.editing" aria-controls="withholding-form" @click="toggle"><AppIcon name="plus" :size="16" />{{ t('accounting.withholdings.add') }}</button>
      </div>
      <LoadError v-if="error" compact @retry="refresh()" />
      <p v-else-if="!types.length" class="text-sm muted">{{ t('accounting.withholdings.none') }}</p>
      <ul v-else class="rows">
        <li v-for="w in types" :key="w.id" class="flex flex-wrap items-center gap-x-4 gap-y-1" :class="{ 'opacity-70': !w.active }">
          <div class="flex-1 min-w-56">
            <div class="font-semibold">{{ w.name }} <span class="num">· {{ formatPercent(w.percent, locale) }}</span>
              <span v-if="!w.active" class="badge badge-sm status-pill pstatus-archived ml-1 align-middle">{{ t('accounting.archived') }}</span>
            </div>
            <div class="text-meta muted">{{ t(`accounting.withholdings.kinds.${w.kind}`) }}</div>
          </div>
          <div v-if="canEdit" class="flex flex-wrap gap-1">
            <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${t('common.edit')}: ${w.name}`" :aria-expanded="formOpen && form.editing?.id === w.id" aria-controls="withholding-form" @click="edit(w)">{{ t('common.edit') }}</button>
            <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${w.active ? t('accounting.archive') : t('accounting.unarchive')}: ${w.name}`" @click="setActive(w, !w.active)">{{ w.active ? t('accounting.archive') : t('accounting.unarchive') }}</button>
          </div>
        </li>
      </ul>
      <form v-if="canEdit && formOpen" id="withholding-form" ref="formEl" class="grid sm:grid-cols-2 gap-3 rounded-box border border-[var(--line)] p-3 sm:p-4" aria-labelledby="h-withholding-form" v-submit="save" @keydown.esc="close">
        <h3 id="h-withholding-form" class="font-semibold sm:col-span-2">{{ form.editing ? t('accounting.withholdings.edit', { name: form.editing.name }) : t('accounting.withholdings.new') }}</h3>
        <label class="form-control sm:col-span-2"><span class="label">{{ t('common.name') }}</span><input v-model="form.name" required maxlength="100" class="input input-sm w-full"></label>
        <label class="form-control"><span class="label">{{ t('accounting.withholdings.kind') }}</span>
          <select v-model="form.kind" class="select select-sm w-full">
            <option v-for="k in KINDS" :key="k" :value="k">{{ t(`accounting.withholdings.kinds.${k}`) }}</option>
          </select>
        </label>
        <label class="form-control"><span class="label">{{ t('accounting.percent') }}</span>
          <span class="flex items-center gap-2"><input v-model="form.percent" required inputmode="decimal" pattern="\d{1,3}([.,]\d{1,3})?" class="input input-sm w-28 num" aria-describedby="withholding-percent-help"><span aria-hidden="true">%</span></span>
          <span id="withholding-percent-help" class="text-meta muted">{{ t('accounting.percentHelp') }}</span>
        </label>
        <div class="sm:col-span-2 flex gap-2">
          <button class="btn btn-primary btn-sm">{{ form.editing ? t('common.save') : t('common.add') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" @click="close">{{ t('common.cancel') }}</button>
        </div>
      </form>
    </div>
  </section>
</template>

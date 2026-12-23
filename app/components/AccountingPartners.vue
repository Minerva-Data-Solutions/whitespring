<script setup lang="ts">
// Accounting → Personal i socis → Socis (payroll-dividends 11): who the company distributes its profit to, with their
// share if said (the active ones add up to 100 % at most: the API answers `400 shares_exceed_total`) and, optionally,
// the person of the team they are (a link only). Anyone with the accounting flag manages them. Archived partners keep
// their distributions, get no new ones and their share stops counting. The form opens on demand, like the employees'.
interface Partner {
  id: string, name: string, taxId: string | null, sharePercent: string | null, email: string | null, userId: string | null,
  notes: string | null, active: boolean, version: number
}
interface Person { id: string, name: string }

const props = defineProps<{ entityId: string }>()
const emit = defineEmits<{ changed: [] }>()
const { t, locale } = useI18n()
const toasts = useToasts()
const { confirm } = useConfirm()

const showArchived = ref(false)
const query = computed(() => (showArchived.value ? {} : { active: 'true' }))
const [{ data: partners, refresh, error, status }, { data: people }] = await Promise.all([
  useRead<Partner[]>(() => `/api/v1/legal-entities/${props.entityId}/partners`, { query, default: () => [] }),
  useRead<Person[]>('/api/v1/users', { default: () => [] }),
])
const personOf = (id: string | null) => (id ? people.value.find(p => p.id === id) ?? null : null)

const SHARE_PATTERN = String.raw`\d{1,3}([.,]\d{1,4})?`
const blank = () => ({ name: '', taxId: '', sharePercent: '', email: '', userId: '', notes: '' })
const form = reactive(blank())
const formEl = ref<HTMLFormElement>()
const v = (x: string | null) => x ?? ''
const { open: formOpen, editing, opener: newButton, openNew, edit, close: closeForm } = useInlineForm<Partner>({
  formEl, resetOn: () => props.entityId,
  load: p => Object.assign(form, p
    ? { name: p.name, taxId: v(p.taxId), sharePercent: plainDecimal(p.sharePercent), email: v(p.email), userId: v(p.userId), notes: v(p.notes) }
    : blank()),
})

const nul = (s: string) => (s.trim() ? s.trim() : null)
async function save() {
  const target = editing.value
  const body = {
    name: form.name, taxId: nul(form.taxId), sharePercent: form.sharePercent.trim() ? toApiAmount(form.sharePercent) : null,
    email: nul(form.email), userId: form.userId || null, notes: nul(form.notes),
  }
  try {
    if (target) await $fetch<unknown>(`/api/v1/partners/${target.id}` as string, { method: 'PATCH', body: { ...body, version: target.version } })
    else await $fetch<unknown>(`/api/v1/legal-entities/${props.entityId}/partners` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body })
    toasts.success(t('common.saved'))
    closeForm()
    emit('changed')
  }
  catch (e) {
    const allocated = (e as { data?: { data?: { allocated?: string } } }).data?.data?.allocated
    if (errorCode(e) === 'shares_exceed_total' && allocated) toasts.error(t('accounting.partners.sharesExceed', { allocated: formatPercent(allocated, locale.value) }))
    else toasts.error(e)
  }
  await refresh()
}

async function setActive(p: Partner, active: boolean) {
  if (!active && !(await confirm({ title: t('accounting.partners.archiveTitle', { name: p.name }), text: t('accounting.partners.archiveText'), confirmLabel: t('accounting.archive') }))) return
  try {
    await $fetch<unknown>(`/api/v1/partners/${p.id}` as string, { method: 'PATCH', body: { active, version: p.version } })
    emit('changed')
  }
  catch (err) { toasts.error(err) }
  await refresh()
}
const facts = (p: Partner) => [
  p.sharePercent ? t('accounting.partners.share', { percent: formatPercent(p.sharePercent, locale.value) }) : '',
  p.taxId ?? '',
  personOf(p.userId) ? t('accounting.employees.isPerson', { name: personOf(p.userId)!.name }) : '',
].filter(Boolean).join(' · ')
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="h-partners">
    <div class="card-body gap-4">
      <div class="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div class="flex-1 min-w-48"><h2 id="h-partners" class="section-title">{{ t('accounting.partners.title') }}</h2><p class="text-sm muted mt-1">{{ t('accounting.partners.help') }}</p></div>
        <button ref="newButton" type="button" class="btn btn-primary btn-sm gap-2" :aria-expanded="formOpen && !editing" aria-controls="partner-form" @click="openNew"><AppIcon name="plus" :size="16" />{{ t('accounting.partners.new') }}</button>
      </div>

      <form v-if="formOpen" id="partner-form" ref="formEl" class="unfold flex flex-col gap-3 rounded-box border border-[var(--line)] p-3 sm:p-4" aria-labelledby="h-partner-form" v-submit="save" @keydown.esc="closeForm">
        <h3 id="h-partner-form" class="font-semibold">{{ editing ? t('accounting.partners.edit', { name: editing.name }) : t('accounting.partners.new') }}</h3>
        <div class="grid sm:grid-cols-2 gap-3">
          <label class="form-control sm:col-span-2"><span class="label">{{ t('accounting.partners.name') }}</span><input v-model="form.name" required maxlength="200" class="input input-sm w-full" autocomplete="off"></label>
          <label class="form-control"><span class="label">{{ t('accounting.partners.taxId') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.taxId" maxlength="50" class="input input-sm w-full" autocomplete="off"></label>
          <label class="form-control"><span class="label">{{ t('accounting.partners.sharePercent') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
            <span class="flex items-center gap-2"><input v-model="form.sharePercent" inputmode="decimal" :pattern="SHARE_PATTERN" class="input input-sm w-28 num" aria-describedby="partner-share-help"><span aria-hidden="true">%</span></span>
            <span id="partner-share-help" class="text-meta muted">{{ t('accounting.partners.shareHelp') }}</span>
          </label>
          <label class="form-control"><span class="label">{{ t('common.email') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.email" type="email" class="input input-sm w-full" autocomplete="off"></label>
          <SearchPicker
            v-model="form.userId" source="people" :label="t('accounting.employees.person')" :none-label="t('accounting.employees.nobody')"
            :placeholder="t('accounting.personPicker.placeholder')" :current="personOf(editing?.userId ?? null)" :help="t('accounting.employees.personHelp')" field-class="w-full"
          />
        </div>
        <label class="form-control"><span class="label">{{ t('common.notes') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><textarea v-model="form.notes" maxlength="5000" rows="2" class="textarea textarea-sm w-full" /></label>
        <div class="flex gap-2">
          <button class="btn btn-primary btn-sm">{{ editing ? t('common.save') : t('common.add') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" @click="closeForm">{{ t('common.cancel') }}</button>
        </div>
      </form>

      <label class="flex items-center gap-2 cursor-pointer text-sm min-h-8 self-start"><input v-model="showArchived" type="checkbox" class="checkbox checkbox-sm">{{ t('accounting.showArchived') }}</label>
      <LoadError v-if="error" compact @retry="refresh()" />
      <p v-else-if="!partners.length && status === 'pending'" class="text-sm muted" role="status">{{ t('accounting.partners.loading') }}</p>
      <p v-else-if="!partners.length" class="text-sm muted" role="status">{{ t('accounting.partners.none') }}</p>
      <ul v-else class="rows">
        <li v-for="p in partners" :key="p.id" class="flex flex-wrap items-center gap-x-4 gap-y-1" :class="{ 'opacity-70': !p.active }">
          <div class="flex-1 min-w-56">
            <div class="font-semibold">{{ p.name }}
              <span v-if="!p.active" class="badge badge-sm status-pill pstatus-archived ml-1 align-middle">{{ t('accounting.archived') }}</span>
            </div>
            <div v-if="facts(p)" class="text-meta muted">{{ facts(p) }}</div>
          </div>
          <div class="flex flex-wrap gap-1">
            <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${t('common.edit')}: ${p.name}`" :aria-expanded="formOpen && editing?.id === p.id" aria-controls="partner-form" @click="edit(p)">{{ t('common.edit') }}</button>
            <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${p.active ? t('accounting.archive') : t('accounting.unarchive')}: ${p.name}`" @click="setActive(p, !p.active)">{{ p.active ? t('accounting.archive') : t('accounting.unarchive') }}</button>
          </div>
        </li>
      </ul>
    </div>
  </section>
</template>

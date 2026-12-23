<script setup lang="ts">
// Accounting → Personal i socis → Empleats (payroll-dividends 3): who the company's payrolls are for, with the data a
// payslip carries (NIA, document, CASS number, IBAN, dates) and, optionally, the person of the team they are (a link
// only: it gives no access). Anyone with the accounting flag manages them. Archived employees keep their payrolls and
// get no new ones. The form opens on demand («Nou empleat» or «Edita») with the focus on the name; «Cancel·la», Esc or
// saving close it and the focus goes back to «Nou empleat».
interface Employee {
  id: string, name: string, nia: string | null, idDocument: string | null, cassNumber: string | null, iban: string | null, email: string | null,
  startedOn: string | null, endedOn: string | null, userId: string | null, notes: string | null, active: boolean, version: number
}
interface Person { id: string, name: string }

const props = defineProps<{ entityId: string }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const { day } = useFormat()
const toasts = useToasts()
const { confirm } = useConfirm()

const showArchived = ref(false)
const query = computed(() => (showArchived.value ? {} : { active: 'true' }))
const [{ data: employees, refresh, error, status }, { data: people }] = await Promise.all([
  useRead<Employee[]>(() => `/api/v1/legal-entities/${props.entityId}/employees`, { query, default: () => [] }),
  useRead<Person[]>('/api/v1/users', { default: () => [] }),
])
const personOf = (id: string | null) => (id ? people.value.find(p => p.id === id) ?? null : null)

const blank = () => ({ name: '', nia: '', idDocument: '', cassNumber: '', iban: '', email: '', startedOn: '', endedOn: '', userId: '', notes: '' })
const form = reactive(blank())
const formEl = ref<HTMLFormElement>()
const v = (x: string | null) => x ?? ''
const { open: formOpen, editing, opener: newButton, openNew, edit, close: closeForm } = useInlineForm<Employee>({
  formEl, resetOn: () => props.entityId,
  load: e => Object.assign(form, e
    ? { name: e.name, nia: v(e.nia), idDocument: v(e.idDocument), cassNumber: v(e.cassNumber), iban: e.iban ? groupedIban(e.iban) : '',
        email: v(e.email), startedOn: v(e.startedOn), endedOn: v(e.endedOn), userId: v(e.userId), notes: v(e.notes) }
    : blank()),
})

const nul = (s: string) => (s.trim() ? s.trim() : null)
async function save() {
  const target = editing.value
  const body = {
    name: form.name, nia: nul(form.nia), idDocument: nul(form.idDocument), cassNumber: nul(form.cassNumber), iban: nul(form.iban),
    email: nul(form.email), startedOn: form.startedOn || null, endedOn: form.endedOn || null, userId: form.userId || null, notes: nul(form.notes),
  }
  try {
    if (target) await $fetch<unknown>(`/api/v1/employees/${target.id}` as string, { method: 'PATCH', body: { ...body, version: target.version } })
    else await $fetch<unknown>(`/api/v1/legal-entities/${props.entityId}/employees` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body })
    toasts.success(t('common.saved'))
    closeForm()
    emit('changed')
  }
  catch (e) { toasts.error(e) }
  await refresh()
}

async function setActive(e: Employee, active: boolean) {
  if (!active && !(await confirm({ title: t('accounting.employees.archiveTitle', { name: e.name }), text: t('accounting.employees.archiveText'), confirmLabel: t('accounting.archive') }))) return
  try {
    await $fetch<unknown>(`/api/v1/employees/${e.id}` as string, { method: 'PATCH', body: { active, version: e.version } })
    emit('changed')
  }
  catch (err) { toasts.error(err) }
  await refresh()
}
const facts = (e: Employee) => [
  e.nia ? t('accounting.employees.niaShort', { nia: e.nia }) : '',
  e.startedOn ? t(e.endedOn ? 'accounting.employees.between' : 'accounting.employees.since', { from: day(e.startedOn), to: e.endedOn ? day(e.endedOn) : '' }) : '',
  personOf(e.userId) ? t('accounting.employees.isPerson', { name: personOf(e.userId)!.name }) : '',
].filter(Boolean).join(' · ')
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="h-employees">
    <div class="card-body gap-4">
      <div class="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div class="flex-1 min-w-48"><h2 id="h-employees" class="section-title">{{ t('accounting.employees.title') }}</h2><p class="text-sm muted mt-1">{{ t('accounting.employees.help') }}</p></div>
        <button ref="newButton" type="button" class="btn btn-primary btn-sm gap-2" :aria-expanded="formOpen && !editing" aria-controls="employee-form" @click="openNew"><AppIcon name="plus" :size="16" />{{ t('accounting.employees.new') }}</button>
      </div>

      <form v-if="formOpen" id="employee-form" ref="formEl" class="unfold flex flex-col gap-3 rounded-box border border-[var(--line)] p-3 sm:p-4" aria-labelledby="h-employee-form" v-submit="save" @keydown.esc="closeForm">
        <h3 id="h-employee-form" class="font-semibold">{{ editing ? t('accounting.employees.edit', { name: editing.name }) : t('accounting.employees.new') }}</h3>
        <div class="grid sm:grid-cols-2 gap-3">
          <label class="form-control sm:col-span-2"><span class="label">{{ t('accounting.employees.name') }}</span><input v-model="form.name" required maxlength="200" class="input input-sm w-full" autocomplete="off"></label>
          <label class="form-control"><span class="label">{{ t('accounting.employees.nia') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.nia" maxlength="50" class="input input-sm w-full" autocomplete="off"></label>
          <label class="form-control"><span class="label">{{ t('accounting.employees.idDocument') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.idDocument" maxlength="50" class="input input-sm w-full" autocomplete="off"></label>
          <label class="form-control"><span class="label">{{ t('accounting.employees.cassNumber') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.cassNumber" maxlength="50" class="input input-sm w-full" autocomplete="off"></label>
          <label class="form-control"><span class="label">{{ t('accounting.employees.iban') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.iban" maxlength="50" class="input input-sm w-full font-mono" autocomplete="off"></label>
          <label class="form-control"><span class="label">{{ t('common.email') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.email" type="email" class="input input-sm w-full" autocomplete="off"></label>
          <SearchPicker
            v-model="form.userId" source="people" :label="t('accounting.employees.person')" :none-label="t('accounting.employees.nobody')"
            :placeholder="t('accounting.personPicker.placeholder')" :current="personOf(editing?.userId ?? null)" :help="t('accounting.employees.personHelp')" field-class="w-full"
          />
          <label class="form-control"><span class="label">{{ t('accounting.employees.startedOn') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.startedOn" type="date" class="input input-sm w-full"></label>
          <label class="form-control"><span class="label">{{ t('accounting.employees.endedOn') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.endedOn" type="date" :min="form.startedOn || undefined" class="input input-sm w-full"></label>
        </div>
        <label class="form-control"><span class="label">{{ t('common.notes') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><textarea v-model="form.notes" maxlength="5000" rows="2" class="textarea textarea-sm w-full" /></label>
        <div class="flex gap-2">
          <button class="btn btn-primary btn-sm">{{ editing ? t('common.save') : t('common.add') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" @click="closeForm">{{ t('common.cancel') }}</button>
        </div>
      </form>

      <label class="flex items-center gap-2 cursor-pointer text-sm min-h-8 self-start"><input v-model="showArchived" type="checkbox" class="checkbox checkbox-sm">{{ t('accounting.showArchived') }}</label>
      <LoadError v-if="error" compact @retry="refresh()" />
      <p v-else-if="!employees.length && status === 'pending'" class="text-sm muted" role="status">{{ t('accounting.employees.loading') }}</p>
      <p v-else-if="!employees.length" class="text-sm muted" role="status">{{ t('accounting.employees.none') }}</p>
      <ul v-else class="rows">
        <li v-for="e in employees" :key="e.id" class="flex flex-wrap items-center gap-x-4 gap-y-1" :class="{ 'opacity-70': !e.active }">
          <div class="flex-1 min-w-56">
            <div class="font-semibold">{{ e.name }}
              <span v-if="!e.active" class="badge badge-sm status-pill pstatus-archived ml-1 align-middle">{{ t('accounting.archived') }}</span>
            </div>
            <div v-if="facts(e)" class="text-meta muted">{{ facts(e) }}</div>
          </div>
          <div class="flex flex-wrap gap-1">
            <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${t('common.edit')}: ${e.name}`" :aria-expanded="formOpen && editing?.id === e.id" aria-controls="employee-form" @click="edit(e)">{{ t('common.edit') }}</button>
            <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${e.active ? t('accounting.archive') : t('accounting.unarchive')}: ${e.name}`" @click="setActive(e, !e.active)">{{ e.active ? t('accounting.archive') : t('accounting.unarchive') }}</button>
          </div>
        </li>
      </ul>
    </div>
  </section>
</template>

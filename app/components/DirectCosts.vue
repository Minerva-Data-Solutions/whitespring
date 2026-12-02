<script setup lang="ts">
// Direct costs of a project (finance permission), always in the project currency. A cost that comes from an expense of the
// accounting module (accounting-expenses OR-5) is read only here: «Ve d'una despesa», its rebillable mark as text, and a
// link to the expense only for people with the accounting flag; it changes or goes away from the expense.
interface Cost { id: string, description: string, amount: string, currency: string, incurredOn: string, rebillable: boolean, expenseId: string | null }

const props = defineProps<{ projectId: string, currency: string }>()
// `changed`: a cost was added, withdrawn or changed on the server — the project's economics must follow.
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const { day, money } = useFormat()
const toasts = useToasts()
const me = useMe()
const { data: costs, refresh, error } = await useFetch<Cost[]>(() => `/api/v1/projects/${props.projectId}/direct-costs`, { default: () => [] })
const form = reactive({ description: '', amount: '', incurredOn: new Date().toISOString().slice(0, 10), rebillable: false })
// Unsaved: compared with the form as it opened (or after a cost was added), every field included.
let formInitial = JSON.stringify(form)
useUnsavedForm(() => JSON.stringify(form) !== formInitial)

async function add() {
  try {
    await $fetch(`/api/v1/projects/${props.projectId}/direct-costs` as string, {
      method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { ...form, amount: toApiAmount(form.amount), currency: props.currency },
    })
    form.description = ''
    form.amount = ''
    form.rebillable = false
    formInitial = JSON.stringify(form)
    emit('changed')
  }
  catch (e) { toasts.error(e) }
  await refresh()
}
/** Passed on to the client at cost: it enters the month close of its month (month close). */
async function setRebillable(c: Cost, rebillable: boolean) {
  try { await $fetch(`/api/v1/projects/${props.projectId}/direct-costs/${c.id}` as string, { method: 'PATCH', body: { rebillable } }); emit('changed') }
  catch (e) { toasts.error(e) }
  await refresh()
}
async function remove(id: string) {
  try { await $fetch(`/api/v1/projects/${props.projectId}/direct-costs/${id}` as string, { method: 'DELETE' }); emit('changed') }
  catch (e) { toasts.error(e) }
  await refresh()
}
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="costs-heading">
    <div class="card-body gap-3">
      <h2 id="costs-heading" class="card-title">{{ t('costs.title') }}</h2>
      <LoadError v-if="error" compact @retry="refresh()" />
      <p v-else-if="!costs.length" class="text-sm muted">{{ t('costs.empty') }}</p>
      <ul v-else class="rows">
        <li v-for="c in costs" :key="c.id" class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span class="flex-1 basis-48 min-w-0 break-words">{{ c.description }} <span class="muted">· {{ day(c.incurredOn) }}</span></span>
          <span class="num font-semibold">{{ money(c.amount, c.currency) }}</span>
          <template v-if="c.expenseId">
            <span class="text-meta muted basis-full sm:basis-auto" :title="t('costs.fromExpenseHelp')">
              <span class="badge badge-sm badge-outline">{{ t('costs.fromExpense') }}</span><span class="sr-only">. {{ t('costs.fromExpenseHelp') }}</span>
              <template v-if="c.rebillable"> · {{ t('costs.rebillable') }}</template>
            </span>
            <NuxtLink v-if="me?.canManageAccounting" :to="`/accounting/expenses/${c.expenseId}`" class="btn btn-ghost btn-sm" :aria-label="`${t('costs.openExpense')}: ${c.description}`">{{ t('costs.openExpense') }}</NuxtLink>
          </template>
          <template v-else>
            <label class="label cursor-pointer gap-1.5 text-sm text-base-content"><input type="checkbox" class="checkbox checkbox-sm" :checked="c.rebillable" :aria-label="`${t('costs.rebillable')}: ${c.description}`" @change="setRebillable(c, ($event.target as HTMLInputElement).checked)">{{ t('costs.rebillable') }}</label>
            <button class="btn btn-ghost btn-sm" :aria-label="`${t('costs.withdraw')}: ${c.description}`" @click="remove(c.id)">{{ t('costs.withdraw') }}</button>
          </template>
        </li>
      </ul>
      <!-- New cost: every field with its label above it (not only a placeholder). -->
      <form class="grid gap-3 sm:grid-cols-[minmax(0,1fr)_8rem_10rem] items-end pt-3 border-t border-[var(--line)]" v-submit="add">
        <label class="form-control"><span class="label">{{ t('common.description') }}</span><input v-model="form.description" required maxlength="300" class="input input-sm w-full"></label>
        <label class="form-control"><span class="label">{{ t('costs.amount') }} ({{ currency }})</span><input v-model="form.amount" required inputmode="decimal" :pattern="AMOUNT_PATTERN" class="input input-sm w-full"></label>
        <label class="form-control"><span class="label">{{ t('common.date') }}</span><input v-model="form.incurredOn" required type="date" class="input input-sm w-full"></label>
        <div class="flex flex-wrap items-center gap-3 sm:col-span-3">
          <label class="label cursor-pointer gap-1.5 text-sm text-base-content"><input v-model="form.rebillable" type="checkbox" class="checkbox checkbox-sm">{{ t('costs.rebillable') }}</label>
          <button class="btn btn-sm">{{ t('common.add') }}</button>
        </div>
      </form>
    </div>
  </section>
</template>

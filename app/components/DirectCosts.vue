<script setup lang="ts">
// Direct costs of a project (finance permission), always in the project currency.
interface Cost { id: string, description: string, amount: string, currency: string, incurredOn: string, rebillable: boolean }

const props = defineProps<{ projectId: string, currency: string }>()
const { t } = useI18n()
const { day, money } = useFormat()
const toasts = useToasts()
const { data: costs, refresh } = await useFetch<Cost[]>(() => `/api/v1/projects/${props.projectId}/direct-costs`, { default: () => [] })
const form = reactive({ description: '', amount: '', incurredOn: new Date().toISOString().slice(0, 10), rebillable: false })

async function add() {
  try {
    await $fetch(`/api/v1/projects/${props.projectId}/direct-costs` as string, {
      method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { ...form, amount: toApiAmount(form.amount), currency: props.currency },
    })
    form.description = ''
    form.amount = ''
    form.rebillable = false
  }
  catch (e) { toasts.error(e) }
  await refresh()
}
/** Passed on to the client at cost: it enters the month close of its month (month close). */
async function setRebillable(c: Cost, rebillable: boolean) {
  try { await $fetch(`/api/v1/projects/${props.projectId}/direct-costs/${c.id}` as string, { method: 'PATCH', body: { rebillable } }) }
  catch (e) { toasts.error(e) }
  await refresh()
}
async function remove(id: string) {
  try { await $fetch(`/api/v1/projects/${props.projectId}/direct-costs/${id}` as string, { method: 'DELETE' }) }
  catch (e) { toasts.error(e) }
  await refresh()
}
</script>

<template>
  <section class="card bg-base-100">
    <div class="card-body gap-2">
      <h2 class="card-title">{{ t('costs.title') }}</h2>
      <p v-if="!costs.length" class="text-sm muted">{{ t('costs.empty') }}</p>
      <ul v-else>
        <li v-for="c in costs" :key="c.id" class="py-1 flex items-center gap-2 text-sm">
          <span class="flex-1">{{ c.description }} <span class="muted">· {{ day(c.incurredOn) }}</span></span>
          <label class="label cursor-pointer gap-1.5 text-xs text-base-content"><input type="checkbox" class="checkbox checkbox-xs" :checked="c.rebillable" :aria-label="`${t('costs.rebillable')}: ${c.description}`" @change="setRebillable(c, ($event.target as HTMLInputElement).checked)">{{ t('costs.rebillable') }}</label>
          <span class="num font-semibold">{{ money(c.amount, c.currency) }}</span>
          <button class="btn btn-ghost btn-sm" :aria-label="`${t('costs.withdraw')}: ${c.description}`" @click="remove(c.id)">{{ t('costs.withdraw') }}</button>
        </li>
      </ul>
      <form class="flex flex-wrap gap-2 items-end" v-submit="add">
        <input v-model="form.description" required maxlength="300" class="input input-sm flex-1 min-w-40" :placeholder="t('common.description')" :aria-label="t('common.description')">
        <input v-model="form.amount" required inputmode="decimal" :pattern="AMOUNT_PATTERN" class="input input-sm w-28" :placeholder="currency" :aria-label="`${t('costs.amount')} (${currency})`">
        <input v-model="form.incurredOn" required type="date" class="input input-sm" :aria-label="t('common.date')">
        <label class="label cursor-pointer gap-1.5 text-sm text-base-content"><input v-model="form.rebillable" type="checkbox" class="checkbox checkbox-sm">{{ t('costs.rebillable') }}</label>
        <button class="btn btn-sm">{{ t('common.add') }}</button>
      </form>
    </div>
  </section>
</template>

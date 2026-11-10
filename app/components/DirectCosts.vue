<script setup lang="ts">
// Direct costs of a project (finance permission), always in the project currency.
interface Cost { id: string, description: string, amount: string, currency: string, incurredOn: string }

const props = defineProps<{ projectId: string, currency: string }>()
const { t } = useI18n()
const toasts = useToasts()
const { data: costs, refresh } = await useFetch<Cost[]>(() => `/api/v1/projects/${props.projectId}/direct-costs`, { default: () => [] })
const form = reactive({ description: '', amount: '', incurredOn: new Date().toISOString().slice(0, 10) })

async function add() {
  try {
    await $fetch(`/api/v1/projects/${props.projectId}/direct-costs` as string, {
      method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { ...form, currency: props.currency },
    })
    form.description = ''
    form.amount = ''
  }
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
  <section class="card bg-base-100 border border-base-300">
    <div class="card-body p-4 gap-2">
      <h2 class="card-title text-base">{{ t('costs.title') }}</h2>
      <p v-if="!costs.length" class="text-sm opacity-70">{{ t('costs.empty') }}</p>
      <ul v-else>
        <li v-for="c in costs" :key="c.id" class="py-1 flex items-center gap-2 text-sm">
          <span class="flex-1">{{ c.description }} <span class="opacity-70">· {{ c.incurredOn }}</span></span>
          <span class="font-mono">{{ c.amount }} {{ c.currency }}</span>
          <button class="btn btn-ghost btn-xs" :aria-label="`${t('costs.withdraw')}: ${c.description}`" @click="remove(c.id)">{{ t('costs.withdraw') }}</button>
        </li>
      </ul>
      <form class="flex flex-wrap gap-2 items-end" @submit.prevent="add">
        <input v-model="form.description" required maxlength="300" class="input input-sm flex-1 min-w-40" :placeholder="t('common.description')" :aria-label="t('common.description')">
        <input v-model="form.amount" required inputmode="decimal" pattern="\d+(\.\d{1,2})?" class="input input-sm w-28" :placeholder="currency" :aria-label="`${t('costs.amount')} (${currency})`">
        <input v-model="form.incurredOn" required type="date" class="input input-sm" :aria-label="t('common.date')">
        <button class="btn btn-sm">{{ t('common.add') }}</button>
      </form>
    </div>
  </section>
</template>

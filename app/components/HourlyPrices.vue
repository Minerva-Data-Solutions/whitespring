<script setup lang="ts">
// Configuració › Preus per hora (visual-redesign OR-1): the company's hourly price and each client's own, which new
// hourly projects and hour banks inherit. Existing projects never change. Finance permission (the server checks it).
interface PriceAt { hourlyAmount: string, validFrom: string }
interface ClientPrice { clientId: string, clientName: string, hourlyAmount: string | null, validFrom: string | null, openProjects: number, version: number }
interface Prices { currency: string, company: PriceAt | null, previous: PriceAt | null, version: number, clients: ClientPrice[] }

const { t } = useI18n()
const { day, money } = useFormat()
const toasts = useToasts()
const { data, refresh, error } = await useFetch<Prices>('/api/v1/hourly-prices')
const perHour = (amount: string) => t('finance.perHour', { amount: money(amount, data.value?.currency ?? 'EUR') })

// One edit open at a time: the company's (`company`) or a client's (its id).
const editing = ref<string | null>(null)
const typed = ref('')
const saving = ref(false)
const current = computed(() => (editing.value === 'company' ? data.value?.company?.hourlyAmount ?? null : data.value?.clients.find(c => c.clientId === editing.value)?.hourlyAmount ?? null))
const parsed = computed(() => parseAmount(typed.value))
const invalid = computed(() => typed.value.trim() !== '' && parsed.value == null)
const same = computed(() => parsed.value != null && current.value != null && Number(parsed.value) === Number(current.value))

function open(key: string) {
  if (saving.value) return
  editing.value = key
  typed.value = (key === 'company' ? data.value?.company?.hourlyAmount : data.value?.clients.find(c => c.clientId === key)?.hourlyAmount)?.replace('.', ',') ?? ''
  nextTick(() => document.getElementById(`price-in-${key}`)?.focus())
}
function close() {
  const key = editing.value
  editing.value = null
  nextTick(() => document.getElementById(`price-edit-${key}`)?.focus())
}

async function save(amount: string | null) {
  const key = editing.value
  if (!key || saving.value) return
  saving.value = true
  try {
    const url = key === 'company' ? '/api/v1/hourly-prices/company' : `/api/v1/clients/${key}/hourly-price`
    // The version as read: if someone changed the price since, the server answers 409 stale instead of overwriting it.
    const version = key === 'company' ? data.value?.version ?? 0 : data.value?.clients.find(c => c.clientId === key)?.version ?? 0
    await $fetch(url as string, { method: 'PUT', headers: { 'Idempotency-Key': newKey() }, body: { hourlyAmount: amount, version } })
    toasts.success(t('common.saved'))
    await refresh()
    close()
  }
  catch (e) {
    toasts.error(e)
    // Stale: show what is saved now and keep the edit open with what was typed.
    if (errorCode(e) === 'stale') await refresh()
  }
  finally { saving.value = false }
}
</script>

<template>
  <div class="flex flex-col gap-4 max-w-4xl">
    <div v-if="error" class="card bg-base-100"><LoadError @retry="refresh()" /></div>
    <template v-else-if="data">
      <section class="card bg-base-100" aria-labelledby="price-company-h">
        <div class="card-body gap-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 id="price-company-h" class="section-title">{{ t('prices.company') }}</h2>
            <button v-if="editing !== 'company'" id="price-edit-company" type="button" class="btn btn-sm gap-1.5" @click="open('company')"><AppIcon name="edit" :size="16" />{{ data.company ? t('prices.change') : t('prices.set') }}</button>
          </div>
          <form v-if="editing === 'company'" class="flex flex-wrap items-end gap-2" @submit.prevent="parsed && !same && save(parsed)" @keydown.esc="close">
            <label class="form-control"><span class="label">{{ t('prices.perHourLabel', { currency: data.currency }) }}</span>
              <input id="price-in-company" v-model="typed" inputmode="decimal" required class="input input-sm w-32" :aria-invalid="invalid" aria-describedby="price-company-help">
            </label>
            <button class="btn btn-primary btn-sm" :disabled="saving || !parsed || same">{{ t('common.save') }}</button>
            <button type="button" class="btn btn-ghost btn-sm" @click="close">{{ t('common.cancel') }}</button>
            <p id="price-company-help" class="basis-full text-meta" :class="invalid ? 'text-[var(--late)] font-medium' : 'muted'">{{ invalid ? t('prices.invalid') : same ? t('prices.same') : t('prices.fromToday') }}</p>
          </form>
          <p v-else-if="data.company" class="flex flex-wrap items-baseline gap-x-3">
            <span class="text-3xl font-bold num">{{ perHour(data.company.hourlyAmount) }}</span>
            <span class="muted text-sm">{{ t('prices.since', { date: day(data.company.validFrom) }) }}<template v-if="data.previous"> · {{ t('prices.before', { price: perHour(data.previous.hourlyAmount) }) }}</template></span>
          </p>
          <p v-else class="muted text-sm">{{ t('prices.noCompany') }}</p>
          <p class="text-sm muted">{{ t('prices.companyHelp') }}</p>
        </div>
      </section>

      <section class="card bg-base-100" aria-labelledby="price-clients-h">
        <div class="card-body gap-2">
          <h2 id="price-clients-h" class="section-title">{{ t('prices.clients') }} <span class="text-sm font-normal muted">{{ t('prices.clientsHelp') }}</span></h2>
          <p v-if="!data.clients.length" class="muted text-sm">{{ t('prices.noClients') }}</p>
          <table v-else class="table table-sm">
            <thead><tr><th>{{ t('common.client') }}</th><th>{{ t('prices.perHourCol') }}</th><th class="text-right max-sm:hidden">{{ t('prices.openProjects') }}</th><th><span class="sr-only">{{ t('common.actions') }}</span></th></tr></thead>
            <tbody>
              <tr v-for="c in data.clients" :key="c.clientId">
                <td><NuxtLink :to="`/clients/${c.clientId}`" class="link">{{ c.clientName }}</NuxtLink></td>
                <td>
                  <form v-if="editing === c.clientId" class="flex flex-wrap items-center gap-2" @submit.prevent="parsed && !same && save(parsed)" @keydown.esc="close">
                    <input :id="`price-in-${c.clientId}`" v-model="typed" inputmode="decimal" required class="input input-sm w-28" :aria-label="t('prices.perHourFor', { client: c.clientName })" :aria-invalid="invalid">
                    <button class="btn btn-primary btn-sm" :disabled="saving || !parsed || same">{{ t('common.save') }}</button>
                    <button v-if="c.hourlyAmount" type="button" class="btn btn-ghost btn-sm" :disabled="saving" @click="save(null)">{{ t('prices.useCompany') }}</button>
                    <button type="button" class="btn btn-ghost btn-sm" @click="close">{{ t('common.cancel') }}</button>
                    <span v-if="invalid" class="basis-full text-meta text-[var(--late)] font-medium">{{ t('prices.invalid') }}</span>
                  </form>
                  <span v-else-if="c.hourlyAmount" class="font-semibold num">{{ perHour(c.hourlyAmount) }}</span>
                  <span v-else class="muted">{{ data.company ? t('prices.companyOne', { price: perHour(data.company.hourlyAmount) }) : t('prices.none') }}</span>
                </td>
                <td class="text-right num max-sm:hidden">{{ c.openProjects }}</td>
                <td class="text-right"><button v-if="editing !== c.clientId" :id="`price-edit-${c.clientId}`" type="button" class="btn btn-ghost btn-sm" :aria-label="`${c.hourlyAmount ? t('prices.change') : t('prices.setOwn')}: ${c.clientName}`" @click="open(c.clientId)">{{ c.hourlyAmount ? t('prices.change') : t('prices.setOwn') }}</button></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
      <p class="text-sm muted">{{ t('prices.costsNote') }} <NuxtLink :to="{ query: { tab: 'rates' } }" class="link">{{ t('settings.section.rates.title') }}</NuxtLink>.</p>
    </template>
  </div>
</template>

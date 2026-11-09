<script setup lang="ts">
// Internal cost rates by period (finance permission). Every save first asks the API for its impact on worked sessions:
// if any session would change value, the change becomes an explicit retroactive correction with a reason.
interface Rate { id: string, userId: string | null, userName: string | null, hourlyAmount: string, currency: string, validFrom: string, validTo: string | null, version: number }
interface Impact { sessions: number, seconds: number, before: Record<string, string>, after: Record<string, string>, unknownBefore: number, unknownAfter: number }

const props = defineProps<{ people: { id: string, name: string, banned?: boolean | null }[], defaultCurrency: string }>()
const { t } = useI18n()
const toasts = useToasts()
const { data: rates, refresh } = await useFetch<Rate[]>('/api/v1/cost-rates', { default: () => [] })

const today = new Date().toISOString().slice(0, 10)
const form = reactive({ editing: null as Rate | null, userId: '', hourlyAmount: '', currency: props.defaultCurrency, validFrom: today, validTo: '' })
const impact = ref<Impact | null>(null)
const reason = ref('')

function reset() {
  Object.assign(form, { editing: null, userId: '', hourlyAmount: '', currency: props.defaultCurrency, validFrom: today, validTo: '' })
  impact.value = null
  reason.value = ''
}
function edit(r: Rate) {
  Object.assign(form, { editing: r, userId: r.userId ?? '', hourlyAmount: r.hourlyAmount, currency: r.currency, validFrom: r.validFrom, validTo: r.validTo ?? '' })
  impact.value = null
  reason.value = ''
}
const payload = () => ({ hourlyAmount: form.hourlyAmount, currency: form.currency, validFrom: form.validFrom, validTo: form.validTo || null })

async function save() {
  try {
    // Step 1: preview. Step 2 (only if sessions change): the same request with a reason.
    if (!impact.value) {
      const preview = await $fetch<Impact>('/api/v1/cost-rates/impact', {
        method: 'POST', body: form.editing ? { id: form.editing.id, ...payload() } : { userId: form.userId || null, ...payload() },
      })
      if (preview.sessions > 0) { impact.value = preview; return }
    }
    const extra = impact.value ? { reason: reason.value } : {}
    if (form.editing) await $fetch(`/api/v1/cost-rates/${form.editing.id}` as string, { method: 'PATCH', body: { version: form.editing.version, ...payload(), ...extra } })
    else await $fetch('/api/v1/cost-rates', { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { userId: form.userId || null, ...payload(), ...extra } })
    toasts.success(t('common.saved'))
    reset()
  }
  catch (e) { toasts.error(e) }
  await refresh()
}
const totals = (m: Record<string, string>) => Object.entries(m).map(([c, v]) => `${v} ${c}`).join(' · ') || '—'
const groups = computed(() => {
  const map = new Map<string, Rate[]>()
  for (const r of rates.value) map.set(r.userId ?? '', [...(map.get(r.userId ?? '') ?? []), r])
  return [...map.entries()].map(([k, list]) => ({ key: k, name: k ? list[0]!.userName : t('rates.general'), list }))
})
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="card bg-base-100 border border-base-300">
      <div class="card-body p-4 gap-2">
        <h2 class="font-semibold">{{ t('rates.title') }}</h2>
        <p class="text-sm">{{ t('rates.help') }}</p>
        <p v-if="!rates.length" class="text-sm opacity-70">{{ t('rates.empty') }}</p>
        <div v-for="g in groups" :key="g.key" class="mt-2">
          <h3 class="text-sm font-medium">{{ g.name }}</h3>
          <ul>
            <li v-for="r in g.list" :key="r.id" class="py-1 flex flex-wrap items-center gap-2 text-sm">
              <span class="font-mono">{{ r.hourlyAmount }} {{ r.currency }}/h</span>
              <span class="opacity-70 flex-1">{{ r.validTo ? t('rates.between', { from: r.validFrom, to: r.validTo }) : t('rates.since', { from: r.validFrom }) }}</span>
              <button class="btn btn-ghost btn-xs" @click="edit(r)">{{ t('rates.correct') }}</button>
            </li>
          </ul>
        </div>
      </div>
    </div>

    <form class="card bg-base-100 border border-base-300" @submit.prevent="save">
      <div class="card-body p-4 gap-2">
        <h2 class="font-semibold">{{ form.editing ? t('rates.correctTitle') : t('rates.newTitle') }}</h2>
        <p class="text-xs opacity-70">{{ form.editing ? t('rates.correctHelp') : t('rates.newHelp') }}</p>
        <div class="flex flex-wrap gap-2 items-end">
          <label class="form-control"><span class="label text-sm">{{ t('common.person') }}</span>
            <select v-model="form.userId" class="select select-sm" :disabled="!!form.editing">
              <option value="">{{ t('rates.general') }}</option>
              <option v-for="p in people" :key="p.id" :value="p.id">{{ p.name }}</option>
            </select>
          </label>
          <label class="form-control"><span class="label text-sm">{{ t('rates.hourly') }}</span><input v-model="form.hourlyAmount" required inputmode="decimal" pattern="\d+(\.\d{1,2})?" class="input input-sm w-28" @input="impact = null"></label>
          <label class="form-control"><span class="label text-sm">{{ t('rates.currency') }}</span><input v-model="form.currency" required pattern="[A-Z]{3}" class="input input-sm w-20" @input="impact = null"></label>
          <label class="form-control"><span class="label text-sm">{{ t('rates.from') }}</span><input v-model="form.validFrom" required type="date" class="input input-sm" @input="impact = null"></label>
          <label class="form-control"><span class="label text-sm">{{ t('rates.to') }} ({{ t('common.optional') }})</span><input v-model="form.validTo" type="date" class="input input-sm" @input="impact = null"></label>
        </div>
        <div v-if="impact" role="alert" class="alert alert-warning block">
          <p class="text-sm font-medium">{{ t('rates.retroactive', { n: impact.sessions, hours: formatDuration(impact.seconds) }, impact.sessions) }}</p>
          <p class="text-sm">{{ t('rates.impactBefore') }}: {{ totals(impact.before) }}<span v-if="impact.unknownBefore"> · {{ t('rates.unknown', { n: impact.unknownBefore }, impact.unknownBefore) }}</span></p>
          <p class="text-sm">{{ t('rates.impactAfter') }}: {{ totals(impact.after) }}<span v-if="impact.unknownAfter"> · {{ t('rates.unknown', { n: impact.unknownAfter }, impact.unknownAfter) }}</span></p>
          <label class="form-control mt-2"><span class="label text-sm">{{ t('budget.reason') }}</span><textarea v-model="reason" required maxlength="500" rows="2" class="textarea textarea-sm w-full text-base-content" /></label>
        </div>
        <div class="flex gap-2">
          <button class="btn btn-primary btn-sm">{{ impact ? t('rates.confirmCorrection') : t('common.save') }}</button>
          <button v-if="form.editing || impact" type="button" class="btn btn-ghost btn-sm" @click="reset">{{ t('common.cancel') }}</button>
        </div>
      </div>
    </form>
  </div>
</template>

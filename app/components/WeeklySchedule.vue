<script setup lang="ts">
// A weekly schedule (capacity 02): hours per weekday from a date on — the company's (`userId` null, admin) or a
// person's own (that person or an admin). Planning data, not attendance. Earlier rows keep ruling their own dates.
interface Row { id: string, userId: string | null, validFrom: string, minutes: number[], version: number }

const props = defineProps<{ userId: string | null, editable: boolean }>()
const { t, locale } = useI18n()
const { day } = useFormat()
const toasts = useToasts()
const tz = useTz()
const { data: rows, refresh, error } = await useFetch<Row[]>('/api/v1/work-schedules', { query: computed(() => (props.userId ? { userId: props.userId } : {})), default: () => [] })
const weekdays = computed(() => Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(locale.value, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 10, 16 + i)))))
const form = reactive({ validFrom: todayInTz(tz.value), hours: [8, 8, 8, 8, 8, 0, 0].map(String) })
// Hours with at most two decimals: what the field accepts back.
const show = (r: Row | undefined) => { if (r) form.hours = r.minutes.map(m => String(Math.round(m / 60 * 100) / 100)) }
// On load (and after saving): the schedule in force on the chosen date. Choosing a date that has its own row shows that
// row's hours — the ones a save would replace, with its version; any other date keeps what was typed.
watch(rows, () => show([...rows.value].reverse().find(r => r.validFrom <= form.validFrom) ?? rows.value[0]), { immediate: true })
watch(() => form.validFrom, d => show(rows.value.find(r => r.validFrom === d)))
const hours = (m: number) => (m % 60 ? formatDuration(m * 60) : `${m / 60} h`)

async function save() {
  try {
    await $fetch('/api/v1/work-schedules' as string, { method: 'PUT', body: { userId: props.userId, validFrom: form.validFrom, minutes: form.hours.map(h => Math.round(Number(String(h).replace(',', '.')) * 60)), version: rows.value.find(r => r.validFrom === form.validFrom)?.version } })
    toasts.success(t('common.saved'))
  }
  catch (e) { toasts.error(e) }
  await refresh()
}
async function remove(r: Row) {
  try { await $fetch(`/api/v1/work-schedules/${r.id}` as string, { method: 'DELETE' }) }
  catch (e) { toasts.error(e) }
  await refresh()
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <LoadError v-if="error" compact @retry="refresh()" />
    <template v-else>
      <p v-if="!rows.length" class="text-sm muted">{{ userId ? t('capacity.schedule.noneOwn') : t('capacity.schedule.noneCompany') }}</p>
      <ul v-else class="rows">
        <li v-for="r in rows" :key="r.id" class="flex flex-wrap items-center gap-x-3 gap-y-1 py-1 text-sm">
          <span class="font-semibold">{{ t('capacity.schedule.since', { date: day(r.validFrom) }) }}</span>
          <span class="num flex-1 min-w-48">{{ r.minutes.map((m, i) => `${weekdays[i]} ${hours(m)}`).join(' · ') }}</span>
          <button v-if="editable" type="button" class="btn btn-ghost btn-sm" @click="remove(r)">{{ t('common.delete') }}<span class="sr-only">: {{ t('capacity.schedule.since', { date: day(r.validFrom) }) }}</span></button>
        </li>
      </ul>
      <form v-if="editable" class="flex flex-col gap-2" v-submit="save">
        <fieldset class="flex flex-wrap gap-2 items-end">
          <legend class="sr-only">{{ t('capacity.schedule.hoursPerDay') }}</legend>
          <label v-for="(w, i) in weekdays" :key="i" class="form-control w-16"><span class="label text-xs">{{ w }}</span>
            <input v-model="form.hours[i]" required inputmode="decimal" pattern="^([0-9]|1[0-9]|2[0-4])([.,][0-9]{1,2})?$" class="input input-sm w-full" :aria-label="`${t('capacity.schedule.hoursOn')} ${w}`">
          </label>
        </fieldset>
        <div class="flex flex-wrap gap-2 items-end">
          <label class="form-control"><span class="label">{{ t('capacity.schedule.from') }}</span><input v-model="form.validFrom" required type="date" class="input input-sm"></label>
          <button class="btn btn-sm btn-primary">{{ t('capacity.schedule.save') }}</button>
        </div>
      </form>
    </template>
  </div>
</template>

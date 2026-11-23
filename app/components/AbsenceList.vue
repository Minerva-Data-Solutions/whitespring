<script setup lang="ts">
// «When I am not here» (capacity 02): whole days or some hours a day, no type and no approval. The note is the
// person's own: the API only returns it to them.
interface Absence { id: string, userId: string, startsOn: string, endsOn: string, minutesPerDay: number | null, note?: string | null, version: number }

const props = defineProps<{ userId: string }>()
const { t } = useI18n()
const { day } = useFormat()
const toasts = useToasts()
const tz = useTz()
const me = useMe()
const today = todayInTz(tz.value)
const { data: list, refresh, error } = await useFetch<Absence[]>('/api/v1/absences', { query: computed(() => ({ userId: props.userId, from: addDays(today, -31) })), default: () => [] })
const mine = computed(() => props.userId === me.value?.id)
const form = reactive({ startsOn: today, endsOn: today, wholeDay: true, hours: '', note: '' })

async function add() {
  try {
    await $fetch('/api/v1/absences' as string, {
      method: 'POST', headers: { 'Idempotency-Key': newKey() },
      body: { userId: props.userId, startsOn: form.startsOn, endsOn: form.endsOn, minutesPerDay: form.wholeDay ? null : Math.round(Number(form.hours.replace(',', '.')) * 60), ...(mine.value && form.note ? { note: form.note } : {}) },
    })
    toasts.success(t('common.saved'))
    Object.assign(form, { hours: '', note: '' })
  }
  catch (e) { toasts.error(e) }
  await refresh()
}
async function remove(a: Absence) {
  try { await $fetch(`/api/v1/absences/${a.id}` as string, { method: 'DELETE' }) }
  catch (e) { toasts.error(e) }
  await refresh()
}
const when = (a: Absence) => (a.startsOn === a.endsOn ? day(a.startsOn) : t('capacity.absence.range', { from: day(a.startsOn), to: day(a.endsOn) }))
</script>

<template>
  <div class="flex flex-col gap-3">
    <LoadError v-if="error" compact @retry="refresh()" />
    <template v-else>
      <p v-if="!list.length" class="text-sm muted">{{ t('capacity.absence.none') }}</p>
      <ul v-else class="rows">
        <li v-for="a in list" :key="a.id" class="flex flex-wrap items-center gap-x-3 gap-y-1 py-1 text-sm">
          <span class="font-semibold">{{ when(a) }}</span>
          <span>{{ a.minutesPerDay == null ? t('capacity.absence.wholeDay') : t('capacity.absence.hoursADay', { hours: formatDuration(a.minutesPerDay * 60) }) }}</span>
          <span v-if="a.note" class="muted flex-1 min-w-32">{{ a.note }}</span>
          <span v-else class="flex-1" />
          <button type="button" class="btn btn-ghost btn-sm" @click="remove(a)">{{ t('common.delete') }}<span class="sr-only">: {{ when(a) }}</span></button>
        </li>
      </ul>
      <form class="flex flex-wrap gap-2 items-end" @submit.prevent="add">
        <label class="form-control"><span class="label">{{ t('capacity.absence.from') }}</span><input v-model="form.startsOn" required type="date" class="input input-sm"></label>
        <label class="form-control"><span class="label">{{ t('capacity.absence.to') }}</span><input v-model="form.endsOn" required type="date" :min="form.startsOn" class="input input-sm"></label>
        <fieldset class="flex flex-col gap-1">
          <legend class="label text-sm">{{ t('capacity.absence.how') }}</legend>
          <label class="label cursor-pointer justify-start gap-2 min-h-6"><input v-model="form.wholeDay" type="radio" :value="true" class="radio radio-sm">{{ t('capacity.absence.wholeDay') }}</label>
          <label class="label cursor-pointer justify-start gap-2 min-h-6"><input v-model="form.wholeDay" type="radio" :value="false" class="radio radio-sm">{{ t('capacity.absence.someHours') }}</label>
        </fieldset>
        <label v-if="!form.wholeDay" class="form-control"><span class="label">{{ t('capacity.absence.hours') }}</span><input v-model="form.hours" required inputmode="decimal" pattern="^([0-9]|1[0-9]|2[0-4])([.,][0-9]{1,2})?$" class="input input-sm w-20"></label>
        <label v-if="mine" class="form-control flex-1 min-w-40"><span class="label">{{ t('capacity.absence.note') }}</span><input v-model="form.note" maxlength="500" class="input input-sm w-full" aria-describedby="absence-note-help"></label>
        <button class="btn btn-sm btn-primary">{{ t('capacity.absence.add') }}</button>
      </form>
      <p v-if="mine" id="absence-note-help" class="text-meta muted">{{ t('capacity.absence.noteHelp') }}</p>
    </template>
  </div>
</template>

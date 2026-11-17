<script setup lang="ts">
// Fields of a goal (quick-list-goals 04): scope, period, measure and target, title, description, person responsible and
// whether it repeats. Scope, period and measure are fixed once created (`editing`).
export interface GoalDraft { scope: 'company' | 'personal', period: 'week' | 'month', startsOn: string, title: string, description: string, measure: 'counter' | 'items' | 'binary', target: string, ownerId: string, repeats: boolean }
const model = defineModel<GoalDraft>({ required: true })
const props = defineProps<{ editing?: boolean, today: string }>()
const { t, locale } = useI18n()
const { data: people } = useFetch<{ id: string, name: string, kind?: string }[]>('/api/v1/users', { default: () => [] })
const persons = computed(() => people.value.filter(p => p.kind !== 'agent'))
// Start of this period and the next one, so the choice is «this week / next week» rather than a raw date.
const starts = computed(() => {
  if (model.value.period === 'week') { const m = mondayOf(props.today); return [{ key: 'thisWeek', day: m }, { key: 'nextWeek', day: addDays(m, 7) }] }
  const first = `${props.today.slice(0, 7)}-01`
  const [y, mo] = first.split('-').map(Number) as [number, number]
  return [{ key: 'thisMonth', day: first }, { key: 'nextMonth', day: new Date(Date.UTC(y, mo, 1)).toISOString().slice(0, 10) }]
})
watch(() => model.value.period, () => { if (!props.editing) model.value.startsOn = starts.value[0]!.day })
const range = (d: string) => (model.value.period === 'week' ? formatDayRange(d, addDays(d, 6), locale.value) : new Intl.DateTimeFormat(locale.value, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`)))
</script>

<template>
  <div class="grid gap-3 sm:grid-cols-2">
    <fieldset v-if="!editing" class="flex flex-col gap-1">
      <legend class="label">{{ t('goals.scope') }}</legend>
      <label class="flex items-center gap-2 text-sm"><input v-model="model.scope" type="radio" value="company" class="radio radio-sm"> {{ t('goals.scopeCompany') }}</label>
      <label class="flex items-center gap-2 text-sm"><input v-model="model.scope" type="radio" value="personal" class="radio radio-sm"> {{ t('goals.scopePersonal') }}</label>
    </fieldset>
    <div v-if="!editing" class="flex flex-col gap-2">
      <label class="form-control"><span class="label">{{ t('goals.period') }}</span>
        <select v-model="model.period" class="select select-sm w-full"><option value="week">{{ t('goals.week') }}</option><option value="month">{{ t('goals.month') }}</option></select>
      </label>
      <label class="form-control"><span class="label">{{ t('goals.when') }}</span>
        <select v-model="model.startsOn" class="select select-sm w-full"><option v-for="s in starts" :key="s.day" :value="s.day">{{ t(`goals.${s.key}`) }} ({{ range(s.day) }})</option></select>
      </label>
    </div>
    <label class="form-control sm:col-span-2"><span class="label">{{ t('goals.what') }}</span><input v-model="model.title" required maxlength="300" class="input input-sm w-full" :placeholder="t('goals.whatPlaceholder')"></label>
    <fieldset v-if="!editing" class="flex flex-col gap-1 sm:col-span-2">
      <legend class="label">{{ t('goals.measure') }}</legend>
      <label v-for="m in ['counter', 'items', 'binary']" :key="m" class="flex items-start gap-2 text-sm"><input v-model="model.measure" type="radio" :value="m" class="radio radio-sm mt-0.5"> <span>{{ t(`goals.measures.${m}`) }} <span class="muted">— {{ t(`goals.measureHelp.${m}`) }}</span></span></label>
    </fieldset>
    <label v-if="model.measure === 'counter'" class="form-control"><span class="label">{{ t('goals.target') }}</span><input v-model="model.target" type="number" min="1" required class="input input-sm w-full num"></label>
    <label v-if="model.scope === 'company'" class="form-control"><span class="label">{{ t('goals.owner') }}</span>
      <select v-model="model.ownerId" required class="select select-sm w-full"><option v-for="p in persons" :key="p.id" :value="p.id">{{ p.name }}</option></select>
    </label>
    <label class="form-control sm:col-span-2"><span class="label">{{ t('goals.description') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><textarea v-model="model.description" rows="3" maxlength="20000" class="textarea textarea-sm w-full" /></label>
    <label v-if="!editing" class="flex items-center gap-2 text-sm sm:col-span-2"><input v-model="model.repeats" type="checkbox" class="checkbox checkbox-sm"> {{ t(model.period === 'week' ? 'goals.repeatsWeek' : 'goals.repeatsMonth') }}</label>
    <p v-if="model.scope === 'personal'" class="text-meta muted sm:col-span-2">{{ t('goals.personalHelp') }}</p>
  </div>
</template>

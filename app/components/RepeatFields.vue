<script setup lang="ts">
// How an item repeats (quick-list-goals 07): six fixed patterns, «every N», the weekdays for weekly and the day of the
// month for monthly, quarterly and yearly. `null` = it does not repeat.
import type { RepeatRule } from '~/utils/repeat'
const model = defineModel<RepeatRule | null>({ required: true })
const { t, locale } = useI18n()
const FREQS = ['daily', 'weekdays', 'weekly', 'monthly', 'quarterly', 'yearly'] as const
const freq = computed({
  get: () => model.value?.freq ?? '',
  set: (f: string) => { model.value = f ? { freq: f as RepeatRule['freq'], interval: model.value?.interval ?? 1, ...(f === 'weekly' ? { weekdays: model.value?.weekdays ?? [1] } : {}) } : null },
})
const days = [1, 2, 3, 4, 5, 6, 7].map(n => ({ n, name: new Intl.DateTimeFormat(locale.value, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 10, 15 + n))) }))
function toggleDay(n: number) {
  if (!model.value) return
  const set = new Set(model.value.weekdays ?? [])
  if (set.has(n)) set.delete(n)
  else set.add(n)
  if (set.size) model.value = { ...model.value, weekdays: [...set].sort() }
}
const monthly = computed(() => ['monthly', 'quarterly', 'yearly'].includes(model.value?.freq ?? ''))
const lastDay = computed({
  get: () => model.value?.monthDay === 'last',
  set: (v: boolean) => { if (model.value) model.value = { ...model.value, monthDay: v ? 'last' : undefined } },
})
</script>

<template>
  <fieldset class="flex flex-col gap-2">
    <legend class="label">{{ t('repeat.label') }}</legend>
    <div class="flex flex-wrap items-end gap-3">
      <select v-model="freq" class="select select-sm w-auto" :aria-label="t('repeat.label')">
        <option value="">{{ t('repeat.none') }}</option>
        <option v-for="f in FREQS" :key="f" :value="f">{{ t(`repeat.freq.${f}`) }}</option>
      </select>
      <label v-if="model" class="flex items-center gap-2 text-sm">{{ t('repeat.everyN') }}
        <input v-model.number="model.interval" type="number" min="1" max="12" required class="input input-sm w-20 num">
        <span>{{ t(`repeat.unit.${model.freq}`, model.interval) }}</span>
      </label>
    </div>
    <div v-if="model?.freq === 'weekly'" class="flex flex-wrap gap-2" role="group" :aria-label="t('repeat.weekdays')">
      <label v-for="d in days" :key="d.n" class="flex items-center gap-1 text-sm"><input type="checkbox" class="checkbox checkbox-sm" :checked="model.weekdays?.includes(d.n)" @change="toggleDay(d.n)"> {{ d.name }}</label>
    </div>
    <div v-if="model && monthly" class="flex flex-wrap items-center gap-3 text-sm">
      <label class="flex items-center gap-2">{{ t('repeat.monthDay') }}
        <input :value="model.monthDay === 'last' ? '' : model.monthDay" type="number" min="1" max="31" class="input input-sm w-20 num" :disabled="lastDay" @input="model = { ...model!, monthDay: ($event.target as HTMLInputElement).value ? Number(($event.target as HTMLInputElement).value) : undefined }">
      </label>
      <label class="flex items-center gap-2"><input v-model="lastDay" type="checkbox" class="checkbox checkbox-sm"> {{ t('repeat.lastDay') }}</label>
    </div>
    <p v-if="model" class="text-meta muted">{{ t('repeat.help') }}</p>
  </fieldset>
</template>

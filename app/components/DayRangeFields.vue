<script setup lang="ts">
// A period of civil days (accounting-treasury refactor): a preset (`presets`, from `DAY_PRESETS`) and the two dates.
// Choosing a preset fills the dates (`dayPeriod`, from today in the installation's time zone); touching a date makes it
// «Interval». The dates say they are invalid (`aria-invalid`, described by `describedBy`) when the range is not 1–366
// days (`dayRangeOk`, the server's rule); the page decides what to hide and says why. The caller sets the first range.
// A valid range is also said in words under the fields (DateRangeText): the browser draws the dates in its own format.
import { dayPeriod, type DayPreset } from '~/utils/periods'

const props = withDefaults(defineProps<{
  presets: readonly DayPreset[]
  /** Fields side by side (a page) instead of the preset above the dates (a menu). */
  inline?: boolean
  /** Id of the text that says why the range is invalid. */
  describedBy?: string
}>(), { inline: false, describedBy: undefined })
const preset = defineModel<DayPreset>('preset', { required: true })
const range = defineModel<{ from: string, to: string }>('range', { required: true })
const { t } = useI18n()
const tz = useTz()

watch(preset, (p) => { if (p !== 'custom') range.value = dayPeriod(p, todayInTz(tz.value)) })
const ok = computed(() => dayRangeOk(range.value.from, range.value.to))
const invalid = computed(() => (ok.value ? {} : { 'aria-invalid': 'true' as const, 'aria-describedby': props.describedBy }))
const dateClass = computed(() => (props.inline ? 'form-control flex-1 min-w-36 sm:flex-none sm:w-40' : 'form-control flex-1 min-w-0'))
const from = computed({ get: () => range.value.from, set: (v: string) => { range.value = { ...range.value, from: v } } })
const to = computed({ get: () => range.value.to, set: (v: string) => { range.value = { ...range.value, to: v } } })
</script>

<template>
  <div :class="inline ? 'flex flex-wrap gap-3' : 'flex flex-col gap-2'">
    <label class="form-control" :class="inline ? 'w-full sm:w-48' : 'w-full'"><span class="label">{{ t('accounting.dayRange.period') }}</span>
      <select v-model="preset" class="select select-sm w-full">
        <option v-for="p in presets" :key="p" :value="p">{{ t(`accounting.dayRange.presets.${p}`) }}</option>
      </select>
    </label>
    <div :class="inline ? 'contents' : 'flex items-end gap-2'">
      <label :class="dateClass"><span class="label">{{ t('accounting.dayRange.from') }}</span>
        <input v-model="from" type="date" class="input input-sm w-full" v-bind="invalid" @change="preset = 'custom'">
      </label>
      <label :class="dateClass"><span class="label">{{ t('accounting.dayRange.to') }}</span>
        <input v-model="to" type="date" class="input input-sm w-full" v-bind="invalid" @change="preset = 'custom'">
      </label>
    </div>
    <DateRangeText v-if="ok" :from="range.from" :to="range.to" class="w-full" />
  </div>
</template>

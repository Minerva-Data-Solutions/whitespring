<script setup lang="ts">
// Person picker (own data by default) + previous / this week / next. Shared by Planning and Time. On a phone the picker
// takes a row of its own: squeezed beside the week buttons it cut the name under its arrow (v0.36.2).
const week = defineModel<string>('week', { required: true })
const who = defineModel<string>('who', { required: true })
defineProps<{ users: { id: string, name: string }[] | null | undefined, personLabel: string }>()
const { t } = useI18n()
const me = useMe()
const tz = useTz()
// ← / → / w move between weeks while this toolbar is on screen (see KeyboardShortcuts).
const nav = useWeekNav()
const go = (delta: -1 | 0 | 1) => { week.value = delta ? addDays(week.value, delta * 7) : mondayOf(todayInTz(tz.value)) }
onMounted(() => { nav.value = go })
onBeforeUnmount(() => { if (nav.value === go) nav.value = null })
</script>

<template>
  <select v-if="(users?.length ?? 0) > 1" v-model="who" class="select select-sm w-auto max-sm:basis-full" :aria-label="personLabel">
    <option value="">{{ me?.name }}</option>
    <option v-for="u in users?.filter(x => x.id !== me?.id)" :key="u.id" :value="u.id">{{ u.name }}</option>
  </select>
  <div class="join">
    <button class="btn btn-sm btn-square join-item" :aria-label="t('common.previous')" aria-keyshortcuts="ArrowLeft" @click="go(-1)"><AppIcon name="left" :size="16" /></button>
    <button class="btn btn-sm join-item" :aria-label="t('common.thisWeek')" @click="go(0)"><span class="max-sm:hidden">{{ t('common.thisWeek') }}</span><span class="sm:hidden" aria-hidden="true">{{ t('common.thisWeekShort') }}</span></button>
    <button class="btn btn-sm btn-square join-item" :aria-label="t('common.next')" aria-keyshortcuts="ArrowRight" @click="go(1)"><AppIcon name="right" :size="16" /></button>
  </div>
</template>

<script setup lang="ts">
// Person picker (own data by default) + previous / this week / next. Shared by Planning and Time.
const week = defineModel<string>('week', { required: true })
const who = defineModel<string>('who', { required: true })
defineProps<{ users: { id: string, name: string }[] | null | undefined, personLabel: string }>()
const { t } = useI18n()
const me = useMe()
const tz = useTz()
</script>

<template>
  <select v-if="(users?.length ?? 0) > 1" v-model="who" class="select select-sm w-auto" :aria-label="personLabel">
    <option value="">{{ me?.name }}</option>
    <option v-for="u in users?.filter(x => x.id !== me?.id)" :key="u.id" :value="u.id">{{ u.name }}</option>
  </select>
  <div class="join">
    <button class="btn btn-sm join-item" :aria-label="t('common.previous')" @click="week = addDays(week, -7)">‹</button>
    <button class="btn btn-sm join-item" @click="week = mondayOf(todayInTz(tz))">{{ t('common.thisWeek') }}</button>
    <button class="btn btn-sm join-item" :aria-label="t('common.next')" @click="week = addDays(week, 7)">›</button>
  </div>
</template>

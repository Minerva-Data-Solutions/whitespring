<script setup lang="ts">
// One goal in a list or on Today (quick-list-goals 04–05): title, whose, period, progress and the one-tap action of its
// measure (+1 for a counter, «done» for done / not done). «To close» says so in words.
import type { Progress } from './GoalProgress.vue'
export interface GoalItem {
  id: string, scope: 'company' | 'personal', ownerName: string, title: string, period: 'week' | 'month', startsOn: string, endsOn: string,
  measure: 'counter' | 'items' | 'binary', progress: Progress | null, reached: boolean, state: 'upcoming' | 'open' | 'to_close' | 'closed',
  outcome: string | null, repeats: boolean, canManage: boolean, version: number, doneAt: string | null,
}
const props = defineProps<{ goal: GoalItem, compact?: boolean, row?: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const { t, locale } = useI18n()
const toasts = useToasts()
const busy = ref(false)
// A row on Today: the period short («30 nov.–6 des.» or «desembre»), the owner only for company goals.
const shortPeriod = computed(() => (props.goal.period === 'week'
  ? new Intl.DateTimeFormat(locale.value, { day: 'numeric', month: 'short', timeZone: 'UTC' }).formatRange(new Date(`${props.goal.startsOn}T00:00:00Z`), new Date(`${props.goal.endsOn}T00:00:00Z`))
  : new Intl.DateTimeFormat(locale.value, { month: 'long', timeZone: 'UTC' }).format(new Date(`${props.goal.startsOn}T00:00:00Z`))))
const periodLabel = computed(() => (props.goal.period === 'week' ? `${t('goals.week')} ${formatDayRange(props.goal.startsOn, props.goal.endsOn, locale.value)}` : new Intl.DateTimeFormat(locale.value, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${props.goal.startsOn}T00:00:00Z`))))
async function act(path: string, body?: object) {
  busy.value = true
  try {
    await $fetch(`/api/v1/goals/${props.goal.id}/${path}` as string, { method: 'POST', ...(path === 'count' ? { headers: { 'Idempotency-Key': newKey() } } : {}), body })
    emit('changed')
  }
  catch (e) { toasts.error(e) }
  finally { busy.value = false }
}
const open = computed(() => props.goal.state !== 'closed')
</script>

<template>
  <li v-if="row" class="flex flex-wrap items-center gap-x-4 gap-y-1">
    <div class="min-w-0 flex-1 basis-56">
      <NuxtLink :id="`goal-${goal.id}`" :to="`/goals/${goal.id}`" class="font-semibold link link-hover break-words">{{ goal.title }}</NuxtLink>
      <p class="text-meta muted">{{ goal.scope === 'company' ? t('goals.scopeCompany') : t('goals.personal') }} · {{ shortPeriod }}<template v-if="goal.repeats"> · ↻</template></p>
    </div>
    <span v-if="goal.state === 'to_close'" class="badge badge-sm badge-warning whitespace-nowrap">{{ t('goals.toClose') }}</span>
    <span v-else-if="goal.reached" class="badge badge-sm badge-success whitespace-nowrap">{{ t('goals.reached') }}</span>
    <div class="flex items-center gap-2 w-full sm:w-64">
      <GoalProgress class="flex-1" :measure="goal.measure" :progress="goal.progress" />
      <button v-if="open && goal.measure === 'counter'" type="button" class="btn btn-sm" :disabled="busy" :aria-label="t('goals.plusOne', { title: goal.title })" @click="act('count', { delta: 1 })">+1</button>
      <label v-else-if="open && goal.measure === 'binary'" class="btn btn-sm btn-ghost gap-2 cursor-pointer"><input type="checkbox" class="checkbox checkbox-sm" :checked="!!goal.doneAt" :disabled="busy" :aria-label="t('goals.markDone', { title: goal.title })" @change="act(goal.doneAt ? 'undo' : 'done')"> {{ t('goals.doneLabel') }}</label>
    </div>
  </li>
  <article v-else class="card bg-base-100 border border-base-300" :class="compact ? 'p-3 gap-1' : 'p-4 gap-2'" :aria-labelledby="`goal-${goal.id}`">
    <div class="flex flex-wrap items-start gap-x-2 gap-y-1">
      <NuxtLink :id="`goal-${goal.id}`" :to="`/goals/${goal.id}`" class="font-semibold link link-hover break-words mr-auto">{{ goal.title }}</NuxtLink>
      <span v-if="goal.state === 'to_close'" class="badge badge-sm badge-warning whitespace-nowrap">{{ t('goals.toClose') }}</span>
      <span v-else-if="goal.state === 'closed'" class="badge badge-sm whitespace-nowrap">{{ t(`goals.outcomes.${goal.outcome}`) }}</span>
      <span v-else-if="goal.reached" class="badge badge-sm badge-success whitespace-nowrap">{{ t('goals.reached') }}</span>
    </div>
    <p class="text-meta muted">{{ goal.scope === 'company' ? t('goals.companyOf', { name: goal.ownerName }) : t('goals.personal') }} · {{ periodLabel }}<template v-if="goal.repeats"> · ↻</template></p>
    <div class="flex items-center gap-2">
      <GoalProgress class="flex-1" :measure="goal.measure" :progress="goal.progress" :compact="compact" />
      <button v-if="open && goal.measure === 'counter'" type="button" class="btn btn-sm" :disabled="busy" :aria-label="t('goals.plusOne', { title: goal.title })" @click="act('count', { delta: 1 })">+1</button>
      <label v-else-if="open && goal.measure === 'binary'" class="flex items-center gap-1 text-meta"><input type="checkbox" class="checkbox checkbox-xs" :checked="!!goal.doneAt" :disabled="busy" :aria-label="t('goals.markDone', { title: goal.title })" @change="act(goal.doneAt ? 'undo' : 'done')"> {{ t('goals.doneLabel') }}</label>
    </div>
  </article>
</template>

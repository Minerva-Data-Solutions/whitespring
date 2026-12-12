<script setup lang="ts">
// Clients › Propers passos (visual-redesign OR-11): every open step of the team (or mine), grouped by the server into
// overdue · today · this week · next week · later (weeks Monday to Sunday), timed ones first within a day. Each row:
// when, what and for which client (and its stage), who, «Completa…» and «···» (edit, turn into a task, cancel).
import type { StepRef } from './StepDialog.vue'
interface Step extends StepRef { assigneeName: string, clientStage: string, state: string | null, group: 'overdue' | 'today' | 'this_week' | 'next_week' | 'later' | null, daysLate: number }
const props = defineProps<{ dialogs: { open: (m: 'complete' | 'edit' | 'convert', c: { id: string, name: string }, s: StepRef) => void, cancel: (c: { id: string, name: string }, s: StepRef) => void } }>()
const { t, locale } = useI18n()
const me = useMe()
const tz = useTz()
const mine = usePersistedRef('clients.stepsMine', false)
const route = useRoute()
useLinkFilters(() => { if (route.query.who === 'me') mine.value = true })
const { data: steps, refresh, error } = useFetch<Step[]>('/api/v1/next-steps', { query: computed(() => ({ assigneeId: mine.value ? me.value?.id : undefined })), default: () => [] })
defineExpose({ refresh })
const today = computed(() => todayInTz(tz.value))
const day = (d: string) => formatDay(d, locale.value, today.value)
const GROUPS = ['overdue', 'today', 'this_week', 'next_week', 'later'] as const
const groups = computed(() => GROUPS.map(g => ({ key: g, items: steps.value.filter(s => s.group === g) })).filter(g => g.items.length))
const monday = computed(() => mondayOf(today.value))
function heading(g: typeof GROUPS[number]) {
  if (g === 'overdue') return t('crm.group.overdue')
  if (g === 'today') return t('crm.group.today', { day: day(today.value) })
  if (g === 'this_week') return t('crm.group.thisWeek', { day: day(addDays(monday.value, 6)) })
  if (g === 'next_week') return t('crm.group.nextWeek', { range: formatLongDayRange(addDays(monday.value, 7), addDays(monday.value, 13), locale.value) })
  return t('crm.group.later')
}
const label = (s: Step) => `${s.title} · ${s.clientName}`
const client = (s: Step) => ({ id: s.clientId, name: s.clientName })
const actions = computed(() => [{ key: 'edit', label: t('crm.editEllipsis') }, { key: 'convert', label: t('nextStep.convert') }, { key: 'cancel', label: t('nextStep.cancel'), danger: true }])
function act(s: Step, key: string) {
  if (key === 'cancel') props.dialogs.cancel(client(s), s)
  else props.dialogs.open(key as 'edit' | 'convert', client(s), s)
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center gap-3">
      <div class="join" role="group" :aria-label="t('crm.whose')">
        <button type="button" class="join-item btn btn-sm" :class="!mine ? 'pick-on' : ''" :aria-pressed="!mine" @click="mine = false">{{ t('crm.all') }}</button>
        <button type="button" class="join-item btn btn-sm" :class="mine ? 'pick-on' : ''" :aria-pressed="mine" @click="mine = true">{{ t('crm.mine') }}</button>
      </div>
      <p class="text-sm muted" role="status">{{ t('crm.openSteps', { n: steps.length }, steps.length) }}</p>
    </div>
    <LoadError v-if="error" @retry="refresh()" />
    <div v-else-if="!steps.length" class="card bg-base-100 border border-(--edge) p-6 text-sm muted">{{ t('nextStep.noneOpen') }}</div>
    <div v-else class="card bg-base-100 border border-(--edge) overflow-hidden">
      <section v-for="g in groups" :key="g.key" :aria-labelledby="`steps-${g.key}`" class="border-b border-(--edge) last:border-b-0">
        <h2 :id="`steps-${g.key}`" tabindex="-1" class="px-4 pt-3 pb-1 text-sm font-semibold flex items-center gap-1.5 outline-none" :class="{ 'text-[var(--late)]': g.key === 'overdue' }">
          <AppIcon v-if="g.key === 'overdue'" name="warn" :size="14" />{{ heading(g.key) }} <span class="num muted font-normal">{{ g.items.length }}</span>
        </h2>
        <ul>
          <li v-for="s in g.items" :key="`${s.id}-${s.version}`" class="grid grid-cols-[6.5rem_1fr] md:grid-cols-[8rem_1fr_11rem_auto] gap-x-3 gap-y-1 items-center px-4 py-2.5 border-t border-(--line) first:border-t-0">
            <div class="text-sm">
              <template v-if="s.group === 'overdue'">
                <p class="font-semibold text-[var(--late)] inline-flex items-center gap-1"><AppIcon name="warn" :size="13" />{{ t('crm.daysAgo', { n: s.daysLate }, s.daysLate) }}</p>
                <p class="text-meta">{{ day(s.dueDate) }}</p>
              </template>
              <p v-else-if="s.group === 'today'" class="num font-semibold">{{ s.dueTime ?? t('crm.noTime') }}</p>
              <p v-else class="font-semibold">{{ day(s.dueDate) }}<span v-if="s.dueTime" class="num font-normal"> · {{ s.dueTime }}</span></p>
            </div>
            <div class="min-w-0">
              <p class="font-semibold break-words">{{ s.title }}</p>
              <p class="text-meta muted"><NuxtLink :id="`step-client-${s.id}`" :to="`/clients/${s.clientId}`" class="link link-hover">{{ s.clientName }}</NuxtLink> · {{ t(`pipeline.stage.${s.clientStage}`) }}</p>
            </div>
            <p class="text-sm inline-flex items-center gap-2 max-md:col-start-2"><AvatarDot :name="s.assigneeName" />{{ s.assigneeName }}</p>
            <div class="flex items-center gap-1 max-md:col-start-2">
              <button :id="`complete-${s.id}`" type="button" class="btn btn-sm gap-1.5" :aria-label="`${t('nextStep.complete')}: ${label(s)}`" @click="dialogs.open('complete', client(s), s)"><AppIcon name="check" :size="14" />{{ t('nextStep.complete') }}</button>
              <MenuButton :id="`step-menu-${s.id}`" icon="dots" :label="t('common.actionsFor', { name: label(s) })" :items="actions" @pick="k => act(s, k)" />
            </div>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>

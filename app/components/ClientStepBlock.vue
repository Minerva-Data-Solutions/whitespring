<script setup lang="ts">
// The «proper pas» block of a client card or list row (visual-redesign OR-11): an overdue or today's step is a button
// that opens «Completa» (overdue = edge, icon and the word, never only colour); a later one is plain text; on hold says
// when to resume; without a step where one is expected, «Planifica'n un»; a lost client, its reason.
export interface CardStep { id: string, title: string, dueDate: string, dueTime: string | null, state: 'overdue' | 'today' | 'upcoming' }
const props = defineProps<{ id: string, name: string, stage: string, step: CardStep | null, lostReason?: string | null, compact?: boolean }>()
const emit = defineEmits<{ complete: [], plan: [] }>()
const { t, locale } = useI18n()
const tz = useTz()
const today = computed(() => todayInTz(tz.value))
const NEEDS_STEP = ['prospect', 'talking', 'proposal_sent', 'active']
const day = (d: string) => formatDay(d, locale.value, today.value)
</script>

<template>
  <button
    v-if="step && step.state !== 'upcoming' && stage !== 'on_hold'" :id="`step-${id}`" type="button" data-complete
    class="w-full text-left rounded-field border p-2 flex flex-col gap-0.5 text-sm transition-shadow hover:shadow-sm focus-visible:outline-2"
    :class="step.state === 'overdue' ? 'border-[var(--late)] border-l-4 bg-[color-mix(in_oklab,var(--late)_10%,var(--color-base-100))]' : 'border-(--edge) bg-base-100'"
    @click="emit('complete')"
  >
    <span v-if="step.state === 'overdue'" class="font-bold text-[var(--late)] inline-flex items-center gap-1 text-meta"><AppIcon name="warn" :size="13" />{{ t('nextStep.state.overdue') }} · {{ day(step.dueDate) }}</span>
    <span v-else class="inline-flex items-center gap-1.5 text-meta font-semibold"><span class="badge badge-sm border-(--edge) bg-[var(--tone-sky)]">{{ t('due.today') }}</span><span v-if="step.dueTime" class="num">{{ step.dueTime }}</span></span>
    <span class="break-words">{{ step.title }}<span class="sr-only"> · {{ name }}</span></span>
    <span v-if="!compact" class="self-end inline-flex items-center gap-1 text-meta font-semibold underline underline-offset-2"><AppIcon name="check" :size="13" />{{ t('crm.complete') }}</span>
    <span v-else class="sr-only">{{ t('crm.complete') }}</span>
  </button>
  <div v-else-if="step" class="rounded-field p-2 bg-base-200/70 text-sm flex flex-col gap-0.5" :class="{ 'bg-transparent p-0': compact }">
    <span class="text-meta muted inline-flex items-center gap-1"><AppIcon v-if="stage === 'on_hold'" name="pause" :size="12" />{{ day(step.dueDate) }}<template v-if="step.dueTime"> · <span class="num">{{ step.dueTime }}</span></template></span>
    <span class="break-words">{{ step.title }}</span>
  </div>
  <p v-else-if="stage === 'lost' && lostReason" class="text-meta muted">{{ t('crm.reason', { reason: t(`pipeline.reason.${lostReason}`) }) }}</p>
  <div v-else-if="NEEDS_STEP.includes(stage)" class="rounded-field border border-dashed border-(--edge) p-2 text-sm flex flex-col gap-0.5" :class="{ 'flex-row flex-wrap items-center gap-x-2 border-none p-0': compact }">
    <span class="font-semibold">{{ t('nextStep.state.none') }}</span>
    <button :id="`plan-${id}`" type="button" class="link inline-flex items-center gap-1 self-start font-semibold min-h-6" @click="emit('plan')"><AppIcon name="plus" :size="13" />{{ t('crm.planOne') }}<span class="sr-only"> · {{ name }}</span></button>
  </div>
</template>

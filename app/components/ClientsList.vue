<script setup lang="ts">
// Clients › Llista (visual-redesign OR-11): one row per client in stage order — the stage is the same «Mou a» menu as the
// Kanban, then the next step (completed or planned right there), who carries the client, its open offers (the value
// only with the finance permission) and the days in the stage. On a phone every row is one column.
import type { BoardStage, ClientCard } from './ClientsKanban.vue'
const props = defineProps<{ stages: BoardStage[], finance: boolean }>()
const emit = defineEmits<{ move: [c: ClientCard, stage: string], complete: [c: ClientCard], plan: [c: ClientCard] }>()
const { t } = useI18n()
const { money } = useFormat()
const STAGES = ['prospect', 'talking', 'proposal_sent', 'active', 'on_hold', 'lost'] as const
const SWATCH: Record<string, string> = { prospect: 'bg-[var(--tone-sky)]', talking: 'bg-[var(--tone-lilac)]', proposal_sent: 'bg-[var(--tone-sand)]', active: 'bg-[var(--tone-sage)]', on_hold: 'bg-base-100', lost: 'bg-base-100 border-dashed' }
const rows = computed(() => props.stages.flatMap(s => s.clients))
const stageItems = (c: ClientCard) => STAGES.map(s => ({ key: s, label: s === 'lost' ? t('crm.lostEllipsis') : t(`pipeline.stage.${s}`), checked: s === c.stage, separated: s === 'lost' }))
const days = (n: number) => (n === 0 ? t('due.today') : t('crm.days', { n }, n))
const value = (c: ClientCard) => (c.plannedValue?.totals.length ? c.plannedValue.totals.map(x => money(x.amount, x.currency)).join(' · ') : t('crm.noAmount'))
</script>

<template>
  <div class="card bg-base-100 border border-(--edge)">
    <EmptyState v-if="!rows.length" icon="clients" :title="t('clients.emptyTitle')" :text="t('clients.emptyText')" />
    <table v-else class="table max-md:block">
      <thead class="max-md:hidden">
        <tr><th>{{ t('crm.client') }}</th><th>{{ t('pipeline.stageLabel') }}</th><th>{{ t('crm.nextStep') }}</th><th>{{ t('nextStep.who') }}</th><th>{{ t('crm.openOffers') }}</th><th class="text-right">{{ t('pipeline.inStage') }}</th></tr>
      </thead>
      <tbody class="max-md:block">
        <tr v-for="c in rows" :id="`row-${c.id}`" :key="c.id" class="max-md:flex max-md:flex-col max-md:gap-1.5 max-md:py-3 max-md:border-b max-md:border-(--line)">
          <td class="md:min-w-44 max-md:p-0 max-md:px-4"><NuxtLink :id="`name-${c.id}`" :to="`/clients/${c.id}`" class="link link-hover font-semibold">{{ c.name }}</NuxtLink></td>
          <td class="max-md:p-0 max-md:px-4 max-md:flex max-md:items-center max-md:gap-2">
            <MenuButton
              :id="`move-${c.id}`" radio :label="t('crm.stageOf', { stage: t(`pipeline.stage.${c.stage}`), name: c.name })" :items="stageItems(c)" button-class="btn btn-sm gap-1.5 font-semibold whitespace-nowrap"
              @pick="s => emit('move', c, s)"
            >
              <span class="size-3 rounded-[3px] border border-(--edge)" :class="SWATCH[c.stage]" aria-hidden="true" />{{ t(`pipeline.stage.${c.stage}`) }}<AppIcon name="right" :size="12" class="rotate-90" />
            </MenuButton>
            <span class="md:hidden text-meta muted">· {{ days(c.daysInStage) }}</span>
          </td>
          <td class="md:min-w-56 max-md:p-0 max-md:px-4"><ClientStepBlock :id="`l-${c.id}`" :name="c.name" :stage="c.stage" :step="c.nextStep" :lost-reason="c.lostReason" compact @complete="emit('complete', c)" @plan="emit('plan', c)" /></td>
          <td class="max-md:p-0 max-md:px-4"><span class="inline-flex items-center gap-2" :class="{ muted: !c.salesOwnerName }"><AvatarDot :name="c.salesOwnerName" />{{ c.salesOwnerName ?? t('pipeline.noOwner') }}</span></td>
          <td class="max-md:p-0 max-md:px-4">
            <template v-if="c.openPlanned">
              <p v-if="finance" class="font-bold num">{{ value(c) }}</p>
              <p class="text-meta muted">{{ t('crm.offers', { n: c.openPlanned }, c.openPlanned) }}<template v-if="finance && c.plannedValue?.withoutAmount && c.plannedValue.totals.length"> · {{ t('planned.withoutAmount', { n: c.plannedValue.withoutAmount }, c.plannedValue.withoutAmount) }}</template></p>
            </template>
            <NuxtLink v-for="p in c.toPrepare" :key="p.projectId" :to="`/projects/${p.projectId}/prepare`" class="mt-1 rounded-field border border-(--edge) bg-[var(--tone-sage)] px-2 py-1 text-meta font-semibold inline-flex items-center gap-1.5" :aria-label="t('crm.toPrepareOf', { name: p.offerName })">
              <AppIcon name="check" :size="13" />{{ t('crm.toPrepare') }}
            </NuxtLink>
          </td>
          <td class="text-right num whitespace-nowrap max-md:hidden">{{ days(c.daysInStage) }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

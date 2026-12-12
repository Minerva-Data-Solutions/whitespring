<script setup lang="ts">
// Clients › Kanban (visual-redesign OR-11, mockup clients/claude-final.html): six stages; each card in three blocks —
// name (the link to the record) with «Mou a», the next step (completed or planned right there) and a foot with the owner,
// the days in the stage, the open offers and «Projecte per preparar». The column value (open offers summed by the
// server) only with the finance permission. «Perdut» is folded into a narrow rail on a wide screen (it still takes
// cards); a phone shows one stage at a time with a pager. Moving: drag with a mouse, or «Mou a» (keyboard and touch).
import type { CardStep } from './ClientStepBlock.vue'
import type { MovableClient } from './ClientMover.vue'
export interface Value { totals: { currency: string, amount: string }[], withoutAmount: number }
export interface ClientCard extends MovableClient { status: string, daysInStage: number, lostReason: string | null, salesOwnerId: string | null, salesOwnerName: string | null, openProjects: number, nextStep: CardStep | null, openPlanned: number, plannedValue?: Value, toPrepare: { projectId: string, offerName: string }[] }
export interface BoardStage { stage: string, count: number, openOffers: number, clients: ClientCard[], value?: Value }
const props = defineProps<{ stages: BoardStage[], finance: boolean }>()
const emit = defineEmits<{ move: [c: ClientCard, stage: string], complete: [c: ClientCard], plan: [c: ClientCard] }>()
const { t } = useI18n()
const STAGES = ['prospect', 'talking', 'proposal_sent', 'active', 'on_hold', 'lost'] as const
const SWATCH: Record<string, string> = { prospect: 'bg-[var(--tone-sky)]', talking: 'bg-[var(--tone-lilac)]', proposal_sent: 'bg-[var(--tone-sand)]', active: 'bg-[var(--tone-sage)]', on_hold: 'bg-base-100', lost: 'bg-base-100 border-dashed' }

const narrow = ref(false)
let media: MediaQueryList | null = null
const onMedia = () => { narrow.value = !!media?.matches }
onMounted(() => { media = window.matchMedia('(max-width: 767px)'); onMedia(); media.addEventListener('change', onMedia) })
onBeforeUnmount(() => media?.removeEventListener('change', onMedia))
const lostOpen = usePersistedRef('clients.lostOpen', false)
const current = usePersistedRef<string>('clients.stage', 'prospect')
const folded = (s: string) => s === 'lost' && !narrow.value && !lostOpen.value
const shown = computed(() => props.stages.filter(s => !narrow.value || s.stage === current.value))
const index = computed(() => Math.max(0, STAGES.indexOf(current.value as typeof STAGES[number])))
function step(by: number) {
  const i = index.value + by
  if (i < 0 || i >= STAGES.length) return
  current.value = STAGES[i]!
}
const stageItems = (c: ClientCard) => STAGES.map(s => ({ key: s, label: s === 'lost' ? t('crm.lostEllipsis') : t(`pipeline.stage.${s}`), checked: s === c.stage, separated: s === 'lost' }))
const { money } = useFormat()
const totals = (v: Value) => v.totals.map(x => money(x.amount, x.currency)).join(' · ')
const anyValue = computed(() => props.finance && props.stages.some(s => s.openOffers > 0))
const days = (n: number) => (n === 0 ? t('crm.inStageToday') : t('pipeline.days', { n }, n))

// Mouse drag between columns (the «Mou a» menu is the keyboard and touch path).
const fine = ref(false)
onMounted(() => { fine.value = window.matchMedia('(pointer: fine)').matches })
const dragging = ref<ClientCard | null>(null)
const over = ref<string | null>(null)
function drop(stage: string) {
  const c = dragging.value
  dragging.value = null
  over.value = null
  if (c && c.stage !== stage) emit('move', c, stage)
}
/** A card moved on a phone: the pager follows it, so it can be found again. */
function follow(stage: string) { if (narrow.value) current.value = stage }
defineExpose({ follow })
</script>

<template>
  <div class="flex flex-col gap-3">
    <!-- Phone: one stage at a time; the pager says where we are and how many there are. -->
    <div v-if="narrow" class="flex items-center gap-2">
      <button type="button" class="btn btn-sm btn-square" :disabled="index === 0" :aria-label="t('crm.prevStage')" @click="step(-1)"><AppIcon name="left" :size="16" /></button>
      <label class="flex-1 min-w-0 relative">
        <span class="sr-only">{{ t('crm.stageShown') }}</span>
        <select v-model="current" class="select select-sm w-full font-semibold" aria-controls="clients-board">
          <option v-for="(s, i) in stages" :key="s.stage" :value="s.stage">{{ t(`pipeline.stage.${s.stage}`) }} {{ s.count }} · {{ t('crm.pageOf', { i: i + 1, n: stages.length }) }}</option>
        </select>
      </label>
      <button type="button" class="btn btn-sm btn-square" :disabled="index === STAGES.length - 1" :aria-label="t('crm.nextStage')" @click="step(1)"><AppIcon name="right" :size="16" /></button>
    </div>

    <div id="clients-board" class="flex gap-3 items-start" :class="narrow ? 'flex-col' : 'overflow-x-auto pb-2'" role="region" :aria-label="t('pipeline.board')">
      <section
        v-for="col in shown" :key="col.stage" :aria-labelledby="`col-${col.stage}`" :data-column="col.stage"
        class="rounded-box bg-base-200/70 flex flex-col gap-2" :class="[folded(col.stage) ? 'flex-none w-12 p-1.5' : narrow ? 'w-full p-2.5' : 'flex-1 min-w-[12.5rem] p-2.5', { 'outline-2 outline-dashed outline-[var(--focus)]': over === col.stage }]"
        @dragover.prevent="dragging && (over = col.stage)" @dragleave="over === col.stage && (over = null)" @drop.prevent="drop(col.stage)"
      >
        <button
          v-if="folded(col.stage)" :id="`col-${col.stage}`" type="button" class="btn btn-ghost btn-sm h-auto min-h-28 py-3 px-1 flex-col gap-2"
          :aria-expanded="false" :aria-label="t('crm.openLost', { n: col.count })" @click="lostOpen = true"
        >
          <AppIcon name="right" :size="14" /><span class="[writing-mode:vertical-rl] text-sm font-semibold">{{ t('pipeline.stage.lost') }} <span class="num">{{ col.count }}</span></span>
        </button>
        <template v-else>
          <div class="flex items-center gap-2 px-1">
            <h2 :id="`col-${col.stage}`" tabindex="-1" class="flex items-center gap-2 text-sm font-semibold outline-none focus-visible:outline-2">
              <span class="size-3 rounded-[3px] border border-(--edge)" :class="SWATCH[col.stage]" aria-hidden="true" />{{ t(`pipeline.stage.${col.stage}`) }} <span class="num muted font-normal">{{ col.count }}</span>
            </h2>
            <button v-if="col.stage === 'lost' && !narrow" type="button" class="btn btn-ghost btn-xs btn-square ml-auto" :aria-label="t('crm.foldLost')" :aria-expanded="true" @click="lostOpen = false"><AppIcon name="left" :size="14" /></button>
          </div>
          <div v-if="anyValue" class="px-1 min-h-10 text-sm">
            <template v-if="col.openOffers && col.value">
              <p class="font-bold num">{{ col.value.totals.length ? totals(col.value) : t('crm.noAmount') }}</p>
              <p class="text-meta muted">{{ t('crm.inOffers', { n: col.openOffers }, col.openOffers) }}<template v-if="col.value.withoutAmount && col.value.totals.length"> · {{ t('planned.withoutAmount', { n: col.value.withoutAmount }, col.value.withoutAmount) }}</template></p>
            </template>
          </div>
          <p v-if="over === col.stage" class="text-meta font-semibold px-1">{{ t('crm.dropHere') }}</p>
          <p v-if="!col.clients.length" class="text-meta muted px-1">{{ t('pipeline.emptyColumn') }}</p>
          <ul class="flex flex-col gap-2">
            <li v-for="c in col.clients" :key="c.id">
              <article
                :id="`card-${c.id}`" class="card bg-base-100 border border-(--edge) p-2.5 gap-2 text-sm" :aria-labelledby="`name-${c.id}`"
                :draggable="fine" @dragstart="dragging = c" @dragend="dragging = null; over = null"
              >
                <div class="flex items-start gap-1">
                  <NuxtLink :id="`name-${c.id}`" :to="`/clients/${c.id}`" class="font-semibold text-[0.95rem] leading-snug link link-hover break-words flex-1 min-w-0 pt-1">{{ c.name }}</NuxtLink>
                  <MenuButton :id="`move-${c.id}`" icon="swap" radio :label="t('pipeline.moveTo', { name: c.name })" :items="stageItems(c)" @pick="s => emit('move', c, s)" />
                </div>
                <ClientStepBlock :id="c.id" :name="c.name" :stage="c.stage" :step="c.nextStep" :lost-reason="c.lostReason" @complete="emit('complete', c)" @plan="emit('plan', c)" />
                <NuxtLink v-for="p in c.toPrepare" :key="p.projectId" :to="`/projects/${p.projectId}/prepare`" class="rounded-field border border-(--edge) bg-[var(--tone-sage)] px-2 py-1 text-meta font-semibold inline-flex items-center gap-1.5 self-start" :aria-label="t('crm.toPrepareOf', { name: p.offerName })">
                  <AppIcon name="check" :size="13" />{{ t('crm.toPrepare') }}
                </NuxtLink>
                <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-meta muted">
                  <AvatarDot :name="c.salesOwnerName" /><span class="sr-only">{{ c.salesOwnerName ?? t('pipeline.noOwner') }} · </span>
                  <span>{{ days(c.daysInStage) }}</span>
                  <span v-if="c.openPlanned" class="ml-auto badge badge-sm border-(--edge) font-semibold text-base-content">{{ t('crm.offers', { n: c.openPlanned }, c.openPlanned) }}</span>
                  <span v-if="c.status === 'inactive'" class="badge badge-sm badge-ghost">{{ t('clients.inactive') }}</span>
                </div>
              </article>
            </li>
          </ul>
        </template>
      </section>
    </div>
  </div>
</template>

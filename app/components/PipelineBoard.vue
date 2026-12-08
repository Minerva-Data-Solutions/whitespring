<script setup lang="ts">
// The client board (clients-pipeline 02): six stages, cards by client. Moving works four equivalent ways — drag (mouse),
// the «Mou…» menu on each card (keyboard), the stage field in the list view and the client record — and every move is
// announced in a live region with focus back on the card. Lost always asks for a reason first.
export interface Card { id: string, name: string, status: string, stage: string, daysInStage: number, lostReason: string | null, salesOwnerId: string | null, salesOwnerName: string | null, openProjects: number, version: number, nextStep: { id: string, title: string, dueDate: string, dueTime: string | null, state: 'overdue' | 'today' | 'upcoming' } | null, openPlanned: number, plannedValue?: Value }
interface Value { totals: { currency: string, amount: string }[], withoutAmount: number }
interface Board { stages: { stage: string, count: number, clients: Card[], value?: Value }[] }

const props = defineProps<{ board: Board, view: 'board' | 'list', q: string, reload: () => Promise<unknown> }>()
const { t } = useI18n()
const toasts = useToasts()
const STAGES = ['prospect', 'talking', 'proposal_sent', 'active', 'on_hold', 'lost'] as const
const REASONS = ['price', 'timing', 'competitor', 'no_response', 'other'] as const
const match = (c: Card) => !props.q || c.name.toLowerCase().includes(props.q.toLowerCase())
const columns = computed(() => props.board.stages.map(s => ({ ...s, clients: s.clients.filter(match) })))
const all = computed(() => columns.value.flatMap(s => s.clients))

const announce = ref('')
const openMenu = ref<string | null>(null)
const lost = reactive({ card: null as Card | null, reason: '' as string, note: '' })
const lostDialog = ref<HTMLDialogElement>()

async function move(card: Card, stage: string, reason?: { lostReason: string, lostNote: string }) {
  if (stage === card.stage) return
  if (stage === 'lost' && !reason) { askLost(card); return }
  try {
    await $fetch(`/api/v1/clients/${card.id}/stage` as string, { method: 'POST', body: { stage, version: card.version, ...(reason ? { lostReason: reason.lostReason, lostNote: reason.lostNote || null } : {}) } })
    announce.value = t('pipeline.moved', { name: card.name, from: t(`pipeline.stage.${card.stage}`), to: t(`pipeline.stage.${stage}`) })
    // Focus goes back to the card once it is drawn in its new column.
    await props.reload()
    await nextTick()
    document.getElementById(`card-${card.id}`)?.focus()
  }
  catch (e) { toasts.error(e) }
}
function askLost(card: Card) {
  Object.assign(lost, { card, reason: '', note: '' })
  void nextTick(() => lostDialog.value?.showModal())
}
async function confirmLost() {
  const card = lost.card!
  lostDialog.value?.close()
  await move(card, 'lost', { lostReason: lost.reason, lostNote: lost.note })
}
function pick(card: Card, stage: string) {
  openMenu.value = null
  void move(card, stage)
}
function menuKey(e: KeyboardEvent, card: Card) {
  if (e.key === 'Escape') { openMenu.value = null; document.getElementById(`move-${card.id}`)?.focus() }
}

// Mouse drag between columns (the menu is the keyboard and touch path).
const dragging = ref<Card | null>(null)
const over = ref<string | null>(null)
function drop(stage: string) {
  const c = dragging.value
  dragging.value = null
  over.value = null
  if (c) void move(c, stage)
}
const fmtDays = (n: number) => t('pipeline.days', { n }, n)
// «No next step» only where a next step is expected (04): not on hold (it shows the date to resume), not lost.
const NEEDS_STEP = ['prospect', 'talking', 'proposal_sent', 'active']
</script>

<template>
  <div>
    <p class="sr-only" role="status" aria-live="polite">{{ announce }}</p>

    <div v-if="view === 'board'" class="overflow-x-auto pb-2" :aria-label="t('pipeline.board')" role="region" tabindex="0">
      <div class="grid grid-flow-col auto-cols-[minmax(15rem,1fr)] gap-3 min-w-max lg:min-w-0">
        <section
          v-for="col in columns" :key="col.stage" :aria-labelledby="`col-${col.stage}`"
          class="flex flex-col gap-2 rounded-box p-2 bg-base-200/60" :class="{ 'outline outline-2 outline-dashed outline-[var(--focus)]': over === col.stage }"
          @dragover.prevent="over = col.stage" @dragleave="over === col.stage && (over = null)" @drop.prevent="drop(col.stage)"
        >
          <h2 :id="`col-${col.stage}`" class="flex items-center gap-2 text-sm font-semibold px-1">
            {{ t(`pipeline.stage.${col.stage}`) }} <span class="badge badge-sm num">{{ col.clients.length }}</span>
          </h2>
          <PipelineValue v-if="col.value && (col.value.totals.length || col.value.withoutAmount)" :value="col.value" class="px-1" />
          <p v-if="!col.clients.length" class="text-meta muted px-1">{{ t('pipeline.emptyColumn') }}</p>
          <ul class="flex flex-col gap-2">
            <li v-for="c in col.clients" :key="c.id" class="relative">
              <article
                :id="`card-${c.id}`" tabindex="-1" draggable="true" class="card bg-base-100 border border-(--edge) p-3 gap-1 text-sm"
                :aria-labelledby="`name-${c.id}`" @dragstart="dragging = c" @dragend="dragging = null; over = null"
              >
                <NuxtLink :id="`name-${c.id}`" :to="`/clients/${c.id}`" class="font-semibold link link-hover break-words">{{ c.name }}</NuxtLink>
                <p class="text-meta muted">{{ c.salesOwnerName ?? t('pipeline.noOwner') }} · {{ fmtDays(c.daysInStage) }}</p>
                <p v-if="c.nextStep" class="text-meta flex flex-wrap items-center gap-1"><span class="break-words">{{ c.nextStep.title }}</span> · <DueDate :date="c.nextStep.dueDate" /> <NextStepBadge :state="c.nextStep.state" /></p>
                <p v-else-if="NEEDS_STEP.includes(c.stage)" class="text-meta"><NextStepBadge state="none" /></p>
                <p v-if="c.openPlanned" class="text-meta">{{ t('planned.openCount', { n: c.openPlanned }, c.openPlanned) }}<template v-if="c.plannedValue?.totals.length">: <PipelineValue :value="c.plannedValue" inline /></template></p>
                <p v-if="c.openProjects" class="text-meta">{{ t('pipeline.openProjects', { n: c.openProjects }, c.openProjects) }}</p>
                <p v-if="c.stage === 'lost' && c.lostReason" class="text-meta">{{ t(`pipeline.reason.${c.lostReason}`) }}</p>
                <p v-if="c.status === 'inactive'" class="text-meta muted">{{ t('clients.inactive') }}</p>
                <div class="flex justify-end">
                  <button
                    :id="`move-${c.id}`" type="button" class="btn btn-ghost btn-xs" aria-haspopup="true" :aria-expanded="openMenu === c.id"
                    :aria-controls="`menu-${c.id}`" :aria-label="`${t('pipeline.move')} ${c.name}`" @click="openMenu = openMenu === c.id ? null : c.id"
                  >{{ t('pipeline.move') }}</button>
                </div>
                <ul v-if="openMenu === c.id" :id="`menu-${c.id}`" class="menu menu-sm bg-base-100 border border-(--edge) rounded-box shadow" :aria-label="t('pipeline.moveTo', { name: c.name })" @keydown="menuKey($event, c)">
                  <li v-for="s in STAGES.filter(x => x !== c.stage)" :key="s"><button type="button" @click="pick(c, s)">{{ t(`pipeline.stage.${s}`) }}</button></li>
                </ul>
              </article>
            </li>
          </ul>
        </section>
      </div>
    </div>

    <div v-else class="card bg-base-100 overflow-x-auto">
      <EmptyState v-if="!all.length" icon="clients" :title="t('clients.emptyTitle')" :text="t('clients.emptyText')" />
      <table v-else class="table">
        <thead><tr><th>{{ t('common.name') }}</th><th>{{ t('pipeline.stageLabel') }}</th><th>{{ t('pipeline.owner') }}</th><th>{{ t('pipeline.inStage') }}</th><th>{{ t('pipeline.projects') }}</th></tr></thead>
        <tbody>
          <tr v-for="c in all" :id="`card-${c.id}`" :key="c.id" tabindex="-1">
            <td class="min-w-48"><NuxtLink :to="`/clients/${c.id}`" class="link link-hover font-semibold">{{ c.name }}</NuxtLink></td>
            <td>
              <select :value="c.stage" class="select select-sm" :aria-label="t('pipeline.stageOf', { name: c.name })" @change="move(c, ($event.target as HTMLSelectElement).value); ($event.target as HTMLSelectElement).value = c.stage">
                <option v-for="s in STAGES" :key="s" :value="s">{{ t(`pipeline.stage.${s}`) }}</option>
              </select>
            </td>
            <td>{{ c.salesOwnerName ?? '—' }}</td>
            <td class="num">{{ fmtDays(c.daysInStage) }}</td>
            <td class="num">{{ c.openProjects }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <dialog ref="lostDialog" class="modal" aria-labelledby="lost-title" @close="lost.card = null">
      <form v-if="lost.card" class="modal-box max-w-md flex flex-col gap-4" @submit.prevent="confirmLost">
        <h2 id="lost-title">{{ t('pipeline.lostTitle', { name: lost.card.name }) }}</h2>
        <fieldset class="flex flex-col gap-1">
          <legend class="label">{{ t('pipeline.lostReason') }}</legend>
          <label v-for="r in REASONS" :key="r" class="flex items-center gap-2 text-sm"><input v-model="lost.reason" type="radio" name="lost-reason" :value="r" class="radio radio-sm" required> {{ t(`pipeline.reason.${r}`) }}</label>
        </fieldset>
        <label class="form-control">
          <span class="label">{{ t('pipeline.lostNote') }}</span>
          <textarea v-model="lost.note" rows="2" maxlength="2000" class="textarea textarea-sm w-full" />
        </label>
        <div class="modal-action mt-1">
          <button type="button" class="btn btn-sm" @click="lostDialog?.close()">{{ t('common.cancel') }}</button>
          <button class="btn btn-sm btn-primary">{{ t('pipeline.markLost') }}</button>
        </div>
      </form>
      <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
    </dialog>
  </div>
</template>

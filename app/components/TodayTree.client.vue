<script setup lang="ts">
// L'arbre de la feina in «Ara» (work-tree, v0.42.0): my registered hours at the company as a tree in ten levels, with
// one fresh leaf per 15 minutes of today. The server says the totals (`day.tree`); while my timer runs on work that
// counts, the minutes since the server's answer are added here, so the tree grows as I work. Loaded apart
// (`LazyTodayTree`), client only; drawn only when something changes (a drag, a new minute, a level), never in a loop.
// v0.43.0: the card shows only the tree. A tap on it, or «Detall», opens its numbers and my hours of today; on a strip
// that hangs from it (v0.49.0), the card it holds.
import type { TodayDay } from '~/utils/today'
import { MAX_HANGS } from '~/utils/work-tree/hangs'
import { cardKeepsake, newestFirst, noteKeepsake, type DailyKeepsake, type Keepsake, type WellDoneCard } from '~/utils/well-done'
import { TREE_LEVEL_HOURS, treeLevel, type WorkTree } from '#shared/utils/work-tree'

const props = defineProps<{ tree: WorkTree, /** The card of the day; of a private note, only which one. */ daily?: DailyKeepsake | null, nowMs: number, serverNow: string, hours: TodayDay['hours'], registered: number }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const stripsOf = useStripLabels()
const wholeHours = (m: number) => new Intl.NumberFormat('ca').format(Math.floor(m / 60))
const mins = (m: number) => shortDuration(Math.max(0, Math.round(m)))

// Live minutes: what the server counted, plus the whole minutes my running timer has added since.
const since = computed(() => (props.tree.growingNow ? Math.max(0, Math.floor((props.nowMs - Date.parse(props.serverNow)) / 60_000)) : 0))
const total = computed(() => props.tree.totalMinutes + since.value)
const today = computed(() => props.tree.todayMinutes + since.value)
const lv = computed(() => treeLevel(total.value))
const name = (level: number) => t(`today.tree.levels.${level}`)
const toNext = computed(() => {
  const next = lv.value.nextLevelMinutes
  if (next == null) return null
  const left = next - total.value
  return { left: left >= 600 ? t('today.tree.hours', { h: wholeHours(left + 59) }) : mins(left), name: name(lv.value.level + 1), pct: ((total.value - lv.value.levelFromMinutes) / (next - lv.value.levelFromMinutes)) * 100 }
})
const label = computed(() => t('today.tree.alt', { level: lv.value.level, name: name(lv.value.level), total: wholeHours(total.value), today: mins(today.value) }))
const ladder = TREE_LEVEL_HOURS.map((h, i) => ({ level: i + 1, from: new Intl.NumberFormat('ca').format(h) }))

// A new level while I watch: said once, politely.
const levelUp = ref('')
watch(() => lv.value.level, (now, before) => {
  if (now <= before) return
  levelUp.value = t('today.tree.levelUp', { name: name(now) })
  setTimeout(() => { levelUp.value = '' }, 3000)
})

// The detail: a dialog in the middle on a wide screen, a sheet from below on a phone. Focus goes back where it was.
const dialog = ref<HTMLDialogElement>()
const opener = ref<HTMLElement | null>(null)
function openDetail() {
  opener.value = document.activeElement as HTMLElement | null
  dialog.value?.showModal()
}
function closed() { opener.value?.focus?.() }

// ── What hangs from it (well-done, v0.49.0) ── the card of the day first, then the newest ones I have.
const { data: cards } = useRead<WellDoneCard[]>('/api/v1/well-done', { query: { box: 'collection', limit: MAX_HANGS }, key: 'today-strips', lazy: true, default: () => [] })
const { notes, state: notesState, load: loadNotes } = usePrivateNotes()
onMounted(() => loadNotes(props.daily?.noteId))
// Today was read again: a page left open for hours does not show a note deleted from another browser.
watch(() => props.serverNow, () => { if (notesState.value === 'open') void loadNotes(props.daily?.noteId) })
const keepsakes = computed(() => {
  const newest = [...cards.value.map(cardKeepsake), ...notes.value.map(noteKeepsake)].sort(newestFirst).slice(0, MAX_HANGS)
  const chosen = props.daily && (props.daily.card ? cardKeepsake(props.daily.card) : notes.value.filter(note => note.id === props.daily!.noteId).map(noteKeepsake)[0])
  return chosen ? [chosen, ...newest.filter(({ id }) => id !== chosen.id)].slice(0, MAX_HANGS) : newest
})
/** The same ones until they change: this component draws itself again every second, and the tree only then. */
const strips = computed(() => stripsOf(keepsakes.value))
const opened = ref<{ open: (keepsake: Keepsake) => void } | null>(null)
const openStrip = (id: string) => opened.value?.open(keepsakes.value.find(keepsake => keepsake.id === id)!)
</script>

<template>
  <div class="today-tree flex flex-col" role="group" :aria-label="t('today.tree.title')">
    <div class="relative min-h-[220px] sm:min-h-[260px] flex-1">
      <HungTree
        class="absolute! inset-0" :species="tree.species" :seed="tree.seed" :growth="lv.growth" :today-minutes="today" :strips="strips"
        :label="label" :help="t('today.tree.keys')" @tap="openDetail" @open="openStrip"
      />
      <button type="button" class="tree-more btn btn-ghost btn-sm absolute bottom-0 right-0" aria-haspopup="dialog" :aria-label="t('today.tree.detailLabel')" @click="openDetail">
        {{ t('today.tree.detail') }}
      </button>
      <p class="tree-up pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" :class="{ on: levelUp }" role="status">{{ levelUp }}</p>
    </div>

    <OpenedKeepsake ref="opened" @changed="emit('changed')" />
    <dialog ref="dialog" class="modal modal-bottom sm:modal-middle" aria-labelledby="tree-detail-title" @close="closed">
      <div class="modal-box max-w-md flex flex-col gap-4">
        <div class="flex items-start justify-between gap-3">
          <h2 id="tree-detail-title" class="text-lg font-bold">{{ t('today.tree.title') }}</h2>
          <form method="dialog"><button class="btn btn-ghost btn-sm btn-square" :aria-label="t('common.close')"><AppIcon name="close" :size="18" /></button></form>
        </div>

        <section class="grid gap-2" aria-labelledby="tree-detail-today">
          <h3 id="tree-detail-today" class="text-sm font-semibold">{{ t('today.hours.label') }}</h3>
          <TodayHours :hours="props.hours" :registered="registered" />
        </section>

        <section class="grid gap-1.5" aria-labelledby="tree-detail-level">
          <h3 id="tree-detail-level" class="text-sm font-semibold">{{ t('today.tree.level', { n: lv.level, name: name(lv.level) }) }}</h3>
          <p class="text-sm num">{{ t('today.tree.total', { h: wholeHours(total) }) }}</p>
          <p v-if="today > 0" class="flex items-center gap-1.5 text-sm num"><span class="tree-leaf" aria-hidden="true" />{{ t('today.tree.todayLong', { d: mins(today) }) }}</p>
          <div class="meter-track h-2 mt-1" aria-hidden="true"><div class="meter-fill tree-fill" :style="{ width: `${toNext ? toNext.pct : 100}%` }" /></div>
          <p class="text-xs num">{{ toNext ? t('today.tree.toNext', { left: toNext.left, name: toNext.name }) : t('today.tree.max') }}</p>
          <details class="text-sm mt-1">
            <summary class="cursor-pointer font-medium">{{ t('today.tree.ladder') }}</summary>
            <ol class="mt-2 grid gap-1">
              <li v-for="l in ladder" :key="l.level" class="flex justify-between gap-3 num" :class="{ 'font-bold': l.level === lv.level }" :aria-current="l.level === lv.level ? 'step' : undefined">
                <span>{{ l.level }} · {{ name(l.level) }}</span><span>{{ t('today.tree.from', { h: l.from }) }}</span>
              </li>
            </ol>
          </details>
        </section>

        <p class="text-xs"><NuxtLink :to="{ path: '/settings', query: { tab: 'time' } }" class="link">{{ t('today.tree.hide') }}</NuxtLink></p>
      </div>
      <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
    </dialog>
  </div>
</template>

<style scoped>
.tree-more { min-height: 44px; }
.tree-leaf { width: 10px; height: 10px; border-radius: 3px; background: #c0d684; border: 1.5px solid var(--color-base-content); }
.tree-fill { background: #8fb878; }
.tree-up {
  opacity: 0; white-space: nowrap; padding: 6px 12px; border-radius: 10px; font-weight: 700;
  background: var(--color-base-100); border: 1.5px solid var(--color-base-content); box-shadow: 2px 2px 0 var(--color-base-content);
  transition: opacity var(--dur-pop, .2s) ease;
}
.tree-up.on { opacity: 1; }
@media (prefers-reduced-motion: reduce) { .tree-up { transition: none; } }
</style>

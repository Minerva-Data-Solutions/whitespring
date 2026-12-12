<script setup lang="ts" generic="T extends { id: string }">
// The days ahead of a «Avui» column (visual-redesign 02, OR-8): a zone that scrolls on its own under the fixed groups
// (overdue, today), one group per day with its heading sticky inside the group (never alone: a heading and its first
// row are one unit). At the bottom an opaque footer of fixed height says what is further down («↓ 10 tasques més avall ·
// dl. 14 – dc. 23 des.») and a row only partly above it is not drawn at all, so no sliver of a row can be clicked.
// The zone takes the room left up to the column's height (600 px) and never less than a heading and one row. A row in
// use (focused, with an open form, or taller than the zone) is never hidden.
/** `unloaded`: rows of these days the server left out of its sample (they count in the footer, never drawn). */
const props = defineProps<{ days: { date: string, items: T[] }[], today: string, noun: 'tasks' | 'steps', allTo: string | { path: string, query?: Record<string, string> }, unloaded?: number }>()
defineSlots<{ item(props: { item: T }): unknown }>()
const { t, locale } = useI18n()
const zone = ref<HTMLElement>()
const foot = ref<HTMLElement>()
const cut = ref(new Set<string>())
const above = ref(new Set<string>())
const below = ref<{ n: number, from: string | null, to: string | null }>({ n: 0, from: null, to: null })
const dayName = (d: string) => {
  const name = new Intl.DateTimeFormat(locale.value, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`))
  return d === addDays(props.today, 1) ? `${t('today.ahead.tomorrow')} ${name}` : name
}
const short = (d: string) => new Intl.DateTimeFormat(locale.value, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`))
const total = computed(() => props.days.reduce((n, d) => n + d.items.length, 0))

const COLUMN_MAX = 600
/** The zone's height, the rows only partly in view (not drawn), and how many rows (and which days) are below. */
function measure() {
  const z = zone.value
  if (!z) return
  // The room left in the column up to 600 px (never less than a heading and a row: the CSS minimum).
  const card = z.closest<HTMLElement>('.today-card')
  if (card) {
    const offset = z.getBoundingClientRect().top - card.getBoundingClientRect().top
    const pad = Number.parseFloat(getComputedStyle(card).paddingBottom) || 0
    z.style.maxHeight = `${Math.max(0, COLUMN_MAX - offset - pad)}px`
  }
  const box = z.getBoundingClientRect()
  const bottom = box.bottom - (foot.value?.offsetHeight ?? 0)
  // At the top the sticky day heading is the band: a row partly under it is not drawn either (nor clickable).
  const top = box.top + (z.querySelector<HTMLElement>('.today-ahead-head')?.offsetHeight ?? 0)
  const hidden = new Set<string>()
  const over = new Set<string>()
  let n = 0
  let from: string | null = null
  let to: string | null = null
  // A row being worked on is never hidden: one holding the focus, an open form («Completa», «Edita») or one taller than
  // the zone itself (it could never fit whole, so it scrolls through like any content).
  const active = document.activeElement
  const inUse = (el: HTMLElement) => el.contains(active) || !!el.querySelector('form') || el.offsetHeight > bottom - top
  for (const el of z.querySelectorAll<HTMLElement>('[data-unit]')) {
    ro?.observe(el)
    if (inUse(el)) continue
    const r = el.getBoundingClientRect()
    if (r.bottom > bottom + 0.5) {
      hidden.add(el.dataset.unit!)
      n++
      const d = el.dataset.day!
      from ??= d
      to = d
    }
    else if (z.scrollTop > 0 && r.top < top - 0.5 && r.bottom > box.top) over.add(el.dataset.unit!)
  }
  cut.value = hidden
  above.value = over
  below.value = { n, from, to }
}
let ro: ResizeObserver | null = null
onMounted(() => {
  measure()
  ro = new ResizeObserver(measure)
  if (zone.value) {
    ro.observe(zone.value)
    const card = zone.value.closest<HTMLElement>('.today-card')
    if (card) ro.observe(card)
  }
})
onBeforeUnmount(() => ro?.disconnect())
watch(() => props.days, () => nextTick(measure), { deep: true })
</script>

<template>
  <div v-if="total" class="today-ahead">
    <div ref="zone" class="today-ahead-zone" tabindex="0" :aria-label="t(`today.ahead.zone_${noun}`)" @scroll.passive="measure" @focusin="measure" @focusout="nextTick(measure)">
      <section v-for="d in days" :key="d.date" class="today-ahead-day" :aria-label="dayName(d.date)">
        <!-- The heading sticks inside its own group and is drawn only with its first row (never alone). -->
        <h3 class="today-ahead-head" :class="{ 'today-cut': cut.has(d.items[0]!.id) }">{{ dayName(d.date) }} <span class="muted font-normal">· {{ d.items.length }}</span></h3>
        <div v-for="x in d.items" :key="x.id" :data-unit="x.id" :data-day="d.date" :class="{ 'today-cut': cut.has(x.id) || above.has(x.id) }">
          <slot name="item" :item="x" />
        </div>
      </section>
      <div ref="foot" class="today-ahead-foot">
        <span v-if="below.n + (unloaded ?? 0)" class="text-xs inline-flex items-center gap-1 min-w-0" aria-live="polite">
          <span aria-hidden="true">↓</span>{{ t(`today.ahead.below_${noun}`, { n: below.n + (unloaded ?? 0) }, below.n + (unloaded ?? 0)) }}<template v-if="below.from"> · {{ below.from === below.to ? short(below.from) : `${short(below.from)} – ${short(below.to!)}` }}</template>
        </span>
        <NuxtLink :to="allTo" class="link text-xs ml-auto whitespace-nowrap">{{ t(`today.ahead.all_${noun}`) }} ›</NuxtLink>
      </div>
    </div>
  </div>
</template>

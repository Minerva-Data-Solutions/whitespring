<script setup lang="ts">
// The landing's hero (v0.43.0): Laia's work tree, the same drawing as «Ara» on Today, with a slider of her hours. The
// slider runs on the levels (each level the same stretch, a fraction inside each), so 5 h and 8.000 h both fit. It
// opens on her hours at 19:00 of the day the page tells, with that day's 28 leaves (7 h), and grows there from a seed
// on arrival, once; at once with reduced motion. The card is rendered by the server; only the canvas waits for the browser.
import { TREE_LEVEL_HOURS, treeLevel } from '#shared/utils/work-tree'

const props = defineProps<{ lang: 'ca' | 'en' }>()
const { t } = useI18n()
const tl = (key: string, named: Record<string, unknown> = {}) => t(`landing.${key}`, named, { locale: props.lang })
const num = (n: number) => new Intl.NumberFormat(props.lang).format(n)

/** Laia's hours when the story ends (19:00), and that day's minutes: 28 leaves. */
const LAIA_HOURS = 1447
const TODAY_MINUTES = 7 * 60
const LAST = TREE_LEVEL_HOURS.length - 1
const toSlider = (h: number) => {
  let i = 0
  while (i < LAST && h >= TREE_LEVEL_HOURS[i + 1]!) i++
  const a = TREE_LEVEL_HOURS[i]!, b = TREE_LEVEL_HOURS[i + 1]
  return b == null ? i : i + (h - a) / (b - a)
}
const toHours = (v: number) => {
  const i = Math.floor(v), a = TREE_LEVEL_HOURS[i] ?? TREE_LEVEL_HOURS[LAST]!, b = TREE_LEVEL_HOURS[i + 1]
  return Math.round(b == null ? a : a + (b - a) * (v - i))
}
const START = toSlider(LAIA_HOURS)
const value = ref(START)
const hours = computed(() => toHours(value.value))
const lv = computed(() => treeLevel(hours.value * 60))
const level = computed(() => tl('tree.level', { n: lv.value.level, name: tl(`levels.${lv.value.level}`) }))
const alt = computed(() => tl('tree.alt', { n: lv.value.level, name: tl(`levels.${lv.value.level}`), h: num(hours.value) }))
const ticks = [0, 200, 1000, 8000].map(h => ({ label: `${num(h)} h`, left: `${(toSlider(h) / LAST) * 100}%` }))
const unsupported = ref(false)

onMounted(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const t0 = performance.now()
  const step = (now: number) => {
    const k = Math.min(1, (now - t0) / 2200)
    value.value = START * (1 - (1 - k) ** 3)
    if (k < 1) requestAnimationFrame(step)
  }
  value.value = 0
  requestAnimationFrame(step)
})
</script>

<template>
  <figure class="tree-card" aria-labelledby="tree-card-title">
    <div class="tree-head">
      <h2 id="tree-card-title">{{ tl('tree.title') }}</h2>
      <span class="lvl">{{ level }}</span>
    </div>
    <div class="tree-canvas">
      <p v-if="unsupported" class="tree-nogl">{{ tl('tree.noGl') }}</p>
      <template v-else>
        <LazyLandingTreeCanvas :growth="lv.growth" :today-minutes="TODAY_MINUTES" :label="alt" @unsupported="unsupported = true" />
        <span class="hint" aria-hidden="true">{{ tl('tree.hint') }}</span>
      </template>
    </div>
    <div class="slider">
      <label for="tree-hours"><span>{{ tl('tree.hours') }}</span><output class="num" for="tree-hours">{{ tl('tree.hoursOut', { h: num(hours) }) }}</output></label>
      <input
        id="tree-hours" v-model.number="value" type="range" min="0" :max="LAST" step="0.01"
        :aria-valuetext="`${tl('tree.hoursOut', { h: num(hours) })}, ${level}`" aria-describedby="tree-note"
      >
      <div class="ticks num" aria-hidden="true"><span v-for="tk in ticks" :key="tk.label" :style="{ left: tk.left }">{{ tk.label }}</span></div>
    </div>
    <figcaption id="tree-note" class="tree-note">{{ tl('tree.note') }}</figcaption>
  </figure>
</template>

<style scoped>
.tree-card {
  margin: 0; border: 1.5px solid var(--edge-ink); border-radius: 14px; padding: 16px 18px 18px;
  background: color-mix(in oklab, var(--tone-sage) 72%, var(--color-base-100)); box-shadow: 6px 6px 0 var(--shadow-ink);
}
.tree-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; flex-wrap: wrap; }
.tree-head h2 { margin: 0; font-size: 16px; font-weight: 700; }
.lvl { font-size: 14px; font-weight: 600; }
.tree-canvas { position: relative; height: 250px; margin-top: 4px; }
@media (min-width: 640px) { .tree-canvas { height: 320px; } }
.hint { position: absolute; right: 2px; top: 2px; font-size: 13px; color: var(--muted); pointer-events: none; }
.tree-nogl { display: grid; place-items: center; height: 100%; margin: 0; text-align: center; font-size: 14px; }
.slider { display: grid; gap: 4px; margin-top: 4px; }
.slider label { display: flex; justify-content: space-between; gap: 12px; font-size: 14px; font-weight: 600; }
.slider input { width: 100%; margin: 6px 0 0; accent-color: var(--focus); }
.ticks { position: relative; height: 18px; font-size: 12px; color: var(--muted); }
.ticks span { position: absolute; transform: translateX(-50%); white-space: nowrap; }
.ticks span:first-child { transform: none; }
.ticks span:last-child { transform: translateX(-100%); }
.tree-note { margin: 12px 0 0; font-size: 14px; line-height: 1.5; }
</style>

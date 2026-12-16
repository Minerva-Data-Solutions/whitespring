<script setup lang="ts">
// L'arbre de la feina in «Ara» (work-tree, v0.42.0): my registered hours at the company as a tree in ten levels, with
// one fresh leaf per 15 minutes of today. The server says the totals (`day.tree`); while my timer runs on work that
// counts, the minutes since the server's answer are added here, so the tree grows as I work. Loaded apart
// (`LazyTodayTree`), client only; drawn only when something changes (a drag, a new minute, a level), never in a loop.
import { createRenderer, LIGHTS, orbitCamera } from '~/utils/work-tree/gl'
import { buildScene, frameTree, PALETTES, planTree } from '~/utils/work-tree/scene'
import { treeLevel, type WorkTree } from '#shared/utils/work-tree'

const props = defineProps<{ tree: WorkTree, nowMs: number, serverNow: string }>()
const { t } = useI18n()
const hours = (m: number) => new Intl.NumberFormat('ca').format(Math.floor(m / 60))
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
  return { left: left >= 600 ? t('today.tree.hours', { h: hours(left + 59) }) : mins(left), name: name(lv.value.level + 1), pct: ((total.value - lv.value.levelFromMinutes) / (next - lv.value.levelFromMinutes)) * 100 }
})
const label = computed(() => t('today.tree.alt', { level: lv.value.level, name: name(lv.value.level), total: hours(total.value), today: mins(today.value) }))

// A new level while I watch: said once, politely.
const levelUp = ref('')
watch(() => lv.value.level, (now, before) => {
  if (now <= before) return
  levelUp.value = t('today.tree.levelUp', { name: name(now) })
  setTimeout(() => { levelUp.value = '' }, 3000)
})

// ── Drawing ──
const canvas = ref<HTMLCanvasElement>()
const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const START = { yaw: 0.6, pitch: 0.36 }
const view = { ...START, spin: 0, frame: { y: 0.5, dist: 5 }, want: { y: 0.5, dist: 5 }, ready: false }
let renderer: ReturnType<typeof createRenderer> = null
let scene: ReturnType<typeof buildScene> | null = null
let base: 'light' | 'dark' = 'light'
let plan = planTree(props.tree.seed)
let queued = false
let dragging = false

/** Light or dark, from the colour actually behind the tree, so any theme (also one of my own) gets the right one. */
function behind(el: HTMLElement): 'light' | 'dark' {
  let node: HTMLElement | null = el
  let color = ''
  while (node) {
    const c = getComputedStyle(node).backgroundColor
    if (c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c)) { color = c; break }
    node = node.parentElement
  }
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!color || !probe) return 'light'
  probe.fillStyle = color
  probe.fillRect(0, 0, 1, 1)
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data
  return (0.2126 * r! + 0.7152 * g! + 0.0722 * b!) / 255 < 0.45 ? 'dark' : 'light'
}

function rebuild() {
  const el = canvas.value
  if (!el) return
  base = behind(el)
  scene = buildScene(plan, lv.value.growth, today.value, PALETTES[base])
  view.want = frameTree(scene.height, el.clientWidth / Math.max(1, el.clientHeight))
  if (!view.ready || reduce) { view.frame = { ...view.want }; view.ready = true }
  request()
}
function request() {
  if (queued || !renderer) return
  queued = true
  requestAnimationFrame(paint)
}
function paint() {
  queued = false
  const el = canvas.value
  if (!el || !renderer || !scene) return
  const dpr = Math.min(devicePixelRatio, 2), w = Math.round(el.clientWidth * dpr), h = Math.round(el.clientHeight * dpr)
  if (!w || !h) return
  if (el.width !== w || el.height !== h) { el.width = w; el.height = h }
  let moving = false
  if (!dragging && Math.abs(view.spin) > 1e-4) { view.yaw += view.spin; view.spin *= 0.92; moving = true }
  for (const k of ['y', 'dist'] as const) {
    const d = view.want[k] - view.frame[k]
    if (Math.abs(d) > 1e-3) { view.frame[k] += d * 0.12; moving = true }
  }
  renderer.draw(scene.items, orbitCamera(view.frame, view.yaw, view.pitch, w / h), LIGHTS[base])
  if (moving) request()
}

// Drag to turn it (a little inertia); a vertical swipe on a phone still scrolls the page (`touch-action: pan-y`).
let lastX = 0, lastY = 0
function down(e: PointerEvent) { dragging = true; lastX = e.clientX; lastY = e.clientY; view.spin = 0; canvas.value?.setPointerCapture(e.pointerId) }
function move(e: PointerEvent) {
  if (!dragging) return
  const dx = e.clientX - lastX, dy = e.clientY - lastY
  lastX = e.clientX; lastY = e.clientY
  view.yaw -= dx * 0.012
  view.spin = reduce ? 0 : -dx * 0.012
  if (e.pointerType === 'mouse') view.pitch = Math.min(0.75, Math.max(0.12, view.pitch + dy * 0.006))
  request()
}
function up() { dragging = false; request() }
function recentre() { Object.assign(view, START, { spin: 0 }); request() }
function key(e: KeyboardEvent) {
  const turn = ({ ArrowLeft: [-0.3, 0], ArrowRight: [0.3, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] } as Record<string, [number, number]>)[e.key]
  if (e.key === 'Home') recentre()
  else if (turn) { view.yaw += turn[0]; view.pitch = Math.min(0.75, Math.max(0.12, view.pitch + turn[1])); request() }
  else return
  e.preventDefault()
}

let resize: ResizeObserver | null = null
let scheme: MediaQueryList | null = null
// A `.client` component renders its template after it mounts: the canvas is there one tick later (Nuxt docs).
onMounted(async () => {
  await nextTick()
  renderer = canvas.value ? createRenderer(canvas.value) : null
  // Safari may drop the GPU context of a page in the background: draw again once it is given back.
  canvas.value?.addEventListener('webglcontextlost', e => e.preventDefault())
  canvas.value?.addEventListener('webglcontextrestored', () => { renderer = canvas.value ? createRenderer(canvas.value) : null; rebuild() })
  resize = new ResizeObserver(rebuild)
  if (canvas.value) resize.observe(canvas.value)
  scheme = matchMedia('(prefers-color-scheme: dark)')
  scheme.addEventListener('change', rebuild)
  rebuild()
})
onBeforeUnmount(() => { resize?.disconnect(); scheme?.removeEventListener('change', rebuild); renderer?.dispose(); renderer = null })
// Redrawn when a whole minute is added, the tree changes hands, or the theme changes (the colour behind it).
watch(() => `${total.value}:${today.value}`, rebuild)
watch(() => props.tree.seed, (seed) => { plan = planTree(seed); rebuild() })
const me = useMe()
watch(() => me.value?.activeTheme?.id, () => nextTick(rebuild))
</script>

<template>
  <div class="today-tree flex flex-col gap-1.5" role="group" :aria-label="t('today.tree.title')">
    <div class="relative min-h-[190px] flex-1">
      <canvas
        ref="canvas" class="tree-canvas absolute inset-0 size-full" tabindex="0" role="img" :aria-label="label" aria-describedby="tree-help"
        @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @dblclick="recentre" @keydown="key"
      />
      <p class="pointer-events-none absolute left-0 top-0 grid gap-0.5" aria-hidden="true">
        <strong class="text-sm">{{ t('today.tree.level', { n: lv.level, name: name(lv.level) }) }}</strong>
        <span class="text-xs num">{{ t('today.tree.total', { h: hours(total) }) }}</span>
      </p>
      <div class="pointer-events-none absolute right-0 top-0 grid justify-items-end gap-0.5 text-xs">
        <p v-if="today > 0" class="flex items-center gap-1.5 font-semibold num" aria-hidden="true"><span class="tree-leaf" />{{ t('today.tree.today', { d: mins(today) }) }}</p>
        <p id="tree-help" class="opacity-80">{{ t('today.tree.drag') }}</p>
      </div>
      <p class="tree-up pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" :class="{ on: levelUp }" role="status">{{ levelUp }}</p>
    </div>
    <div class="grid gap-1">
      <div class="meter-track h-2" aria-hidden="true"><div class="meter-fill tree-fill" :style="{ width: `${toNext ? toNext.pct : 100}%` }" /></div>
      <p class="text-xs num">{{ toNext ? t('today.tree.toNext', { left: toNext.left, name: toNext.name }) : t('today.tree.max') }}</p>
    </div>
  </div>
</template>

<style scoped>
.tree-canvas { cursor: grab; touch-action: pan-y; border-radius: 10px; outline: none; }
.tree-canvas:active { cursor: grabbing; }
.tree-canvas:focus-visible { box-shadow: inset 0 0 0 2px var(--color-base-content); }
.tree-leaf { width: 10px; height: 10px; border-radius: 3px; background: #cdef6a; border: 1.5px solid var(--color-base-content); }
.tree-fill { background: #8fb878; }
.tree-up {
  opacity: 0; white-space: nowrap; padding: 6px 12px; border-radius: 10px; font-weight: 700;
  background: var(--color-base-100); border: 1.5px solid var(--color-base-content); box-shadow: 2px 2px 0 var(--color-base-content);
  transition: opacity var(--dur-pop, .2s) ease;
}
.tree-up.on { opacity: 1; }
@media (prefers-reduced-motion: reduce) { .tree-up { transition: none; } }
</style>

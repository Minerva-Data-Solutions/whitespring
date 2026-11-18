<script setup lang="ts">
// The board's minimap (task-board 04), modelled on a code editor's minimap: the columns in miniature — name, count, a
// tick per card (overdue ones marked by shape, not only colour) — and a rectangle for the part of the board in view.
// Pointer: drag the rectangle or click a column. Keyboard and screen readers: each column is a button «Ves a X, N
// tasques» inside a nav; the rectangle is pointer-only. Shown only while the board is wider than its box.
interface Mini { status: string, count: number, ticks: boolean[] }
const props = defineProps<{ scroller: HTMLElement | null, columns: Mini[] }>()
const emit = defineEmits<{ jump: [status: string] }>()
const { t } = useI18n()
const strip = ref<HTMLElement>()
const box = reactive({ show: false, left: 0, width: 0, parts: [] as { status: string, left: number, width: number }[] })

function measure() {
  const el = props.scroller
  if (!el) { box.show = false; return }
  const total = el.scrollWidth
  box.show = total > el.clientWidth + 1
  box.left = (el.scrollLeft / total) * 100
  box.width = (el.clientWidth / total) * 100
  const first = el.firstElementChild as HTMLElement | null
  const base = first?.offsetLeft ?? 0
  box.parts = [...el.querySelectorAll<HTMLElement>(':scope > section')].map((s, i) => ({
    status: props.columns[i]?.status ?? '', left: ((s.offsetLeft - base) / total) * 100, width: (s.offsetWidth / total) * 100,
  }))
}
let ro: ResizeObserver | null = null
watch(() => props.scroller, (el, old) => {
  old?.removeEventListener('scroll', measure)
  ro?.disconnect()
  if (!el) return
  el.addEventListener('scroll', measure, { passive: true })
  ro = new ResizeObserver(measure)
  ro.observe(el)
  for (const s of el.querySelectorAll(':scope > section')) ro.observe(s)
  measure()
}, { immediate: true, flush: 'post' })
watch(() => props.columns, () => nextTick(measure), { deep: true })
onBeforeUnmount(() => { props.scroller?.removeEventListener('scroll', measure); ro?.disconnect() })

// The strip never hides the focused element (WCAG 2.4.11): the page keeps room for it at the bottom while it shows.
watch(() => box.show, (v) => { document.documentElement.style.scrollPaddingBottom = v ? '7rem' : '' })
onBeforeUnmount(() => { document.documentElement.style.scrollPaddingBottom = '' })

// Drag the rectangle: the board moves by the same share of its width.
let drag: { x: number, start: number, moved: boolean } | null = null
function down(e: PointerEvent) {
  const el = props.scroller
  if (!el) return
  drag = { x: e.clientX, start: el.scrollLeft, moved: false }
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  e.preventDefault()
}
function moveRect(e: PointerEvent) {
  const el = props.scroller
  if (!drag || !el || !strip.value) return
  if (Math.abs(e.clientX - drag.x) > 3) drag.moved = true
  el.scrollLeft = drag.start + (e.clientX - drag.x) * (el.scrollWidth / strip.value.clientWidth)
}
/** A click on the rectangle (no drag) jumps to the column under it, like a click anywhere else on the strip. */
function up(e: PointerEvent) {
  const d = drag
  drag = null
  if (!d || d.moved || !strip.value) return
  const r = strip.value.getBoundingClientRect()
  const at = ((e.clientX - r.left) / r.width) * 100
  const part = box.parts.find(p => at >= p.left && at <= p.left + p.width)
  if (part) emit('jump', part.status)
}
</script>

<template>
  <nav v-show="box.show" class="sticky bottom-2 z-10 rounded-box border border-base-300 bg-base-100/95 shadow p-1.5" :aria-label="t('board.minimap')">
    <div ref="strip" class="relative h-12">
      <ul class="absolute inset-0">
        <li v-for="(p, i) in box.parts" :key="p.status" class="absolute inset-y-0" :style="{ left: `${p.left}%`, width: `${p.width}%` }">
          <button
            type="button" class="w-full h-full min-h-6 rounded-field border border-base-300 bg-base-200/70 hover:bg-base-200 px-1 flex flex-col items-start justify-between overflow-hidden text-left"
            :aria-label="t('board.goTo', { status: t(`tasks.status.${p.status}`), n: columns[i]?.count ?? 0 }, columns[i]?.count ?? 0)" @click="emit('jump', p.status)"
          >
            <span class="text-[0.65rem] leading-tight truncate max-w-full" aria-hidden="true">{{ t(`tasks.status.${p.status}`) }} {{ columns[i]?.count ?? 0 }}</span>
            <span class="flex flex-wrap gap-px" aria-hidden="true">
              <span v-for="(late, j) in columns[i]?.ticks ?? []" :key="j" class="inline-block w-2" :class="late ? 'h-2 bg-error rounded-full' : 'h-1 bg-base-content/50'" />
            </span>
          </button>
        </li>
      </ul>
      <div
        class="absolute inset-y-0 rounded-field border-2 border-[var(--focus)] bg-[color-mix(in_oklab,var(--focus)_12%,transparent)] cursor-grab active:cursor-grabbing touch-none"
        :style="{ left: `${box.left}%`, width: `${box.width}%` }" aria-hidden="true"
        @pointerdown="down" @pointermove="moveRect" @pointerup="up" @pointercancel="drag = null"
      />
    </div>
  </nav>
</template>

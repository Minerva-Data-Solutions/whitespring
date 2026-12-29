<script setup lang="ts">
// A work tree one can turn, with its strips hanging from it (well-done, v0.49.0): «Ara» on Today and anyone's tree. The
// canvas is transparent, so the strips behind the crown go under it and the rest over it. They are buttons in a list:
// with the keyboard, the tree turns to show the one that has the focus. Where it cannot be drawn (no WebGL), the list is
// all there is. Client only, as the drawing is.
import type { TreeSpecies } from '#shared/utils/work-tree'
import { toScreen, type Camera, type Framing } from '~/utils/work-tree/gl'
import { hangPlaces, MAX_HANGS, swing, type Hang, type Sway } from '~/utils/work-tree/hangs'
import { STRIP_ICONS, type HungStrip } from '~/utils/well-done'

const props = defineProps<{ species: TreeSpecies, seed: number, growth: number, todayMinutes: number, strips: HungStrip[], label: string, /** How to turn it with the keyboard. */ help: string }>()
const emit = defineEmits<{ tap: [], open: [id: string] }>()
const { t } = useI18n()
const helpId = useId()

/** On a low drawing six strips would hide the tree. */
const LOW = 260
const FEW = 4
const room = ref(MAX_HANGS)
const shown = computed(() => props.strips.slice(0, room.value))
const canvas = ref<HTMLCanvasElement>()
const items: (HTMLElement | null)[] = []
const hangs = shallowRef<Hang[]>([])
let sways: Sway[] = []

const stripOf = (element: Element) => element.closest<HTMLElement>('.hung')?.dataset.strip

function draw(camera: Camera, framing: Framing, spin: number) {
  const { clientWidth, clientHeight } = canvas.value!
  room.value = clientHeight < LOW ? FEW : MAX_HANGS
  const isStill = reducedMotion()
  let isMoving = false
  shown.value.forEach((_, i) => {
    const item = items[i]
    if (!item) return // not on the page yet: it asks for another picture once it is
    const { at } = hangs.value[i]!, { x, y, distance } = toScreen(camera, at, clientWidth, clientHeight)
    const facing = (at[0] * camera.eye[0] + at[2] * camera.eye[2]) / (Math.hypot(at[0], at[2]) * Math.hypot(camera.eye[0], camera.eye[2]) || 1)
    const { tilt } = sways[i] = isStill ? { tilt: 0, speed: 0 } : swing(sways[i] ?? { tilt: 0, speed: 0 }, -spin * 0.12 * facing)
    if (tilt) isMoving = true
    const size = Math.min(1.12, Math.max(0.78, framing.distance / distance))
    item.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${tilt.toFixed(4)}rad) scale(${size.toFixed(3)})`
    item.style.zIndex = facing > -0.12 ? String(20 + Math.round(facing * 10)) : '1'
  })
  return isMoving
}
const { down, move, up, face, key, request, isClearAt, supported } = useTreeView(canvas, () => ({ species: props.species, seed: props.seed, growth: props.growth, todayMinutes: props.todayMinutes }), {
  onTap: (event) => {
    if (stripOf(event.target as Element)) return // the strip's own click
    // One behind the tree that shows beside the crown: it can be seen, so it can be taken.
    const behind = document.elementsFromPoint(event.clientX, event.clientY).map(stripOf).find(id => !!id)
    if (behind && isClearAt(event.clientX, event.clientY)) emit('open', behind)
    else emit('tap')
  },
  onBuild: (tree) => { hangs.value = hangPlaces(tree) },
  onDraw: draw,
})
watch([shown, hangs], () => nextTick(request))

function touch(i: number) {
  if (reducedMotion() || sways[i]?.tilt) return
  sways[i] = { tilt: 0.01, speed: 0.06 }
  request()
}
function show(event: FocusEvent, i: number) {
  if ((event.target as HTMLElement).matches(':focus-visible')) face(hangs.value[i]!.at)
}
</script>

<template>
  <div v-if="!supported" class="overflow-y-auto">
    <p class="text-sm">{{ label }}</p>
    <ul v-if="strips.length" :aria-label="t('wellDone.title')">
      <li v-for="strip in strips" :key="strip.id"><button type="button" class="btn btn-ghost btn-sm" @click="emit('open', strip.id)"><AppIcon :name="STRIP_ICONS[strip.kind]" :size="16" />{{ strip.label }}</button></li>
    </ul>
  </div>
  <div v-else class="hung-tree" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up">
    <canvas ref="canvas" tabindex="0" role="img" :aria-label="label" :aria-describedby="helpId" @keydown="key" />
    <p :id="helpId" class="sr-only">{{ help }}</p>
    <ul v-if="hangs.length && shown.length" :aria-label="t('wellDone.title')">
      <li v-for="(strip, i) in shown" :key="strip.id">
        <button :ref="el => { items[i] = el as HTMLElement | null }" type="button" class="hung" :class="{ 'on-stick': hangs[i]?.onStick }" :data-strip="strip.id" :aria-label="strip.label" @click="emit('open', strip.id)" @pointerenter="touch(i)" @focus="show($event, i)">
          <span class="hung-thread" :style="{ '--thread': `${9 + (i * 7) % 13}px` }" /><HangingStrip :kind="strip.kind" />
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.hung-tree { position: relative; isolation: isolate; overflow: hidden; touch-action: pan-y; user-select: none; }
canvas { position: absolute; inset: 0; z-index: 5; width: 100%; height: 100%; cursor: pointer; border-radius: 10px; outline: none; }
canvas:active { cursor: grabbing; }
canvas:focus-visible { box-shadow: inset 0 0 0 2px var(--color-base-content); }
.hung { position: absolute; left: 0; top: 0; display: flex; flex-direction: column; align-items: center; width: 30px; margin-left: -15px; transform-origin: 50% 0; cursor: pointer; }
.hung-thread { flex: none; width: 1.5px; height: var(--thread); background: var(--color-base-content); opacity: .7; }
/* Before there is a crown: a stick in the grass, with the strip at its top. */
.on-stick { flex-direction: column-reverse; top: auto; bottom: 100%; transform-origin: 50% 100%; }
.hung :deep(svg) { overflow: visible; transition: scale var(--dur-quick, .15s) var(--ease-out, ease-out); transform-origin: 50% 0; }
.hung:hover :deep(svg) { scale: 1.14; }
.hung:focus-visible { outline: 2px solid var(--color-base-content); outline-offset: 3px; border-radius: 4px; }
@media (prefers-reduced-motion: reduce) { .hung :deep(svg) { transition: none; } }
</style>

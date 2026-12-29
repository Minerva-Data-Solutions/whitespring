// L'arbre de la feina's drawing (work-tree, v0.42.0), shared by «Ara» on Today and the landing's hero (v0.43.0): one
// canvas that shows the tree of a seed at a growth, with today's leaves. Drag or the arrow keys turn it, Home puts it
// back, and a tap is the caller's (`onTap`); a little inertia, none with reduced motion. Drawn only when something changes, never in a loop.
// Call it from a component's setup: it creates the renderer once the canvas is there and lets it go on unmount.
import type { TreeSpecies } from '#shared/utils/work-tree'
import { createRenderer, frameTree, orbitCamera, sizeToScreen, START_VIEW, type Camera, type Framing, type Renderer } from '~/utils/work-tree/gl'
import { paletteFor, schemeBehind, type Scheme } from '~/utils/work-tree/palette'
import { buildTree, type Frame, type Tree } from '~/utils/work-tree/scene'
import { planTree } from '~/utils/work-tree/species'
import type { Vec } from '~/utils/work-tree/vector'

type TreeViewOptions = {
  onTap?: (e: PointerEvent) => void
  /** The tree was built again: what hangs from it finds its places. */
  onBuild?: (tree: Tree) => void
  /** Right after each picture, with how much it has turned since the one before (`spin`); answers whether it wants another one. */
  onDraw?: (camera: Camera, framing: Framing, spin: number) => boolean
}
export type TreeViewState = { species: TreeSpecies, seed: number, growth: number, todayMinutes: number }

/** How far one can look from above or from the ground. */
const clampPitch = (pitch: number) => Math.min(0.75, Math.max(0.12, pitch))
/** The part of the way left that the camera covers in one picture. */
const EASE = 0.12

export function useTreeView(canvas: Ref<HTMLCanvasElement | undefined>, state: () => TreeViewState, options: TreeViewOptions = {}) {
  const view = { ...START_VIEW, spin: 0 }
  let renderer: Renderer | null = null
  let scheme: Scheme = 'light'
  let frame: Frame | null = null
  /** Where the camera is now, on its way to fit `frame`. */
  let framing: Framing | null = null
  let camera: Camera | null = null
  let isStale = true
  let queued = false
  let dragging = false
  /** How much the pointer has turned it since the last picture. */
  let dragged = 0
  const plan = computed(() => planTree(state().species, state().seed))
  /** Whether this browser can draw it (WebGL); false lets the caller show something else. */
  const supported = ref(true)

  /** The tree is another one, or its colours are: built again in the next picture, once however often it is asked. */
  function rebuild() {
    isStale = true
    request()
  }
  function build(el: HTMLCanvasElement, to: Renderer) {
    const { growth, todayMinutes } = state()
    scheme = schemeBehind(el)
    const tree = buildTree(plan.value, growth, todayMinutes, paletteFor(plan.value.species, scheme))
    to.load(tree.mesh)
    options.onBuild?.(tree)
    isStale = false
    return tree.frame
  }
  function request() {
    if (queued || !renderer) return
    queued = true
    requestAnimationFrame(paint)
  }
  function paint() {
    queued = false
    const el = canvas.value
    if (!el || !renderer || !sizeToScreen(el)) return
    if (isStale || !frame) frame = build(el, renderer)
    const aspect = el.width / el.height, wanted = frameTree(frame, aspect)
    // Asked every time: it can be turned on while the tree is on screen.
    const isStill = reducedMotion()
    if (isStill) view.spin = 0
    let moving = false
    if (!dragging && Math.abs(view.spin) > 1e-4) { view.yaw += view.spin; view.spin *= 0.92; moving = true }
    const from = framing ?? wanted, y = wanted.y - from.y, distance = wanted.distance - from.distance
    if (isStill || Math.hypot(y, distance) < 1e-3) framing = wanted
    else { framing = { y: from.y + y * EASE, distance: from.distance + distance * EASE }; moving = true }
    camera = orbitCamera(framing, view.yaw, view.pitch, aspect)
    renderer.draw(camera, scheme)
    const wantsMore = options.onDraw?.(camera, framing, dragging ? dragged : view.spin) ?? false
    dragged = 0
    if (moving || wantsMore) request()
  }

  /** Whether one sees through the drawing at that point of the window. */
  function isClearAt(x: number, y: number) {
    const box = canvas.value?.getBoundingClientRect()
    if (!renderer || !camera || !box) return true
    renderer.draw(camera, scheme)
    return renderer.isClear((x - box.left) / box.width, (y - box.top) / box.height)
  }

  // Drag to turn it (a little inertia); a vertical swipe on a phone still scrolls the page (`touch-action: pan-y`). It
  // only turns once the pointer has moved a few pixels: less than that, and letting go is a tap (`onTap`).
  let lastX = 0, lastY = 0
  let press: { id: number, x: number, y: number, slop: number } | null = null
  function down(e: PointerEvent) {
    if (!e.isPrimary || e.button > 0) return
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, slop: e.pointerType === 'mouse' ? 6 : 10 }
    lastX = e.clientX; lastY = e.clientY; view.spin = 0
  }
  function move(e: PointerEvent) {
    if (!press || e.pointerId !== press.id) return
    if (!dragging) {
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < press.slop) return
      dragging = true
      canvas.value?.setPointerCapture(e.pointerId)
    }
    const dx = e.clientX - lastX, dy = e.clientY - lastY
    lastX = e.clientX; lastY = e.clientY
    view.yaw -= dx * 0.012
    dragged -= dx * 0.012
    view.spin = reducedMotion() ? 0 : -dx * 0.012
    if (e.pointerType === 'mouse') view.pitch = clampPitch(view.pitch + dy * 0.006)
    request()
  }
  function up(e: PointerEvent) {
    const tap = press != null && e.pointerId === press.id && !dragging && e.type === 'pointerup'
    press = null; dragging = false; request()
    if (tap) options.onTap?.(e)
  }
  function recentre() { Object.assign(view, START_VIEW, { spin: 0 }); request() }
  /** Turns the tree until that point of it is in front. */
  function face([x, , z]: Vec) { view.yaw = Math.atan2(x, z); view.spin = 0; request() }
  function key(e: KeyboardEvent) {
    const turn = ({ ArrowLeft: [-0.3, 0], ArrowRight: [0.3, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] } as Record<string, [number, number]>)[e.key]
    if (e.key === 'Home') recentre()
    else if (turn) { view.yaw += turn[0]; view.pitch = clampPitch(view.pitch + turn[1]); request() }
    else return
    e.preventDefault()
  }

  watch([() => state().growth, () => state().todayMinutes, plan], rebuild)
  useThemeChange(rebuild)

  function start() {
    renderer = canvas.value ? createRenderer(canvas.value) : null
    rebuild()
  }
  let resize: ResizeObserver | null = null
  // A `.client` component renders its template after it mounts: the canvas is there one tick later (Nuxt docs).
  onMounted(async () => {
    await nextTick()
    const el = canvas.value
    start()
    supported.value = renderer != null
    if (!el) return
    // Safari may drop the GPU context of a page in the background: draw again once it is given back.
    el.addEventListener('webglcontextlost', e => e.preventDefault())
    el.addEventListener('webglcontextrestored', start)
    resize = new ResizeObserver(request)
    resize.observe(el)
  })
  onBeforeUnmount(() => { resize?.disconnect(); renderer?.dispose(); renderer = null })

  return { down, move, up, recentre, face, key, request, isClearAt, supported }
}

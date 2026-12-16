// L'arbre de la feina's drawing (work-tree, v0.42.0), shared by «Ara» on Today and the landing's hero (v0.43.0): one
// canvas that shows the tree of a seed at a growth, with today's leaves. Drag or the arrow keys turn it, Home puts it
// back, and a tap is the caller's (`onTap`); a little inertia, none with reduced motion. Drawn only when something changes, never in a loop.
// Call it from a component's setup: it creates the renderer once the canvas is there and lets it go on unmount.
import { createRenderer, LIGHTS, orbitCamera } from '~/utils/work-tree/gl'
import { buildScene, frameTree, PALETTES, planTree } from '~/utils/work-tree/scene'

export interface TreeViewState { seed: number, growth: number, todayMinutes: number }

const START = { yaw: 0.6, pitch: 0.36 }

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

export function useTreeView(canvas: Ref<HTMLCanvasElement | undefined>, state: () => TreeViewState, options: { onTap?: () => void } = {}) {
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const view = { ...START, spin: 0, frame: { y: 0.5, dist: 5 }, want: { y: 0.5, dist: 5 }, ready: false }
  let renderer: ReturnType<typeof createRenderer> = null
  let scene: ReturnType<typeof buildScene> | null = null
  let base: 'light' | 'dark' = 'light'
  let plan = planTree(state().seed)
  let queued = false
  let dragging = false
  /** Whether this browser can draw it (WebGL); false lets the caller show something else. */
  const supported = ref(true)

  function rebuild() {
    const el = canvas.value
    if (!el) return
    const { growth, todayMinutes } = state()
    base = behind(el)
    scene = buildScene(plan, growth, todayMinutes, PALETTES[base])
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
    view.spin = reduce ? 0 : -dx * 0.012
    if (e.pointerType === 'mouse') view.pitch = Math.min(0.75, Math.max(0.12, view.pitch + dy * 0.006))
    request()
  }
  function up(e: PointerEvent) {
    const tap = press != null && e.pointerId === press.id && !dragging && e.type === 'pointerup'
    press = null; dragging = false; request()
    if (tap) options.onTap?.()
  }
  function recentre() { Object.assign(view, START, { spin: 0 }); request() }
  function key(e: KeyboardEvent) {
    const turn = ({ ArrowLeft: [-0.3, 0], ArrowRight: [0.3, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] } as Record<string, [number, number]>)[e.key]
    if (e.key === 'Home') recentre()
    else if (turn) { view.yaw += turn[0]; view.pitch = Math.min(0.75, Math.max(0.12, view.pitch + turn[1])); request() }
    else return
    e.preventDefault()
  }

  // Redrawn when the growth or today's leaves change, the tree changes hands, or the theme changes (the colour behind).
  watch(() => { const s = state(); return `${s.growth}:${s.todayMinutes}` }, rebuild)
  watch(() => state().seed, (seed) => { plan = planTree(seed); rebuild() })

  let resize: ResizeObserver | null = null
  let scheme: MediaQueryList | null = null
  // A `.client` component renders its template after it mounts: the canvas is there one tick later (Nuxt docs).
  onMounted(async () => {
    await nextTick()
    renderer = canvas.value ? createRenderer(canvas.value) : null
    supported.value = renderer != null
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

  return { down, move, up, recentre, key, rebuild, supported }
}

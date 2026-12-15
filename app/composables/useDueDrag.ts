// Dragging a due task of «Vencen» onto the planning hours (plan-due-tasks). The gesture only: which day and slot are
// under the pointer, scrolling the hours near their visible edges, and when it ends. What a drop makes is the page's
// (`drop`). A press that does not move (4 px; on touch, released before the hold) stays a click and opens the task;
// Esc, or letting go anywhere but the hours seen, makes nothing.

export interface DueDragTask { id: string, title: string }

interface Gesture {
  task: DueDragTask
  el: HTMLElement
  pointerId: number
  touch: boolean
  x: number
  y: number
  /** The pointer has been well inside the hours: only then do their edges scroll (coming down from «Vencen» must not). */
  armed: boolean
  /** Since when the pointer is in an edge band, and when the hours last scrolled (rAF timestamps). */
  edgeSince: number
  lastFrame: number
  /** Esc was pressed: the drag is over, and the release that follows only has to not open the task. */
  cancelled: boolean
  timer?: ReturnType<typeof setTimeout>
}

const HOLD_MS = 350
const EDGE = 40 // px of the visible hours, top and bottom, where they scroll by themselves
const EDGE_DELAY = 250 // ms in the band before scrolling starts, so aiming at the first slot does not throw the hours
const SPEED = { min: 120, max: 720 } // px per second, deeper into the band is faster

export function useDueDrag(opts: {
  grid: Ref<HTMLElement | undefined>
  scroller: Ref<HTMLElement | undefined>
  /** The first day shown when there is one column (a phone, the day view). */
  focusDay: Ref<number>
  /** No new gesture while this is false (data still loading, a drop being saved). */
  canStart: () => boolean
  drop: (task: DueDragTask, day: number, start: number) => Promise<void>
}) {
  // What the page draws: the task in hand, and the day and slot it would land on (`day` null: nowhere).
  const state = reactive({ task: null as DueDragTask | null, active: false, saving: false, day: null as number | null, start: 0 })
  /** The copy that follows the pointer: moved here directly, so a pointer move does not render the page. */
  const ghost = ref<HTMLElement>()
  let g: Gesture | null = null
  let frame = 0
  let swallowClick = false

  const cols = () => Number(opts.grid.value ? getComputedStyle(opts.grid.value).getPropertyValue('--plan-cols') : 7) || 7
  const mine = (ev: PointerEvent) => g !== null && ev.pointerId === g.pointerId

  function onDown(ev: PointerEvent, task: DueDragTask) {
    if (ev.button !== 0 || g || state.saving || !opts.canStart()) return
    g = { task, el: ev.currentTarget as HTMLElement, pointerId: ev.pointerId, touch: ev.pointerType === 'touch', x: ev.clientX, y: ev.clientY, armed: false, edgeSince: 0, lastFrame: 0, cancelled: false }
    // Touch: the page keeps scrolling under a finger; the drag starts only after a short hold.
    if (g.touch) g.timer = setTimeout(begin, HOLD_MS)
    else capture()
    // Only while a chip is pressed: Esc cancels, and so does leaving the window (the release would never come).
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('blur', end)
  }
  function capture() {
    try { g?.el.setPointerCapture(g.pointerId) }
    catch { /* the pointer is already gone */ }
  }
  function begin() {
    if (!g) return
    capture()
    Object.assign(state, { task: g.task, active: true, day: null })
    document.documentElement.classList.add('due-dragging')
    opts.scroller.value?.addEventListener('scroll', aim)
    frame = requestAnimationFrame(edgeScroll)
  }
  /** The drag stops showing: no ghost, no draft, no scrolling. */
  function stop() {
    clearTimeout(g?.timer)
    cancelAnimationFrame(frame)
    opts.scroller.value?.removeEventListener('scroll', aim)
    document.documentElement.classList.remove('due-dragging')
    Object.assign(state, { active: false })
    if (!state.saving) Object.assign(state, { task: null, day: null })
  }
  /** The press is over. */
  function end() {
    stop()
    window.removeEventListener('keydown', onKey, true)
    window.removeEventListener('blur', end)
    g = null
  }

  /** The part of the hours that can be seen: not under the tab bar, the header or out of the window. */
  function visibleHours() {
    const sc = opts.scroller.value!
    const r = sc.getBoundingClientRect()
    const x = r.left + r.width / 2
    const seen = (y: number) => sc.contains(document.elementFromPoint(x, y))
    let top = Math.max(r.top, 0)
    let bottom = Math.min(r.bottom, innerHeight)
    while (bottom - top > 2 * EDGE && !seen(bottom - 1)) bottom -= 4
    while (bottom - top > 2 * EDGE && !seen(top + 1)) top += 4
    return { top, bottom }
  }
  /** The day column and slot under the pointer: only over the hours that can be seen (blocks included). */
  function aim() {
    if (!g || !state.active) return
    const grid = opts.grid.value
    const under = document.elementFromPoint(g.x, g.y)
    if (!grid || !under || !grid.contains(under)) return void (state.day = null)
    const gr = grid.getBoundingClientRect()
    const n = cols()
    state.day = columnAt(g.x - gr.left, gr.width, n, n === 1 ? opts.focusDay.value : 0)
    if (state.day !== null) state.start = slotAt(g.y - gr.top)
  }
  function place() {
    if (!g || !ghost.value) return
    Object.assign(ghost.value.style, { left: `${g.x}px`, top: `${g.y}px` })
    ghost.value.classList.toggle('touch', g.touch)
  }
  watch(ghost, place)

  function onMove(ev: PointerEvent) {
    if (!mine(ev) || g!.cancelled) return
    const d = g!
    if (!state.active) {
      const moved = Math.max(Math.abs(ev.clientX - d.x), Math.abs(ev.clientY - d.y))
      // Touch moving before the hold: the person is scrolling.
      if (d.touch) return moved > 8 ? end() : undefined
      if (moved <= 4) return
      begin()
    }
    Object.assign(d, { x: ev.clientX, y: ev.clientY })
    aim()
    place()
  }
  function edgeScroll(now: number) {
    const sc = opts.scroller.value
    if (!g || !state.active || !sc) return
    const band = visibleHours()
    const inside = g.y >= band.top && g.y < band.bottom
    if (inside && g.y >= band.top + EDGE && g.y < band.bottom - EDGE) g.armed = true
    const depth = !g.armed || !inside ? 0 : g.y < band.top + EDGE ? -(band.top + EDGE - g.y) : g.y >= band.bottom - EDGE ? g.y - (band.bottom - EDGE) : 0
    if (!depth) g.edgeSince = 0
    else if (!g.edgeSince) g.edgeSince = now
    else if (now - g.edgeSince >= EDGE_DELAY) {
      const speed = SPEED.min + (SPEED.max - SPEED.min) * Math.min(Math.abs(depth) / EDGE, 1)
      sc.scrollTop += Math.sign(depth) * speed * Math.min(now - (g.lastFrame || now), 50) / 1000
    }
    g.lastFrame = now
    frame = requestAnimationFrame(edgeScroll)
  }

  async function onUp(ev: PointerEvent) {
    if (!mine(ev)) return
    const d = g!
    const wasActive = state.active
    if (wasActive) {
      Object.assign(d, { x: ev.clientX, y: ev.clientY })
      aim() // where it is let go, also after a wheel scroll without a move
    }
    // A click or a tap opens the task; the click that follows a drag (or one cancelled with Esc) must not.
    if (wasActive || d.cancelled) blockClick()
    const target = wasActive && state.day !== null ? { task: d.task, day: state.day, start: state.start } : null
    if (!target) return end()
    state.saving = true // the draft stays where it was dropped until the block is there
    end()
    try { await opts.drop(target.task, target.day, target.start) }
    finally { Object.assign(state, { saving: false, task: null, day: null }) }
  }
  function onCancel(ev: PointerEvent) {
    if (mine(ev)) end()
  }
  /** The chip lost the pointer without a release (it left the page, the browser took the gesture): nothing is made. */
  function onLost(ev: PointerEvent) {
    if (mine(ev) && (state.active || g!.cancelled)) end()
  }
  function blockClick() {
    swallowClick = true
    setTimeout(() => (swallowClick = false))
  }
  /** On the chips' list, in the capture phase: the click after a drag never reaches the link («Planifica» is left alone). */
  function onClick(ev: MouseEvent) {
    if (!swallowClick || !(ev.target as Element).closest('.plan-due-drag')) return
    ev.preventDefault()
    ev.stopPropagation()
  }
  function onKey(ev: KeyboardEvent) {
    if (ev.key !== 'Escape' || !state.active) return
    ev.preventDefault()
    ev.stopPropagation()
    g!.cancelled = true
    stop()
  }
  /**
   * On the chip, always (`@touchmove`, which Vue adds non-passive): a finger that is dragging does not scroll the page.
   * Added only at the press, the browser had already decided the touch could not be held and took it for a scroll.
   */
  function holdPage(ev: TouchEvent) {
    if (state.active) ev.preventDefault()
  }
  onBeforeUnmount(end)

  return { state, ghost, onDown, onMove, onUp, onCancel, onLost, onClick, holdPage, cancel: end }
}

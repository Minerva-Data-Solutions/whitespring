// Dragging a due task of «Vencen» onto the planning hours (plan-due-tasks). The gesture only: which day and slot are
// under the pointer, scrolling the hours near their visible edges, and when it ends. What a drop makes is the page's
// (`drop`). A press that does not move (4 px; on touch, released before the hold) stays a click and opens the task;
// Esc, or letting go anywhere but the hours seen, makes nothing.

export type DueDragTask = { id: string, title: string }

type Press = {
  task: DueDragTask
  chip: HTMLElement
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
type Band = { top: number, bottom: number }

const HOLD_MS = 350
const EDGE = 40 // px of the visible hours, top and bottom, where they scroll by themselves
const EDGE_DELAY = 250 // ms in the band before scrolling starts, so aiming at the first slot does not throw the hours
const SPEED = { min: 120, max: 720 } // px per second, deeper into the band is faster

/** How far into an edge band the pointer is: negative at the top, positive at the bottom, 0 outside both. */
function edgeDepth(y: number, band: Band) {
  if (y < band.top || y >= band.bottom) return 0
  if (y < band.top + EDGE) return y - (band.top + EDGE)
  if (y >= band.bottom - EDGE) return y - (band.bottom - EDGE)
  return 0
}

export function useDueDrag(opts: {
  grid: Ref<HTMLElement | undefined>
  scroller: Ref<HTMLElement | undefined>
  /** The first day shown when there is one column (a phone, the day view). */
  focusDay: Ref<number>
  /** How many day columns the grid shows. */
  columns: () => number
  /** No new gesture while this is false (data still loading, another gesture on the grid). */
  canStart: () => boolean
  drop: (task: DueDragTask, day: number, start: number) => Promise<void>
}) {
  // What the page draws: the task in hand, and the day and slot it would land on (`day` null: nowhere). `pressed`
  // covers the whole press, the touch hold included, so the grid starts no gesture of its own meanwhile.
  const state = reactive({ task: null as DueDragTask | null, pressed: false, active: false, touch: false, saving: false, day: null as number | null, start: 0 })
  /** The copy that follows the pointer: moved here directly, so a pointer move does not render the page. */
  const ghost = ref<HTMLElement>()
  let press: Press | null = null
  let frame = 0
  let swallowClick = false

  const mine = (ev: PointerEvent): boolean => press !== null && ev.pointerId === press.pointerId

  function onDown(ev: PointerEvent, task: DueDragTask) {
    if (ev.button !== 0 || press || state.saving || !opts.canStart()) return
    const touch = ev.pointerType === 'touch'
    press = { task, chip: ev.currentTarget as HTMLElement, pointerId: ev.pointerId, touch, x: ev.clientX, y: ev.clientY, armed: false, edgeSince: 0, lastFrame: 0, cancelled: false }
    Object.assign(state, { pressed: true, touch })
    // Touch: the page keeps scrolling under a finger; the drag starts only after a short hold.
    if (touch) press.timer = setTimeout(begin, HOLD_MS)
    else capture()
    // On the window while pressed, in the capture phase, so the gesture goes on (and ends) even if the chip is
    // re-rendered or removed, or the release lands on something that stops it.
    // Esc cancels, and so does leaving the window (the release would never come).
    window.addEventListener('pointermove', onMove, true)
    window.addEventListener('pointerup', onUp, true)
    window.addEventListener('pointercancel', onCancel, true)
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('blur', end)
  }
  function capture() {
    try { press?.chip.setPointerCapture(press.pointerId) }
    catch { /* the pointer is already gone */ }
  }
  function begin() {
    if (!press) return
    if (!opts.canStart()) return end() // the data changed during the hold
    capture()
    Object.assign(state, { task: press.task, active: true, day: null })
    document.documentElement.classList.add('due-dragging')
    opts.scroller.value?.addEventListener('scroll', aim)
    frame = requestAnimationFrame(edgeScroll)
  }
  /** The drag stops showing: no ghost, no draft, no scrolling. */
  function stop() {
    clearTimeout(press?.timer)
    cancelAnimationFrame(frame)
    opts.scroller.value?.removeEventListener('scroll', aim)
    document.documentElement.classList.remove('due-dragging')
    state.active = false
    if (!state.saving) Object.assign(state, { task: null, day: null })
  }
  /** The press is over. */
  function end() {
    stop()
    window.removeEventListener('pointermove', onMove, true)
    window.removeEventListener('pointerup', onUp, true)
    window.removeEventListener('pointercancel', onCancel, true)
    window.removeEventListener('keydown', onKey, true)
    window.removeEventListener('blur', end)
    state.pressed = false
    press = null
  }

  /** The part of the hours that can be seen: not under the tab bar, the header or out of the window. */
  function visibleHours(): Band {
    const scroller = opts.scroller.value!
    const box = scroller.getBoundingClientRect()
    const x = box.left + box.width / 2
    const seen = (y: number) => scroller.contains(document.elementFromPoint(x, y))
    let top = Math.max(box.top, 0)
    let bottom = Math.min(box.bottom, innerHeight)
    while (bottom - top > 2 * EDGE && !seen(bottom - 1)) bottom -= 4
    while (bottom - top > 2 * EDGE && !seen(top + 1)) top += 4
    return { top, bottom }
  }
  /** The day column and slot under the pointer: only over the hours that can be seen (blocks included). */
  function aim() {
    const grid = opts.grid.value
    if (!press || !state.active || !grid) return
    const under = document.elementFromPoint(press.x, press.y)
    if (!under || !grid.contains(under)) {
      state.day = null
      return
    }
    const box = grid.getBoundingClientRect()
    const columns = opts.columns()
    state.day = columnAt(press.x - box.left, box.width, columns, columns === 1 ? opts.focusDay.value : 0)
    if (state.day !== null) state.start = slotAt(press.y - box.top)
  }
  /** Beside the pointer (above the finger), but always inside the window so the slot it shows stays readable. */
  function place() {
    const copy = ghost.value
    if (!press || !copy) return
    Object.assign(copy.style, { left: `${press.x}px`, top: `${press.y}px` })
    const box = copy.getBoundingClientRect()
    const dx = Math.min(0, innerWidth - 4 - box.right) || Math.max(0, 4 - box.left)
    const dy = Math.min(0, innerHeight - 4 - box.bottom) || Math.max(0, 4 - box.top)
    if (dx || dy) Object.assign(copy.style, { left: `${press.x + dx}px`, top: `${press.y + dy}px` })
  }
  watch(ghost, place)

  function onMove(ev: PointerEvent) {
    if (!press || !mine(ev) || press.cancelled) return
    if (!state.active) {
      const moved = Math.max(Math.abs(ev.clientX - press.x), Math.abs(ev.clientY - press.y))
      // Touch moving before the hold: the person is scrolling.
      if (press.touch) {
        if (moved > 8) end()
        return
      }
      if (moved <= 4) return
      begin()
      if (!press) return // it could not start (the data changed meanwhile)
    }
    Object.assign(press, { x: ev.clientX, y: ev.clientY })
    aim()
    place()
  }
  function edgeScroll(now: number) {
    const scroller = opts.scroller.value
    if (!press || !state.active || !scroller) return
    const band = visibleHours()
    if (press.y >= band.top + EDGE && press.y < band.bottom - EDGE) press.armed = true
    const depth = press.armed ? edgeDepth(press.y, band) : 0
    if (!depth) press.edgeSince = 0
    else if (!press.edgeSince) press.edgeSince = now
    else if (now - press.edgeSince >= EDGE_DELAY) {
      const speed = SPEED.min + (SPEED.max - SPEED.min) * Math.min(Math.abs(depth) / EDGE, 1)
      scroller.scrollTop += Math.sign(depth) * speed * Math.min(now - (press.lastFrame || now), 50) / 1000
    }
    press.lastFrame = now
    frame = requestAnimationFrame(edgeScroll)
  }

  async function onUp(ev: PointerEvent) {
    if (!press || !mine(ev)) return
    const wasActive = state.active
    if (wasActive) {
      Object.assign(press, { x: ev.clientX, y: ev.clientY })
      aim() // where it is let go, also after a wheel scroll without a move
    }
    // A click or a tap opens the task; the click that follows a drag (or one cancelled with Esc) must not.
    if (wasActive || press.cancelled) blockClick()
    const target = wasActive && state.day !== null ? { task: press.task, day: state.day, start: state.start } : null
    if (!target) return end()
    state.saving = true // the draft stays where it was dropped until the block is there
    end()
    try { await opts.drop(target.task, target.day, target.start) }
    finally { Object.assign(state, { saving: false, task: null, day: null }) }
  }
  function onCancel(ev: PointerEvent) {
    if (mine(ev)) end()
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
    if (ev.key !== 'Escape' || !press || !state.active) return
    ev.preventDefault()
    ev.stopPropagation()
    press.cancelled = true
    stop()
  }
  /**
   * On the chip, always (`@touchmove`, which Vue adds non-passive): a finger that is dragging does not scroll the page.
   * Added only at the press, the browser had already decided the touch could not be held and took it for a scroll.
   */
  function holdPage(ev: TouchEvent) {
    if (state.active) ev.preventDefault()
  }
  /** What was shown changed: the gesture ends, and a draft still being saved goes too (it belonged to that view). */
  function cancel() {
    end()
    Object.assign(state, { task: null, day: null })
  }
  onBeforeUnmount(end)

  return { state, ghost, onDown, onClick, holdPage, cancel }
}

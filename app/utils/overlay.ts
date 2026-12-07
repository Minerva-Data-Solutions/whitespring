// Where a small floating panel (a disclosure under its button) may go: inside the page's content column (never over
// the sidebar), below the sticky top bar and above the phone's tab bar and the safe area, measured each time from the
// real elements.
export interface OverlayRoom { left: number, right: number, top: number, bottom: number }

export function overlayRoom(from: Element | null, gap = 16): OverlayRoom {
  // What is visible: the visual viewport (pinch zoom, the phone's keyboard) inside the layout one.
  const vv = window.visualViewport
  const view = vv ? { left: vv.offsetLeft, top: vv.offsetTop, right: vv.offsetLeft + vv.width, bottom: vv.offsetTop + vv.height } : { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight }
  const main = from?.closest('main')?.getBoundingClientRect()
  const head = document.querySelector('header.sticky')?.getBoundingClientRect()
  const bar = [...document.querySelectorAll<HTMLElement>('nav.fixed.bottom-0')].map(n => n.getBoundingClientRect()).find(r => r.height > 0)
  return {
    left: Math.max(view.left + gap, main ? main.left + gap / 2 : 0),
    right: Math.min(view.right - gap, main ? main.right - gap / 2 : Infinity),
    top: Math.max(view.top, head && head.height > 0 ? head.bottom : 0) + gap / 2,
    bottom: Math.min(view.bottom, bar ? bar.top : Infinity) - gap / 2,
  }
}

/**
 * Left offset (from the anchor's own left) and width for a panel of up to `max` px: aligned to the anchor's right edge,
 * or to its left edge when that would cross the content column, and always inside it.
 */
export function overlayAlign(anchor: DOMRect, room: OverlayRoom, max: number): { left: number, width: number } {
  const width = Math.min(max, room.right - room.left)
  let left = anchor.right - width
  if (left < room.left) left = Math.max(room.left, anchor.left)
  if (left + width > room.right) left = room.right - width
  return { left: left - anchor.left, width }
}

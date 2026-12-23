import { requestIdleCallback } from '#app/compat/idle-callback'

/**
 * True once the page is on screen and the browser has a moment: for drawings (a chart, the tree) that take the thread
 * for a while and that nobody has to wait for. Their place is kept meanwhile.
 */
export function useAfterPaint() {
  const painted = ref(false)
  onMounted(() => { requestAnimationFrame(() => requestIdleCallback(() => { painted.value = true }, { timeout: 400 })) })
  return painted
}

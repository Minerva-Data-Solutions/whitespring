/**
 * What is done with a «cosa ben feta» takes its button away, and often the card (well-done, v0.49.0). Reads the page
 * again and leaves the focus on the card, on the one that took its place in the list or, with none left, on `title`.
 */
export async function keepCardFocus(id: string | undefined, readAgain: () => Promise<unknown>, title: () => HTMLElement | undefined) {
  const list = id ? document.querySelector(`[data-card="${id}"]`)?.closest('ul') : null
  const cards = () => (list?.isConnected ? [...list.querySelectorAll<HTMLElement>('[data-card]')] : [])
  const place = cards().findIndex(card => card.dataset.card === id)
  await readAgain()
  await nextTick()
  if (document.activeElement !== document.body) return
  const now = cards()
  ;(now.find(card => card.dataset.card === id) ?? now[Math.min(place, now.length - 1)] ?? title())?.focus()
}

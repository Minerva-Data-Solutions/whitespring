// What both chart drawings (`Chart*Plot.client.vue`, accounting-treasury OR-5a) share, in the browser only: the width
// they have (fewer ticks and shorter labels on a phone), no animation when the person asks for reduced motion, axis
// amounts in short form («12 mil €») and the tooltip, built as DOM text (names are people's text, never HTML).
export function useChartPlot(currency: () => string) {
  const { locale } = useI18n()
  const root = ref<HTMLElement | null>(null)
  const width = ref(0)
  /** The drawing's box height: its frame is in rem, so it grows with the reader's text size. */
  const boxHeight = ref(0)
  let observer: ResizeObserver | undefined
  // Watched, not read on mount: a client-only component mounts once before its own markup is on the page (hydration).
  watch(root, (el) => {
    observer?.disconnect()
    if (!el) return
    width.value = el.clientWidth
    boxHeight.value = el.clientHeight
    observer = new ResizeObserver(([entry]) => { width.value = Math.round(entry?.contentRect.width ?? 0); boxHeight.value = Math.round(entry?.contentRect.height ?? 0) })
    observer.observe(el)
  }, { flush: 'post' })
  onBeforeUnmount(() => observer?.disconnect())

  /** Unovis animates for 600 ms unless told 0. */
  const duration = import.meta.client && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : undefined

  // Two decimals at most, so a step of 250 reads «1,25 k€» and not a rounded «1,3 k€».
  const compact = computed(() => {
    try { return new Intl.NumberFormat(locale.value, { style: 'currency', currency: currency(), notation: 'compact', maximumFractionDigits: 2 }) }
    catch { return new Intl.NumberFormat(locale.value, { notation: 'compact', maximumFractionDigits: 2 }) }
  })
  const axisAmount = (v: number | Date) => compact.value.format(Number(v))

  /** A tooltip: a heading and its lines, as text nodes. */
  function tooltip(title: string, lines: string[]) {
    const box = document.createElement('div')
    box.className = 'chart-tooltip'
    const head = document.createElement('p')
    head.className = 'font-semibold'
    head.textContent = title
    box.append(head)
    for (const text of lines) {
      const line = document.createElement('p')
      line.className = 'num'
      line.textContent = text
      box.append(line)
    }
    return box
  }

  return { root, width, boxHeight, duration, axisAmount, tooltip }
}

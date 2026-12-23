/** Calls `redraw` once the page has other colours: the system went light or dark, or I picked another theme. */
export function useThemeChange(redraw: () => void) {
  const me = useMe()
  watch(() => me.value?.activeTheme?.id, () => nextTick(redraw))
  let system: MediaQueryList | null = null
  onMounted(() => {
    system = matchMedia('(prefers-color-scheme: dark)')
    system.addEventListener('change', redraw)
  })
  onBeforeUnmount(() => system?.removeEventListener('change', redraw))
}

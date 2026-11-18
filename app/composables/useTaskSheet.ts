// The task sheet (block-editor 05) lives in the URL: `?task=<id>` on whatever page you are on, so it can be shared,
// opened from a notification and closed with the browser's «back». Links to it are ordinary links (`sheetLink`).
export function useTaskSheet() {
  const route = useRoute()
  const router = useRouter()
  const taskId = computed(() => (typeof route.query.task === 'string' && route.query.task ? route.query.task : null))
  /** Where a task title links to: this page with the sheet open. */
  const sheetLink = (id: string) => ({ path: route.path, query: { ...route.query, task: id } })
  function close() {
    const { task: _task, ...rest } = route.query
    const without = router.resolve({ path: route.path, query: rest, hash: route.hash }).fullPath
    // Opened from this page: going back closes it and keeps history tidy. Opened from a shared link: just drop it.
    if (import.meta.client && window.history.state?.back === without) router.back()
    else router.replace({ query: rest, hash: route.hash })
  }
  return { taskId, sheetLink, close }
}

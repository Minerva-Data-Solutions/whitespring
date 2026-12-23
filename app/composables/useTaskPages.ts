import { joinPages, TASK_LIST_LIMIT } from '#shared/utils/task-list'
import type { ReadSpec } from '~/utils/read-memory'

type TaskQuery = Record<string, string | undefined>

/**
 * A task list read from GET /tasks/page (ui-review B4), TASK_LIST_LIMIT rows a page, in the server's order: the first
 * page, or every page with `all` (a project's list groups parents and subtasks and filters in place, so it needs them
 * all). `items` can be written (rows changed in place); `total` is the server's count of every match; `loadMore`
 * appends the next page; `refresh` reads again as many rows as are shown. New filters start again from the first page.
 *
 *   const { items, total, more, loadMore, refresh, error } = await useTaskPages('tasks', () => listQuery.value)
 */
export async function useTaskPages(key: string, query: () => TaskQuery, opts: { all?: boolean } = {}) {
  // Everything that needs the component (or Nuxt) is set up before the one `await`, at the end.
  const request = useRequestFetch()
  const toasts = useToasts()
  const readPage = (cursor?: string, filters: TaskQuery = query()) => request('/api/v1/tasks/page', { query: { ...filters, limit: TASK_LIST_LIMIT, cursor } })
  type Page = Awaited<ReturnType<typeof readPage>>
  // How many rows to read again on a refresh: one page, or what «Carrega'n més» has added.
  let shown = TASK_LIST_LIMIT
  watch(query, () => { shown = TASK_LIST_LIMIT }, { flush: 'sync' })

  async function readShown(filters: TaskQuery): Promise<Page> {
    const first = await readPage(undefined, filters)
    let items = first.items
    let next = first.nextCursor
    while (next && (opts.all || items.length < shown)) {
      const page = await readPage(next, filters)
      items = joinPages(items, page.items)
      next = page.nextCursor
    }
    return { items, total: first.total, nextCursor: next }
  }
  // Remembered like every other read (useRead.ts): the list is there at once when the person comes back to it.
  const spec = (): ReadSpec => ({ url: '/api/v1/tasks/page', query: JSON.parse(JSON.stringify(query())) as TaskQuery })
  const { getCachedData, read } = useReadMemory(s => readShown(s.query as TaskQuery), spec)
  // The filters are part of the key (as useFetch's): new ones read again even while hydrating, when the remembered
  // filters are restored, which a static key would answer from the server's payload.
  const asyncData = useAsyncData(() => `${key}:${JSON.stringify(query())}`, (_, { signal }) => read(spec(), signal) as Promise<Page>, { getCachedData })
  const { data, refresh, error, status } = asyncData

  type Row = Page['items'][number]
  const items = computed<Row[]>({
    get: () => data.value?.items ?? [],
    set: (rows) => { if (data.value) data.value = { ...data.value, items: rows } },
  })
  const total = computed(() => data.value?.total ?? 0)
  /** Rows the server has that are not shown yet (0 on the last page). */
  const more = computed(() => (data.value?.nextCursor ? Math.max(total.value - items.value.length, 1) : 0))
  const loadingMore = ref(false)
  /** The next page after the rows shown (a task that moved since the last read is not repeated). The rows not shown before, in order. */
  async function loadMore(): Promise<Row[]> {
    const page = data.value
    if (!page?.nextCursor || loadingMore.value) return []
    loadingMore.value = true
    try {
      const next = await readPage(page.nextCursor)
      if (data.value !== page) return [] // the filters changed or the list was read again meanwhile
      const have = new Set(page.items.map(x => x.id))
      const added = next.items.filter(x => !have.has(x.id))
      data.value = { items: joinPages(page.items, next.items), total: next.total, nextCursor: next.nextCursor }
      shown = data.value.items.length
      return added
    }
    catch (e) {
      toasts.error(e)
      return []
    }
    finally { loadingMore.value = false }
  }
  await asyncData
  return { items, total, more, loadMore, loadingMore, refresh, error, status }
}

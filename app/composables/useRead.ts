// How a page reads the API: Nuxt's `useFetch` with a memory (v0.46.0, utils/read-memory.ts). Opening a page again shows
// what it had at once and asks the server behind it. Everything else is Nuxt's: same arguments, same result, same
// rendering on the server. `nuxt.config.ts` names it as a keyed composable, so each call gets its own key.
import type { ReadPage, ReadSpec } from '~/utils/read-memory'

const memory = createReadMemory()

const pageOf = (r: { name?: unknown, path: string, params: Record<string, string | string[]> }): ReadPage => ({ name: String(r.name ?? r.path), path: r.path, params: Object.values(r.params).flat().filter(Boolean) })

/**
 * The remembering half, for `useFetch` and for the reads made with `useAsyncData` (useTaskPages): pass `getCachedData`
 * to the call and read through `read`. `spec` names what the server rendered, so coming back to the first page counts.
 */
export function useReadMemory(load: (spec: ReadSpec, signal?: AbortSignal) => Promise<unknown>, spec?: () => ReadSpec) {
  const page = pageOf(useRouter().currentRoute.value)
  const keys = new Set<string>()
  // The key of the read under way and whether the page has nothing yet, told by Nuxt right before each read.
  let key = ''
  let opening = true
  const arriving = new Set<string>()
  // Nuxt only forgets the data of closed pages by itself when `getCachedData` is its own.
  onScopeDispose(() => nextTick(() => {
    const app = useNuxtApp()
    for (const k of keys) if (!app._asyncData[k]?._init) { delete app._asyncData[k]; delete app.payload.data[k] }
  }))
  return {
    getCachedData<T>(k: string, app: ReturnType<typeof useNuxtApp>, ctx: { cause: string }): T | undefined {
      keys.add(k)
      key = k
      opening = ctx.cause === 'initial'
      if (!app.isHydrating) return undefined
      const rendered = app.payload.data[k]
      if (spec && rendered !== undefined) memory.seed(spec(), load, rendered, page)
      return rendered
    },
    async read(s: ReadSpec, signal?: AbortSignal): Promise<unknown> {
      const k = key
      if (arriving.delete(k)) {
        const newer = memory.latest(s)
        if (newer) return newer.value
      }
      const app = useNuxtApp()
      return memory.read(s, load, {
        page, opening, signal,
        onNewer: () => {
          if (!app._asyncData[k]?._init) return // the page was left meanwhile
          arriving.add(k)
          void app.runWithContext(() => refreshNuxtData(k))
        },
      })
    },
  }
}

/** Someone points at a link: what that page asked last time is asked now, so the press finds it ready. */
export const warmPage = (route: Parameters<typeof pageOf>[0]) => memory.warm(pageOf(route))
/** This person changed something on the server. */
export const forgetStaleReads = () => memory.wrote()
/** Another person may be next in this window. */
export const forgetAllReads = () => memory.clear()

type Options = { method?: unknown, body?: unknown, headers?: unknown, transform?: unknown, getCachedData?: unknown, $fetch?: unknown, query?: unknown } | undefined

/** The query as it travels: plain values, nothing undefined. */
const plain = (query: unknown) => JSON.parse(JSON.stringify(toValue(query as object | undefined) ?? {})) as Record<string, unknown>

export const useRead = ((request: unknown, arg1?: unknown, arg2?: string) => {
  const [opts, autoKey] = typeof arg1 === 'string' ? [undefined, arg1] : [arg1 as Options, arg2]
  const nuxtFetch = useFetch as unknown as (r: unknown, o: unknown, k?: string) => unknown
  // Only plain reads of the app's own API; anything with its own ways keeps them.
  if (import.meta.server || opts?.method || opts?.body || opts?.headers || opts?.getCachedData || opts?.$fetch || !String(toValue(request)).startsWith('/api/v1/')) return nuxtFetch(request, opts, autoKey)
  const load = (spec: ReadSpec, signal?: AbortSignal) => $fetch<unknown>(spec.url as string, { query: spec.query, signal }).catch((error: unknown) => { forgetIfSignedOut(error); throw error })
  const { getCachedData, read } = useReadMemory(load, opts?.transform ? undefined : () => ({ url: String(toValue(request)), query: plain(opts?.query) }))
  return nuxtFetch(request, {
    ...opts,
    getCachedData,
    $fetch: (url: string, o: { query?: unknown, signal?: AbortSignal }) => read({ url, query: plain(o.query) }, o.signal),
  }, autoKey)
}) as typeof useFetch

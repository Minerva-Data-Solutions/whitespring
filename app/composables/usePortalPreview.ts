// What the client's pages do differently inside the team's preview: they read one team endpoint instead of the client's,
// stored files come through the team's route, the reader is somebody who can come in, and nothing acts.
import type { PreviewView } from '~/utils/portal-preview'

export function usePreviewView(): PreviewView | undefined {
  const view = useRoute().query.preview
  return view === 'live' || view === 'draft' ? view : undefined
}

/** The part of the preview each of the client's reads stands for. */
const PARTS: Record<string, string> = { '': 'project', 'home': 'home', '/news': 'news', '/deliverables': 'deliverables', '/asks': 'asks', '/documents': 'documents', '/conversations': 'conversations' }
type Preview = Record<string, unknown> & {
  viewer: { name: string } | null, files: Record<string, string>
  thread?: { comments?: unknown, request?: unknown }
}
const useShown = () => useState<{ viewer: string | null, files: Record<string, string> }>('portal-preview', () => ({ viewer: null, files: {} }))

/** `useRead` for what the client's pages read. */
export const usePortalRead = ((url: string | (() => string), opts: Record<string, unknown> = {}) => {
  const view = usePreviewView()
  if (!view) return useRead(url as string, opts)
  const path = toValue(url)
  const projectId = String(useRoute().params.id)
  const shown = useShown()
  const thread = /^\/api\/v1\/portal\/(deliverables|requests)\/([^/]+)/.exec(path)
  const part = path.replace(`/api/v1/portal/projects/${projectId}`, '').replace('/api/v1/portal/', '')
  return useRead(`/api/v1/projects/${projectId}/portal/preview` as string, {
    ...opts,
    key: `portal-preview:${view}:${path}`,
    query: { view, open: thread ? `${thread[1] === 'requests' ? 'client_request' : 'deliverable'}:${thread[2]}` : undefined },
    transform: (preview: unknown) => {
      const p = preview as Preview
      shown.value = { viewer: p.viewer?.name ?? null, files: { ...shown.value.files, ...p.files } }
      return thread ? p.thread?.[thread[1] === 'requests' ? 'request' : 'comments'] : p[PARTS[part]!]
    },
  })
}) as typeof useRead

/** Where a version's or a document's file is read from. */
export function usePortalFile() {
  const preview = usePreviewView()
  const shown = useShown()
  return (of: 'deliverable-versions' | 'client-documents', id: string) =>
    (preview ? `/api/v1/files/${shown.value.files[id]}` : `/api/v1/portal/${of}/${id}/file`)
}

/** Who is reading: the signed-in client, or in the preview somebody who can come in (nobody: no name). */
export function usePortalReader() {
  const preview = usePreviewView()
  const me = useMe()
  const shown = useShown()
  // In the preview the name arrives with the page's data, after the server has drawn the header: filled in once mounted.
  const mounted = ref(false)
  onMounted(() => { mounted.value = true })
  return computed(() => (preview ? (mounted.value ? shown.value.viewer ?? undefined : undefined) : me.value?.name))
}

/**
 * The frame's side of the preview, set up by the portal's layout: walking between the project's pages works, reading a
 * file or a website works, and nothing else does (B26). Each page starts at its top and gives its place back (J8).
 */
export function usePreviewFrame(view: PreviewView) {
  const router = useRouter()
  const nuxt = useNuxtApp()
  const projectId = String(useRoute().params.id)
  const places = new Map<string, number>()
  const place = () => `${router.currentRoute.value.path}?${String(router.currentRoute.value.query.c ?? '')}`

  async function go(url: URL) {
    const to = { path: url.pathname, query: { c: url.searchParams.get('c') ?? undefined, preview: view } }
    places.set(place(), window.scrollY)
    const drawn = url.pathname === router.currentRoute.value.path ? undefined : new Promise<void>(resolve => nuxt.hooks.hookOnce('page:finish', () => resolve()))
    // Replaced, never pushed: the team's own «back» must not walk through the frame.
    await router.replace(to)
    await drawn
    await nextTick()
    requestAnimationFrame(() => window.scrollTo(0, places.get(place()) ?? 0))
  }
  const stop = (e: Event) => { e.preventDefault(); e.stopPropagation() }
  function click(e: MouseEvent) {
    const target = e.target as Element
    if (target.closest('[data-nav]')) return
    const link = target.closest('a')
    if (!link) {
      if (target.closest('button, input, select, textarea, label')) stop(e)
      return
    }
    const url = new URL(link.href, location.href)
    if (url.origin !== location.origin || url.pathname.startsWith('/api/v1/files/')) return
    stop(e)
    if (url.pathname.startsWith(`/portal/projects/${projectId}`)) void go(url)
  }
  const refresh = (e: MessageEvent) => {
    if (e.origin !== location.origin || e.data !== PREVIEW_REFRESH) return
    forgetAllReads()
    void refreshNuxtData()
  }
  const blocked = ['submit', 'beforeinput', 'drop'] as const
  onMounted(() => {
    document.addEventListener('click', click, true)
    for (const type of blocked) document.addEventListener(type, stop, true)
    window.addEventListener('message', refresh)
  })
  onBeforeUnmount(() => {
    document.removeEventListener('click', click, true)
    for (const type of blocked) document.removeEventListener(type, stop, true)
    window.removeEventListener('message', refresh)
  })
}

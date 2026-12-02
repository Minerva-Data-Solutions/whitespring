// What the invoice and quote screens share (accounting-invoicing OR-3, OR-5, OR-7, OR-8): the list with its cursor and
// «Nova factura» / «Nou pressupost», the PDF and the «last sent» line. Presentation only: everything comes from the API.

type DocumentKind = 'invoices' | 'quotes'

/**
 * A document list and its pickers: the first page follows `filters`; «Carrega'n més» appends the next one (`?cursor=`,
 * `nextCursor`). `create` makes a draft for `draft.clientId` (and the company, when there are several) and opens it.
 * `?clientId=` (the client page's links) shows that client's documents with the other filters cleared; the page
 * (`/accounting`) then takes it out of the address. `activeFilters` counts what is on besides the search (the two
 * dates count as one); `clearFilters(true)` clears the search too.
 */
export async function useDocumentList<T>(kind: DocumentKind, filters: Ref<Record<string, string>>) {
  const toasts = useToasts()
  const { t } = useI18n()
  const route = useRoute()
  const asked = typeof route.query.clientId === 'string' ? route.query.clientId : ''
  const cleared = (keepSearch: boolean) => Object.fromEntries(Object.keys(filters.value).map(k => [k, keepSearch && k === 'q' ? filters.value.q ?? '' : '']))
  const applyAsked = () => { if (asked) filters.value = { ...cleared(false), clientId: asked } }
  applyAsked()
  // After the stored filters come back (usePersistedRef restores them once mounted, and registered its hook first).
  onMounted(applyAsked)
  const activeFilters = computed(() => {
    const f = filters.value
    return Object.keys(f).filter(k => !['q', 'from', 'to'].includes(k) && f[k]).length + (f.from || f.to ? 1 : 0)
  })
  function clearFilters(all = false) { filters.value = cleared(!all) }
  const url = `/api/v1/${kind}`
  // Nothing is awaited until the end: the watcher below must belong to the calling component.
  const entitiesReq = useFetch<{ id: string, name: string, active: boolean }[]>('/api/v1/legal-entities', { default: () => [] })
  const { data: entities } = entitiesReq
  const activeEntities = computed(() => entities.value.filter(e => e.active))

  const query = computed(() => Object.fromEntries(Object.entries(filters.value).map(([k, v]) => [k, String(v ?? '').trim()]).filter(([, v]) => v)))
  const pageReq = useFetch<{ items: T[], nextCursor: string | null }>(url, { query, default: () => ({ items: [], nextCursor: null }) })
  const { data: page, error, status, refresh } = pageReq
  const more = ref([]) as Ref<T[]>
  const cursor = ref<string | null>(null)
  watch(page, (p) => { more.value = []; cursor.value = p.nextCursor }, { immediate: true })
  const items = computed(() => [...page.value.items, ...more.value])
  const loadingMore = ref(false)
  async function loadMore() {
    if (!cursor.value) return
    loadingMore.value = true
    try {
      const next = await $fetch<{ items: T[], nextCursor: string | null }>(url as string, { query: { ...query.value, cursor: cursor.value } })
      more.value.push(...next.items)
      cursor.value = next.nextCursor
    }
    catch (e) { toasts.error(e) }
    finally { loadingMore.value = false }
  }

  const draft = reactive({ clientId: '', legalEntityId: '' })
  const clientError = ref('')
  watch(() => draft.clientId, () => { clientError.value = '' })
  const creating = ref(false)
  async function create() {
    if (!draft.clientId) {
      clientError.value = t('accounting.clientPicker.required')
      return
    }
    creating.value = true
    try {
      const doc = await $fetch<{ id: string }>(url as string, {
        method: 'POST', headers: { 'Idempotency-Key': newKey() },
        body: { clientId: draft.clientId, ...(activeEntities.value.length > 1 ? { legalEntityId: draft.legalEntityId } : {}) },
      })
      await navigateTo(`/accounting/${kind}/${doc.id}`)
    }
    catch (e) { toasts.error(e) }
    finally { creating.value = false }
  }

  await Promise.all([entitiesReq, pageReq])
  return { entities, activeEntities, query, error, status, refresh, items, cursor, loadingMore, loadMore, draft, clientError, creating, create, activeFilters, clearFilters }
}

/**
 * A draft's «Desa» (PATCH with the version it was read at) and «Esborra» (after confirming; then back to the list).
 * `save` resolves true when saved; a refusal stays in `saveError` (code and message) for the editor to show next to
 * the field it is about, not only as a toast. `gone` is set once the draft is deleted (leaving no longer asks).
 */
export function useDraftActions<D extends { id: string, version: number }>(kind: DocumentKind, doc: Ref<D | undefined>) {
  const { t } = useI18n()
  const toasts = useToasts()
  const message = useErrorMessage()
  const { confirm } = useConfirm()
  const saving = ref(false)
  const saveError = ref<{ code: string, message: string } | null>(null)
  const gone = ref(false)
  async function save(body: Record<string, unknown>) {
    if (!doc.value) return false
    saving.value = true
    saveError.value = null
    try {
      doc.value = await $fetch<unknown>(`/api/v1/${kind}/${doc.value.id}` as string, { method: 'PATCH', body: { ...body, version: doc.value.version } }) as D
      toasts.success(t('common.saved'))
      return true
    }
    catch (e) {
      saveError.value = { code: errorCode(e), message: message(e) }
      return false
    }
    finally { saving.value = false }
  }
  async function remove() {
    if (!doc.value) return
    if (!await confirm({ title: t(`accounting.${kind}.deleteTitle`), text: t(`accounting.${kind}.deleteText`), confirmLabel: t(`accounting.${kind}.delete`), danger: true })) return
    try {
      await $fetch(`/api/v1/${kind}/${doc.value.id}` as string, { method: 'DELETE', query: { version: doc.value.version } })
      gone.value = true
      toasts.success(t(`accounting.${kind}.deleted`))
      await navigateTo('/accounting')
    }
    catch (e) { toasts.error(e) }
  }
  return { saving, saveError, gone, save, remove }
}

/**
 * The document's PDF, fetched with the session, then shown («Vista prèvia», in a tab opened before the request so the
 * browser still counts it as the person's click) or saved from a blob (the response itself is a sandboxed attachment).
 */
export function useDocumentPdf(url: () => string) {
  const { t } = useI18n()
  const toasts = useToasts()
  const pdfBusy = ref(false)
  async function pdf(mode: 'preview' | 'download') {
    const win = mode === 'preview' ? window.open('', '_blank') : null
    pdfBusy.value = true
    try {
      const res = await fetch(url(), { credentials: 'same-origin' })
      if (!res.ok) throw { statusCode: res.status, data: await res.json().catch(() => ({})) }
      const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? 'document.pdf'
      const blob = URL.createObjectURL(new Blob([await res.blob()], { type: 'application/pdf' }))
      if (win) win.location.href = blob
      else {
        if (mode === 'preview') toasts.warning(t('accounting.pdf.popupBlocked'))
        const a = document.createElement('a')
        a.href = blob
        a.download = name
        a.click()
      }
      setTimeout(() => URL.revokeObjectURL(blob), 60_000)
    }
    catch (e) {
      win?.close()
      toasts.error(e)
    }
    finally { pdfBusy.value = false }
  }
  return { pdfBusy, pdf }
}

interface Sent { sentAt: string | null, sentTo: string[] | null, sentVia: 'email' | 'manual' | null }

/** «Enviada el … a …»: the document's last sending, in the wording of `prefix` (an invoice is feminine, a quote not). */
export function useSentLine(doc: () => Sent | null | undefined, prefix: 'accounting.send' | 'accounting.quotes') {
  const { t } = useI18n()
  const { when } = useFormat()
  return computed(() => {
    const d = doc()
    if (!d?.sentAt) return t(`${prefix}.notSent`)
    const to = (d.sentTo ?? []).join(', ')
    if (d.sentVia === 'email') return t(`${prefix}.sentEmail`, { when: when(d.sentAt), to })
    return to ? t(`${prefix}.sentManualTo`, { when: when(d.sentAt), to }) : t(`${prefix}.sentManual`, { when: when(d.sentAt) })
  })
}

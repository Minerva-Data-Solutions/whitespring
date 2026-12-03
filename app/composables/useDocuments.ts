// What the invoice and quote screens share (accounting-invoicing OR-3, OR-5, OR-7, OR-8): the list with its cursor and
// «Nova factura» / «Nou pressupost», the PDF and the «last sent» line. Presentation only: everything comes from the API.

type DocumentKind = 'invoices' | 'quotes'

/**
 * A document list and its pickers: the first page follows `filters`; «Carrega'n més» appends the next one (`?cursor=`,
 * `nextCursor`). `create` makes a draft for `draft.clientId` (and the company, when there are several) and opens it.
 * `?clientId=` (the client page's links), or any other filter of the list (the accounting home's links: `paymentStatus`,
 * `legalEntityId`, `from`, `to`…), shows those documents with the other filters cleared; the page (`/accounting/sales`,
 * `usePageTab`) then takes them out of the address. `linked` says a link asked for filters (the list opens «Filtres»). `activeFilters` counts what is on besides the search (the two
 * dates count as one); `clearFilters(true)` clears the search too.
 */
export async function useDocumentList<T>(kind: DocumentKind, filters: Ref<Record<string, string>>) {
  const toasts = useToasts()
  const { t } = useI18n()
  const route = useRoute()
  // Any filter of the list given in the address (`clientId`, and the accounting home's `paymentStatus`, `legalEntityId`,
  // `from`, `to`…): shown with the other filters cleared.
  const asked = Object.fromEntries(Object.keys(filters.value).map(k => [k, route.query[k]]).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1] !== ''))
  const cleared = (keepSearch: boolean) => Object.fromEntries(Object.keys(filters.value).map(k => [k, keepSearch && k === 'q' ? filters.value.q ?? '' : '']))
  const applyAsked = () => { if (Object.keys(asked).length) filters.value = { ...cleared(false), ...asked } }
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
  // Each query (filters) is a generation: a «Carrega'n més» answer for an older one is dropped, never appended.
  let generation = 0
  watch(query, () => { generation++ })
  watch(page, (p) => { more.value = []; cursor.value = p.nextCursor }, { immediate: true })
  const items = computed(() => [...page.value.items, ...more.value])
  const loadingMore = ref(false)
  async function loadMore() {
    if (!cursor.value) return
    const mine = generation
    loadingMore.value = true
    try {
      const next = await $fetch<{ items: T[], nextCursor: string | null }>(url as string, { query: { ...query.value, cursor: cursor.value } })
      if (mine !== generation) return
      more.value.push(...next.items)
      cursor.value = next.nextCursor
    }
    catch (e) { if (mine === generation) toasts.error(e) }
    finally { if (mine === generation) loadingMore.value = false }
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
  return { entities, activeEntities, query, error, status, refresh, items, cursor, loadingMore, loadMore, draft, clientError, creating, create, activeFilters, clearFilters, linked: Object.keys(asked).some(k => k !== 'q' && k !== 'clientId') }
}

/**
 * A draft's «Desa» (PATCH with the version it was read at) and «Esborra» (after confirming; then back to the list).
 * `save` resolves true when saved; a refusal stays in `saveError` (code and message) for the editor to show next to
 * the field it is about, not only as a toast. `gone` is set once the draft is deleted (leaving no longer asks).
 *
 * `409 stale` (someone — a person or an agent — saved it meanwhile): the current version is read and handed to the editor
 * in `saveError.current`, without replacing the document, so the editor can compare base, theirs and its own edits and
 * ask about the fields both changed. It hands the current version back (`rebase`) once that is settled. Only what the
 * server confirms is said: a read that answers with a document that is no longer a draft (issued, sent) or a 404
 * (deleted) is `stale_gone`; a read that fails (the network, the server) is `stale_unread`, and `recover` reads it again
 * — the edits stay as they are either way.
 */
export function useDraftActions<D extends { id: string, version: number, status: string }>(kind: DocumentKind, doc: Ref<D | undefined>) {
  const { t } = useI18n()
  const toasts = useToasts()
  const message = useErrorMessage()
  const { confirm } = useConfirm()
  const saving = ref(false)
  const recovering = ref(false)
  const saveError = shallowRef<{ code: string, message: string, current?: D } | null>(null)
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
      const code = errorCode(e)
      if (code === 'stale') await recover()
      else saveError.value = { code, message: message(e) }
      return false
    }
    finally { saving.value = false }
  }
  /** After a `409 stale`: reads the current version and says what it is (see above). Nothing local changes. */
  async function recover() {
    if (!doc.value) return
    recovering.value = true
    try {
      const current = await $fetch<unknown>(`/api/v1/${kind}/${doc.value.id}` as string) as D
      saveError.value = current.status === 'draft'
        ? { code: 'stale', message: t('accounting.conflict.title'), current }
        : { code: 'stale_gone', message: t(`accounting.conflict.gone.${kind}.changed`) }
    }
    catch (e) {
      const deleted = errorCode(e) === 'not_found' || (e as { statusCode?: number })?.statusCode === 404
      saveError.value = deleted
        ? { code: 'stale_gone', message: t(`accounting.conflict.gone.${kind}.deleted`) }
        : { code: 'stale_unread', message: t('accounting.conflict.unread') }
    }
    finally { recovering.value = false }
  }
  /** The editor settled a conflict: the document is the current version from now on (its edits stay unsaved). */
  function rebase(current: D) {
    doc.value = current
  }
  async function remove() {
    if (!doc.value) return
    if (!await confirm({ title: t(`accounting.${kind}.deleteTitle`), text: t(`accounting.${kind}.deleteText`), confirmLabel: t(`accounting.${kind}.delete`), danger: true })) return
    try {
      await $fetch(`/api/v1/${kind}/${doc.value.id}` as string, { method: 'DELETE', query: { version: doc.value.version } })
      gone.value = true
      toasts.success(t(`accounting.${kind}.deleted`))
      await navigateTo(`/accounting/sales?tab=${kind}`)
    }
    catch (e) { toasts.error(e) }
  }
  return { saving, recovering, saveError, gone, save, recover, rebase, remove }
}

/**
 * Asks before leaving while `dirty()` is true: in-app navigation (another page, or another document on the same page)
 * and closing or reloading the tab. One guard per page, fed by every block that edits (the draft editor, the billing
 * plan), so the question comes once whichever of them has unsaved changes.
 */
export function useLeaveGuard(dirty: () => boolean) {
  const { t } = useI18n()
  const { confirm } = useConfirm()
  async function mayLeave() {
    if (!dirty()) return true
    return confirm({ title: t('accounting.document.leaveTitle'), text: t('accounting.document.leaveText'), confirmLabel: t('accounting.document.leave'), danger: true })
  }
  onBeforeRouteLeave(mayLeave)
  onBeforeRouteUpdate(mayLeave)
  function beforeUnload(e: BeforeUnloadEvent) {
    if (!dirty()) return
    e.preventDefault()
    e.returnValue = ''
  }
  onMounted(() => window.addEventListener('beforeunload', beforeUnload))
  onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload))
}

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const FROM = {
  client: new RegExp(`^/clients/(${UUID})$`),
  quote: new RegExp(`^/accounting/quotes/(${UUID})$`),
  invoice: new RegExp(`^/accounting/invoices/(${UUID})$`),
}
const MONTH_CLOSE = '/finance?tab=close'

/** A link to a document that remembers where it was opened from (`?from=`, an internal path; see `useDocumentBack`). */
export function docLink(path: string, from: string) {
  return `${path}?from=${encodeURIComponent(from)}`
}

interface BackDoc { client: { id: string, name: string }, quote?: { id: string, number: string | null } | null, rectifies?: { id: string, number: string | null } | null, creditNotes?: { id: string, number: string | null }[] }

/**
 * The document page's way back. `?from=` is honoured only when it is one of the places that open documents — the
 * client's page, a quote, an invoice, the month close — and is named after it («Torna a les factures de …», «Torna al
 * pressupost P-…»); anything else is ignored. Without it, the list of that kind of document (`/accounting/sales?tab=…`).
 */
export function useDocumentBack(kind: DocumentKind, doc: () => BackDoc | null | undefined) {
  const { t } = useI18n()
  const route = useRoute()
  return computed(() => {
    const from = typeof route.query.from === 'string' ? route.query.from : ''
    const d = doc()
    let m = FROM.client.exec(from)
    if (m) {
      // A long name is shortened: the way back stays one line on a phone.
      const full = d && d.client.id === m[1] ? d.client.name : null
      const name = full && full.length > 32 ? `${full.slice(0, 30).trimEnd()}…` : full
      return { to: `${from}#client-accounting`, label: name ? t(`accounting.back.client.${kind}`, { name }) : t('accounting.back.clientPage') }
    }
    m = FROM.quote.exec(from)
    if (m) {
      const number = d?.quote && d.quote.id === m[1] ? d.quote.number : null
      return { to: from, label: number ? t('accounting.back.quoteNumber', { number }) : t('accounting.back.quote') }
    }
    m = FROM.invoice.exec(from)
    if (m) {
      const id = m[1]
      const credit = d?.creditNotes?.find(c => c.id === id)
      const number = d?.rectifies && d.rectifies.id === id ? d.rectifies.number : credit?.number ?? null
      if (credit) return { to: from, label: number ? t('accounting.back.creditNoteNumber', { number }) : t('accounting.back.creditNote') }
      return { to: from, label: number ? t('accounting.back.invoiceNumber', { number }) : t('accounting.back.invoice') }
    }
    if (from === MONTH_CLOSE) return { to: from, label: t('accounting.back.monthClose') }
    return { to: `/accounting/sales?tab=${kind}`, label: t(`accounting.back.list.${kind}`) }
  })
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

/**
 * A list row's summary, under the client: what it comes from (already in words) and its first line's concept as the
 * server cut it, with how many more lines there are («Disseny web i 2 línies més»); «Sense línies» when it has none.
 */
export function useRowSummary() {
  const { t } = useI18n()
  return (d: { firstLine: string | null, lineCount: number }, origin: string[] = []) => [
    ...origin,
    d.firstLine ? (d.lineCount > 1 ? t('accounting.list.firstLineMore', { line: d.firstLine, n: d.lineCount - 1 }, d.lineCount - 1) : d.firstLine) : t('accounting.list.noLines'),
  ].filter(Boolean).join(' · ')
}

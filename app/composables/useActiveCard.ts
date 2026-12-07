// The active card of a board (keyboard-first OR-8, decision 04): `useActiveRow`'s two-dimensional sibling, for the task
// board. No selection (the spec asks none on the board): one active card, moved with the arrows.
//
//   const board = ref<HTMLElement>()                       // holds the cards (marked with `cardProps`)
//   const cards = useActiveCard({ columns: () => cols, container: board, open: id => openSheet(id), show: key => … })
//   <div ref="board" v-on="cards.containerEvents"> … <article v-for="c in col.tasks" v-bind="cards.cardProps(c.id)"> …
//
// - The cards are one Tab stop (roving tabindex): the active card — or the first, while none is — is the only card with
//   tabindex 0 and it has the real focus. The links and buttons inside the other cards leave the Tab order (they are
//   still clicked and read as usual); the entry card's own stay in it, so Tab from the card reaches its controls.
// - Keys (registered in `useShortcuts`, scope `list`, with the `?` help's names): ↑↓ within the column (also from
//   nowhere — the page's body — or from a column's heading, to enter it), ←→ to the next column that has cards, landing
//   on the same index or the nearest one, Home/End the first and last card of the column, Enter opens (`open`).
// - `columns` lists every column that can be walked, in order, with the ids of its cards, also those a phone does not
//   render now (one status at a time): `show` makes a column's cards rendered (the phone's status select) before the
//   focus goes there. Columns without cards are skipped.
// - The active card survives reloads by id, also when it moves to another column (a status change): if it had the focus,
//   it keeps it. If it went away, the card now at its place in its column takes over.
// - `engaged()`: the focus is on the board — what decides whether letters act on the active card.

/** `shown: false`: its cards are not rendered now (a phone shows one status at a time). */
export interface BoardColumnIds { key: string, ids: readonly string[], shown?: boolean }
export interface ActiveCardOptions {
  columns: MaybeRefOrGetter<readonly BoardColumnIds[]>
  container: Ref<HTMLElement | null | undefined>
  open?: (id: string) => void
  /** Make a column's cards rendered before the focus moves there (default: they always are). */
  show?: (key: string) => unknown
  /** Whether the board is on screen and should answer keys (default: while the container is mounted). */
  enabled?: () => boolean
}

const CARD = '[data-card-id]'
const FOCUSABLE = 'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable="true"]'
/** Where arrow keys belong to something else: a card's open «Mou…» menu. */
const OWN_KEYS = '[role="menu"], [data-board-menu]'

export function useActiveCard(opts: ActiveCardOptions) {
  const { t } = useI18n()
  const { register } = useShortcuts()
  const columns = computed(() => toValue(opts.columns).filter(c => c.ids.length > 0))
  const activeId = ref<string | null>(null)
  let lastPlace = { column: 0, index: 0 }

  const where = (id: string | null) => {
    if (!id) return null
    for (const [column, c] of columns.value.entries()) {
      const index = c.ids.indexOf(id)
      if (index >= 0) return { column, index }
    }
    return null
  }
  const activeColumn = computed(() => columns.value[where(activeId.value)?.column ?? -1]?.key ?? null)
  const visible = () => columns.value.filter(c => c.shown !== false)
  /** The card Tab lands on: the active one while it is rendered, else the first card of the first column rendered. */
  const entryId = computed(() => {
    const at = where(activeId.value)
    return (at && columns.value[at.column]!.shown !== false ? activeId.value : null) ?? visible()[0]?.ids[0] ?? null
  })
  const enabled = () => !!opts.container.value && (opts.enabled?.() ?? true)
  const ready = () => enabled() && columns.value.length > 0

  const cardEl = (id: string) => opts.container.value?.querySelector<HTMLElement>(`${CARD}[data-card-id="${CSS.escape(id)}"]`) ?? null
  const engaged = () => import.meta.client && !!opts.container.value?.contains(document.activeElement)
  const onBody = () => import.meta.client && (!document.activeElement || document.activeElement === document.body)
  const inOwnKeys = () => import.meta.client && !!document.activeElement?.closest(OWN_KEYS)

  async function focusCard(id: string) {
    const col = columns.value[where(id)?.column ?? -1]
    if (col) await opts.show?.(col.key)
    await nextTick()
    const el = cardEl(id)
    el?.focus()
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  function setActive(id: string | null, focus = true) {
    activeId.value = id
    if (focus && id) void focusCard(id)
  }
  const focusActive = () => { if (activeId.value) void focusCard(activeId.value) }

  /** The column the focus is in when it is not on a card (its heading): ↑↓ enter it there. */
  function focusedColumn() {
    const key = import.meta.client ? document.activeElement?.closest<HTMLElement>('[data-column]')?.dataset.column : undefined
    return key ? columns.value.findIndex(c => c.key === key) : -1
  }
  function vertical(delta: 1 | -1) {
    const at = where(activeId.value)
    if (at && document.activeElement?.closest(CARD)) {
      const ids = columns.value[at.column]!.ids
      return setActive(ids[Math.min(ids.length - 1, Math.max(0, at.index + delta))]!)
    }
    // Entering: the column whose heading has the focus, else the active card, else the first card.
    const c = focusedColumn()
    if (c < 0 && at) return setActive(activeId.value)
    const col = columns.value[Math.max(0, c)] ?? visible()[0]
    const id = col?.ids[delta > 0 ? 0 : col.ids.length - 1]
    if (id) setActive(id)
  }
  function horizontal(delta: 1 | -1) {
    const at = where(activeId.value)
    if (!at) return vertical(1)
    const col = columns.value[at.column + delta]
    if (!col) return
    setActive(col.ids[Math.min(at.index, col.ids.length - 1)]!)
  }
  function edge(which: 'first' | 'last') {
    const at = where(activeId.value)
    const ids = at ? columns.value[at.column]!.ids : columns.value[0]?.ids
    const id = which === 'first' ? ids?.[0] : ids?.at(-1)
    if (id) setActive(id)
  }

  // Reloads: the active card is kept by id, wherever it is now. If its element had the focus and is a new one (it moved
  // to another column), the focus follows it; if it went away, the card at its place takes over.
  let hadFocus = false
  watch(columns, () => {
    hadFocus = !!activeId.value && !!cardEl(activeId.value)?.contains(document.activeElement)
  }, { flush: 'pre' })
  watch(columns, (list) => {
    const id = activeId.value
    if (!id) return
    if (!where(id)) {
      const col = list[Math.min(lastPlace.column, list.length - 1)]
      activeId.value = col?.ids[Math.min(lastPlace.index, col.ids.length - 1)] ?? null
    }
    if (hadFocus && activeId.value && (onBody() || !cardEl(activeId.value)?.contains(document.activeElement))) focusActive()
    hadFocus = false
  }, { flush: 'post' })
  watch(activeId, (id) => {
    const at = where(id)
    if (at) lastPlace = at
  })

  // One Tab stop: the controls of every card but the entry one leave the Tab order (and come back when it is).
  function syncTabStops() {
    const root = opts.container.value
    if (!root) return
    for (const card of root.querySelectorAll<HTMLElement>(CARD)) {
      const entry = card.dataset.cardId === entryId.value
      for (const el of card.querySelectorAll<HTMLElement>(FOCUSABLE)) {
        if (entry) {
          if (el.dataset.rovingTabindex === undefined) continue
          const was = el.dataset.rovingTabindex
          if (was) el.setAttribute('tabindex', was)
          else el.removeAttribute('tabindex')
          delete el.dataset.rovingTabindex
        }
        else if (el.dataset.rovingTabindex === undefined && el.tabIndex >= 0) {
          el.dataset.rovingTabindex = el.getAttribute('tabindex') ?? ''
          el.tabIndex = -1
        }
      }
    }
  }
  let observer: MutationObserver | null = null
  let queued = false
  const queueSync = () => {
    if (queued) return
    queued = true
    queueMicrotask(() => { queued = false; syncTabStops() })
  }
  watch(() => opts.container.value, (el) => {
    observer?.disconnect()
    observer = null
    if (!el || import.meta.server) return
    observer = new MutationObserver(queueSync)
    observer.observe(el, { childList: true, subtree: true })
    queueSync()
  }, { immediate: true, flush: 'post' })
  watch(entryId, () => nextTick(queueSync))
  onBeforeUnmount(() => observer?.disconnect())

  const containerEvents = {
    focusin(e: FocusEvent) {
      const id = (e.target as HTMLElement | null)?.closest<HTMLElement>(CARD)?.dataset.cardId
      if (id && id !== activeId.value) activeId.value = id
    },
  }
  const cardProps = (id: string) => ({
    'data-card-id': id,
    'tabindex': id === entryId.value ? 0 : -1,
  })

  // The names, groups and labels are the `?` help's (KeyboardShortcuts.vue lists the same rows on every page).
  const when = () => ready() && engaged() && !inOwnKeys()
  register([
    {
      name: 'board.move', keys: ['arrowup', 'arrowdown', 'arrowleft', 'arrowright'], scope: 'list', group: 'lists', get label() { return t('shortcuts.boardMove') },
      when: () => ready() && !inOwnKeys() && (engaged() || onBody()),
      run: (e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          if (!engaged()) return vertical(1)
          return horizontal(e.key === 'ArrowLeft' ? -1 : 1)
        }
        return vertical(e.key === 'ArrowUp' ? -1 : 1)
      },
    },
    { name: 'list.ends', keys: ['home', 'end'], scope: 'list', group: 'lists', get label() { return t('shortcuts.listEnds') }, when, run: e => edge(e.key === 'End' ? 'last' : 'first') },
    ...(opts.open
      ? [{ name: 'list.open', keys: ['enter'], scope: 'list' as const, group: 'lists' as const, get label() { return t('shortcuts.listOpen') }, when: () => when() && !!document.activeElement?.closest(CARD) && !!activeId.value, run: () => opts.open!(activeId.value!) }]
      : []),
  ])

  return { activeId, activeColumn, engaged, setActive, focusActive, containerEvents, cardProps }
}

// The active row of a list, and its selection (keyboard-first OR-4, decision 04): generic, for Tasks and later the
// project's task list, Today's tasks and the board (OR-7, OR-8).
//
//   const list = ref<HTMLElement>()                       // holds the rows and what belongs to the list (its selection bar)
//   const rows = useActiveRow({ items: () => data.value ?? [], container: list, open: task => openSheet(task.id) })
//   <div ref="list" v-on="rows.containerEvents">
//     <table v-bind="rows.gridProps"> … <tr v-for="x in data" :key="x.id" v-bind="rows.rowProps(x)"> …
//
// - The list is one Tab stop (roving tabindex): the active row — or the first, while none is — is the only row with
//   tabindex 0 and it has the real focus. The links and buttons inside the other rows leave the Tab order (they are
//   still clicked and read as usual); the entry row's own stay in it, so Tab from the row reaches its controls.
// - The APG grid pattern with row focus: `role="grid"` and `aria-multiselectable` on the table, `aria-selected` on each
//   row for the selection (X, Maj+↑↓, ⌘A, Esc); the focus is the active row. Selected rows should also show it without
//   colour (the caller draws a mark).
// - Keys (registered in `useShortcuts`, scope `list`, so they are in the `?` help): ↓/J and ↑/K move (from the list,
//   or from nowhere — the page's body — to enter it), Home/End, Enter opens (`open`), X toggles, Maj+↓/↑ extends from an
//   anchor, ⌘A/Ctrl+A selects all the visible rows (only with the focus in the list), Esc empties the selection.
// - The active row survives reloads by id; if it went away, the row now at its place takes over (and the focus, if it
//   had it). Selected ids that are no longer listed drop out.
// - `engaged()`: the focus is in the list (its rows or its bar) — what decides whether letters act on it.
// - With a mouse: ⌘/Ctrl+click on a row (not on a link or a button) toggles it, Maj+click selects up to it.
import type { Shortcut } from '~/utils/shortcuts'

export interface ActiveRowOptions<T extends { id: string }> {
  /** The rows, in the order shown. */
  items: MaybeRefOrGetter<readonly T[]>
  /** The element that holds the rows (marked with `rowProps`) and anything that belongs to the list. */
  container: Ref<HTMLElement | null | undefined>
  /** Enter on the active row. */
  open?: (item: T) => void
  /** X, Maj+↑↓, ⌘A and Esc (default true). */
  multiselect?: boolean
  /** Whether the list is on screen and should answer keys (default: while the container is mounted). */
  enabled?: () => boolean
  /** Register the keys (default true). */
  keys?: boolean
}

const ROW = '[data-row-id]'
const FOCUSABLE = 'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable="true"]'
const INTERACTIVE = 'a[href], button, input, select, textarea, summary, label, [role="button"], [contenteditable="true"]'

export function useActiveRow<T extends { id: string }>(opts: ActiveRowOptions<T>) {
  const { t } = useI18n()
  const { register } = useShortcuts()
  const multiselect = opts.multiselect !== false
  const items = computed(() => toValue(opts.items))
  const activeId = ref<string | null>(null)
  const selectedIds = ref<string[]>([])
  // Maj+↑↓: the row the extension started from, and what was selected before it.
  let anchor: string | null = null
  let base: string[] = []
  let lastIndex = 0

  const active = computed(() => items.value.find(x => x.id === activeId.value) ?? null)
  const selected = computed(() => {
    const s = new Set(selectedIds.value)
    return items.value.filter(x => s.has(x.id))
  })
  const isActive = (id: string) => activeId.value === id
  const isSelected = (id: string) => selectedIds.value.includes(id)
  /** The row Tab lands on. */
  const entryId = computed(() => active.value?.id ?? items.value[0]?.id ?? null)
  const enabled = () => !!opts.container.value && (opts.enabled?.() ?? true)
  const ready = () => enabled() && items.value.length > 0

  const rowEl = (id: string) => opts.container.value?.querySelector<HTMLElement>(`${ROW}[data-row-id="${CSS.escape(id)}"]`) ?? null
  const engaged = () => import.meta.client && !!opts.container.value?.contains(document.activeElement)
  const onBody = () => import.meta.client && (!document.activeElement || document.activeElement === document.body)

  function focusActive() {
    const id = activeId.value
    if (!id) return
    void nextTick(() => rowEl(id)?.focus())
  }
  function setActive(id: string | null, focus = true) {
    activeId.value = id
    if (focus) focusActive()
  }

  function move(delta: 1 | -1, extend = false) {
    const list = items.value
    if (!list.length) return
    const i = list.findIndex(x => x.id === activeId.value)
    const to = i < 0 ? 0 : Math.min(list.length - 1, Math.max(0, i + delta))
    const target = list[to]!.id
    if (extend && multiselect) {
      if (!anchor) {
        anchor = i < 0 ? target : list[i]!.id
        base = selectedIds.value.filter(id => id !== anchor)
      }
      const a = list.findIndex(x => x.id === anchor)
      const range = list.slice(Math.min(a, to), Math.max(a, to) + 1).map(x => x.id)
      selectedIds.value = [...new Set([...base, ...range])]
    }
    else anchor = null
    setActive(target)
  }
  function edge(which: 'first' | 'last') {
    anchor = null
    const x = which === 'first' ? items.value[0] : items.value.at(-1)
    if (x) setActive(x.id)
  }
  function toggle(id = activeId.value) {
    if (!id) return
    anchor = null
    selectedIds.value = isSelected(id) ? selectedIds.value.filter(x => x !== id) : [...selectedIds.value, id]
  }
  function selectAll() {
    anchor = null
    selectedIds.value = items.value.map(x => x.id)
  }
  function clearSelection() {
    anchor = null
    selectedIds.value = []
  }

  // Reloads: the active row is kept by id; a row that went away hands over to the one at its place.
  // (Before the DOM changes: the row that is going away still has the focus, if it had it.)
  watch(items, (list) => {
    if (activeId.value && !list.some(x => x.id === activeId.value)) {
      const hadFocus = !!rowEl(activeId.value)?.contains(document.activeElement)
      const next = list[Math.min(lastIndex, list.length - 1)]
      activeId.value = next?.id ?? null
      if (hadFocus) focusActive()
    }
    const ids = new Set(list.map(x => x.id))
    if (selectedIds.value.some(id => !ids.has(id))) selectedIds.value = selectedIds.value.filter(id => ids.has(id))
  })
  watch(activeId, (id) => {
    const i = items.value.findIndex(x => x.id === id)
    if (i >= 0) lastIndex = i
  })

  // One Tab stop: the controls of every row but the entry one leave the Tab order (and come back when it is).
  function syncTabStops() {
    const root = opts.container.value
    if (!root) return
    for (const row of root.querySelectorAll<HTMLElement>(ROW)) {
      const entry = row.dataset.rowId === entryId.value
      for (const el of row.querySelectorAll<HTMLElement>(FOCUSABLE)) {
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
      const row = (e.target as HTMLElement | null)?.closest<HTMLElement>(ROW)
      const id = row?.dataset.rowId
      if (id && opts.container.value?.contains(row!) && id !== activeId.value) activeId.value = id
    },
    click(e: MouseEvent) {
      if (!multiselect || !(e.metaKey || e.ctrlKey || e.shiftKey)) return
      const target = e.target as HTMLElement | null
      if (!target || target.closest(INTERACTIVE)) return
      const id = target.closest<HTMLElement>(ROW)?.dataset.rowId
      if (!id) return
      e.preventDefault()
      if (e.shiftKey) {
        const list = items.value
        const from = list.findIndex(x => x.id === (anchor ?? activeId.value))
        const to = list.findIndex(x => x.id === id)
        if (from >= 0 && to >= 0) selectedIds.value = [...new Set([...selectedIds.value, ...list.slice(Math.min(from, to), Math.max(from, to) + 1).map(x => x.id)])]
        else toggle(id)
      }
      else toggle(id)
      setActive(id)
    },
  }
  const gridProps = computed(() => ({ 'role': 'grid', 'aria-multiselectable': multiselect ? 'true' as const : undefined }))
  const rowProps = (item: T) => ({
    'data-row-id': item.id,
    'tabindex': item.id === entryId.value ? 0 : -1,
    'aria-selected': multiselect ? isSelected(item.id) : isActive(item.id),
    'data-active': isActive(item.id) ? '' : undefined,
  })

  // The names, groups and labels are the `?` help's (KeyboardShortcuts.vue lists the same rows on every page), so the
  // help shows one row for each.
  if (opts.keys !== false) {
    const up = (e: KeyboardEvent) => e.key === 'ArrowUp' || e.key.toLowerCase() === 'k'
    const entries: Shortcut[] = [
      { name: 'list.move', keys: ['arrowdown', 'arrowup', 'j', 'k'], scope: 'list', group: 'lists', get label() { return t('shortcuts.listMove') }, when: () => ready() && (engaged() || onBody()), run: e => move(up(e) ? -1 : 1) },
      { name: 'list.ends', keys: ['home', 'end'], scope: 'list', group: 'lists', get label() { return t('shortcuts.listEnds') }, when: () => ready() && engaged(), run: e => edge(e.key === 'End' ? 'last' : 'first') },
    ]
    if (opts.open) entries.push({ name: 'list.open', keys: ['enter'], scope: 'list', group: 'lists', get label() { return t('shortcuts.listOpen') }, when: () => ready() && engaged() && !!active.value, run: () => opts.open!(active.value!) })
    if (multiselect) {
      entries.push(
        { name: 'selection.toggle', keys: ['x'], scope: 'list', group: 'selection', get label() { return t('shortcuts.selectToggle') }, when: () => ready() && engaged() && !!active.value, run: () => toggle() },
        { name: 'selection.extend', keys: ['shift+arrowdown', 'shift+arrowup'], scope: 'list', group: 'selection', get label() { return t('shortcuts.selectExtend') }, when: () => ready() && engaged(), run: e => move(up(e) ? -1 : 1, true) },
        { name: 'selection.all', keys: ['mod+a'], scope: 'list', group: 'selection', get label() { return t('shortcuts.selectAll') }, when: () => ready() && engaged(), run: selectAll },
        { name: 'selection.clear', keys: ['escape'], scope: 'list', group: 'selection', get label() { return t('shortcuts.selectClear') }, when: () => ready() && engaged() && selectedIds.value.length > 0, run: clearSelection },
      )
    }
    register(entries)
  }

  return {
    activeId, active, selectedIds, selected, isActive, isSelected, engaged,
    setActive, focusActive, move, toggle, selectAll, clearSelection,
    containerEvents, gridProps, rowProps,
  }
}

// The one keyboard shortcut registry (keyboard-first OR-3). Every shortcut of the app is registered here with its scope,
// group and label, so the `?` help is generated from it (OR-9) and one listener decides which runs (the rules are in
// `app/utils/shortcuts.ts`, with tests).
//
//   const { register } = useShortcuts()
//   register({ name: 'task.status', keys: ['s'], scope: 'list', group: 'task', label: t('taskKeys.actions.status'),
//              when: () => !!activeRow.value, run: () => keys.run('status') })
//
// - Call it in a component's setup: what it registers goes away when the component unmounts (or call the returned
//   function). Registering only happens in the browser.
// - Scopes: `global` (the layout's: g + letter, c, t, l, /, ?), `list` (a page's current task or selection: beats a
//   global key while its `when` holds), `sheet` and `palette` (only while their <dialog> is the open one: the dialog
//   carries `data-shortcut-scope="sheet"`, or `"palette"`).
// - `KeyboardShortcuts.vue` (in the layout) installs the listener with `useShortcutDispatcher()`.
import { chordOf, resolveShortcut, type Shortcut, type ShortcutScope } from '~/utils/shortcuts'

// Module state, filled only in the browser (registration is a no-op on the server, so nothing leaks between requests).
const registry = shallowRef<Shortcut[]>([])

export function useShortcuts() {
  function register(entries: Shortcut | Shortcut[]) {
    if (import.meta.server) return () => {}
    const list = Array.isArray(entries) ? entries : [entries]
    registry.value = [...registry.value, ...list]
    const remove = () => { registry.value = registry.value.filter(s => !list.includes(s)) }
    if (getCurrentInstance()) onBeforeUnmount(remove)
    return remove
  }
  /** One entry per name, in the order they were registered (the help's rows). */
  const listed = computed(() => {
    const seen = new Set<string>()
    return registry.value.filter(s => (seen.has(s.name) || (s.available && !s.available()) ? false : (seen.add(s.name), true)))
  })
  return { register, entries: registry as Readonly<Ref<readonly Shortcut[]>>, listed }
}

// (`isTyping`, the guard for text fields, selects and editors, lives in usePalette.ts.)
const ACTIVATABLE = 'a[href], button, summary, [role="button"], [role="link"], [role="menuitem"], [role="tab"], [role="checkbox"], [role="switch"], [role="radio"]'

/** The scope of the open dialog the focus is in (or the top one); null for a dialog without one; undefined: none open. */
function openDialogScope(): ShortcutScope | null | undefined {
  const open = [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')]
  if (!open.length) return undefined
  const dialog = document.activeElement?.closest<HTMLDialogElement>('dialog[open]') ?? open.at(-1)!
  return (dialog.dataset.shortcutScope as ShortcutScope | undefined) || null
}

/** Installs the one keydown listener (the layout's `KeyboardShortcuts.vue`). Call in setup. */
export function useShortcutDispatcher() {
  const me = useMe()
  const { entries } = useShortcuts()
  let pending: { prefix: string, at: number } | null = null
  function onKey(e: KeyboardEvent) {
    const chord = chordOf(e)
    if (!chord) return
    if (pending && Date.now() - pending.at > 1200) pending = null
    const target = e.target as HTMLElement | null
    const r = resolveShortcut(entries.value, chord, {
      typing: isTyping(e),
      // The DOM is the source of truth: a dialog closing with Esc updates the state a tick later.
      dialog: openDialogScope(),
      singleKey: me.value?.singleKeyShortcuts !== false,
      defaultPrevented: e.defaultPrevented,
      activatable: !!target?.matches?.(ACTIVATABLE),
    }, pending?.prefix ?? null)
    if (r.kind === 'prefix') { pending = { prefix: r.prefix, at: Date.now() }; return }
    pending = null
    if (r.kind !== 'run') return
    e.preventDefault()
    void r.shortcut.run!(e)
  }
  onMounted(() => window.addEventListener('keydown', onKey))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
}

/** ⌘ or Ctrl: how this device writes a binding (`shared/utils/shortcut-label.ts`), and its `aria-keyshortcuts`. */
export function useShortcutLabel() {
  // Known on the server from the user agent, so the first render already says ⌘ or Ctrl (no flash after hydration).
  const platform = useState<KeyPlatform>('key-platform', () => keyPlatform(import.meta.server ? { userAgent: useRequestHeaders(['user-agent'])['user-agent'] } : navigator))
  return {
    platform,
    label: (binding: string) => shortcutLabel(binding, platform.value),
    /** All the bindings of an entry, as the help writes them («⌘K · /»). */
    labels: (bindings: readonly string[]) => bindings.map(b => shortcutLabel(b, platform.value)).join(' · '),
    aria: (bindings: string | string[]) => ariaKeyshortcuts(bindings, platform.value) || undefined,
  }
}

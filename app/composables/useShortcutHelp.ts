// The shortcuts help, read from the registry (keyboard-first OR-9): the `?` dialog (`KeyboardShortcuts.vue`) and the
// /shortcuts page show the same rows, grouped and searchable, so they never disagree. The rules are pure functions in
// `app/utils/shortcuts.ts` (`helpRows`, `shortcutMatches`, `groupRows`), with tests.
//
//   const { query, key, groups, count, total, keysOf, singleKeyOff } = useShortcutHelp()
//
// - `query`: the search field (what a shortcut does, what a picker takes, or a key as written).
// - `key`: a plain key the rows must use (the page's drawn keyboard), '' for any.
// - `groups`: the rows that match, in the help's groups; `count` of them, out of `total`.
// - `keysOf(row)`: its keycaps for this device (⌘ or Ctrl), single-key ones marked `off` when the person turned them off.
import { bindingUsesKey, groupRows, helpRows, isSingleKey, shortcutMatches, type Shortcut } from '~/utils/shortcuts'

export interface ShortcutCap { binding: string, text: string, off: boolean }

export function useShortcutHelp() {
  const me = useMe()
  const { listed } = useShortcuts()
  const { label } = useShortcutLabel()
  const query = ref('')
  const key = ref('')
  const singleKeyOff = computed(() => me.value?.singleKeyShortcuts === false)
  const rows = computed(() => helpRows(listed.value))
  const shown = computed(() => rows.value.filter(s => shortcutMatches(s, query.value, label) && (!key.value || s.keys.some(k => bindingUsesKey(k, key.value)))))
  const groups = computed(() => groupRows(shown.value))
  const keysOf = (s: Shortcut): ShortcutCap[] => [
    ...s.keys.map(k => ({ binding: k, text: label(k), off: singleKeyOff.value && isSingleKey(k) })),
    ...(s.typed ?? []).map(w => ({ binding: `typed:${w}`, text: w, off: false })),
  ]
  return {
    query, key, rows, groups, singleKeyOff, keysOf,
    count: computed(() => shown.value.length),
    total: computed(() => rows.value.length),
  }
}

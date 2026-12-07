// The keyboard shortcut registry's decisions (keyboard-first OR-3, decisions 03 and 07), with no DOM: which registered
// shortcut a keystroke runs, given where the focus is. `useShortcuts` (app/composables) feeds it real events.
//
// Bindings: `s`, `/`, `?`, `enter`, `arrowleft`, `shift+arrowdown`, `mod+k` (⌘ on a Mac, Ctrl elsewhere; either is
// accepted everywhere), and sequences such as `g a` (the second key within 1.2 s).
// - Letters do not care about case: Caps Lock (or Shift) never breaks them. `/` counts with or without Shift (on a
//   Catalan or Spanish Mac it is Shift+7). Shift is part of a chord only for keys that are not characters (Maj+↓) or
//   next to ⌘/Ctrl (⌘⇧Z is not ⌘Z). Nothing uses ⌥.
// - The guard: no shortcut while typing in a field or an editor, except a ⌘/Ctrl chord marked `inFields` (⌘K, ⌘J) when
//   the field did not use the key itself (the block editor's ⌘K is its link). With a dialog open only `anywhere` chords
//   and the dialog's own scope (`data-shortcut-scope` on the <dialog>: the task sheet, the palette) run. A key someone
//   already handled (`defaultPrevented`) is left alone. Enter on a link or a button is the link's or the button's.
// - Single-key shortcuts (letters, `/`, `?`, `g` + letter) can be turned off (WCAG 2.1.4, the person's
//   «Dreceres d'una tecla»); ⌘K, ⌘J, the arrows, Enter and Esc keep working.

export type ShortcutScope = 'global' | 'list' | 'sheet' | 'palette'
/** Groups of the `?` help (decision 07), in the order it shows them. */
export const SHORTCUT_GROUPS = ['general', 'goTo', 'task', 'pickers', 'lists', 'selection', 'palette', 'planning', 'editor'] as const
export type ShortcutGroup = typeof SHORTCUT_GROUPS[number]

export interface Shortcut {
  /** Stable name (`task.status`, `go.today`): the help shows one row per name even if several places register it. */
  name: string
  /** Bindings; the first is the one labels show first. A help-only entry (no `run`) may use them just to be shown. */
  keys: string[]
  scope: ShortcutScope
  group: ShortcutGroup
  /** What it does, already translated (the help lists it). */
  label: string
  /** Help-only: what is typed in a field (a picker's «demà», «1:30»), shown as written; never a binding nor a key. */
  typed?: readonly string[]
  /** Absent: listed in the help only (keys some component handles itself, such as the planning grid's arrows). */
  run?: (e: KeyboardEvent) => unknown
  /** Only while this holds (a task is current, a week is on screen…); the help still lists it. */
  when?: () => boolean
  /** Whether this person has it at all (g e needs finance): when false it neither runs nor shows in the help. */
  available?: () => boolean
  /** Its ⌘/Ctrl chords also run while typing in a field (⌘K, ⌘J). */
  inFields?: boolean
  /** Its ⌘/Ctrl chords also run with any dialog open (⌘K, ⌘J). */
  anywhere?: boolean
}

export interface KeyFacts { key: string, code?: string, metaKey: boolean, ctrlKey: boolean, altKey: boolean, shiftKey: boolean, isComposing?: boolean }

export interface KeyContext {
  /** The focus is in a text field, a select or an editor. */
  typing: boolean
  /** No dialog open: undefined; the focused (or top) dialog's scope, or null for any other dialog. */
  dialog?: ShortcutScope | null
  /** The person's «Dreceres d'una tecla» (on unless turned off). */
  singleKey: boolean
  /** Someone already handled this key. */
  defaultPrevented: boolean
  /** The focus is on something Enter and Space activate by themselves (a link, a button…). */
  activatable: boolean
}

const MODIFIER_KEYS = new Set(['Shift', 'Meta', 'Control', 'Alt', 'AltGraph', 'CapsLock', 'Fn', 'Dead', 'Unidentified', 'Process'])

/** The key as bindings name it: a character in lower case, or the key's name in lower case (`arrowdown`, `enter`). */
export function keyName(e: KeyFacts): string | null {
  if (e.isComposing || MODIFIER_KEYS.has(e.key)) return null
  if (e.key === ' ') return 'space'
  if (e.key === '?' || (e.code === 'Slash' && e.shiftKey && e.key !== '/')) return '?'
  if (e.key.length === 1) return e.key.toLocaleLowerCase()
  return e.key.toLowerCase()
}

/** The chord of a keystroke: `mod+k`, `shift+arrowdown`, `s`, `/`, `?`; null for a lone modifier or a dead key. */
export function chordOf(e: KeyFacts): string | null {
  const name = keyName(e)
  if (!name) return null
  const mod = e.metaKey || e.ctrlKey
  const char = [...name].length === 1
  const mods = [mod ? 'mod' : '', e.altKey ? 'alt' : '', e.shiftKey && (!char || mod || e.altKey) ? 'shift' : ''].filter(Boolean)
  return [...mods, name].join('+')
}

/** A shortcut of one plain key (or a sequence of them): what «Dreceres d'una tecla» turns off. */
export function isSingleKey(binding: string) {
  const first = binding.trim().split(/\s+/)[0] ?? ''
  const parts = first.split('+')
  const key = parts.pop() ?? ''
  return !parts.some(m => m === 'mod' || m === 'alt' || m === 'ctrl') && [...key].length === 1
}

const hasMod = (binding: string) => binding.split(/\s+/).some(c => c.split('+').slice(0, -1).includes('mod'))
const SCOPE_ORDER: Record<ShortcutScope, number> = { sheet: 0, palette: 0, list: 1, global: 2 }

/** Whether `s` may run for `binding` here (everything but the key match). */
export function allowed(s: Shortcut, binding: string, ctx: KeyContext) {
  const mod = hasMod(binding)
  if (ctx.defaultPrevented) return false
  if (ctx.typing && !(s.inFields && mod)) return false
  if (ctx.dialog !== undefined) {
    if (!(s.anywhere && mod) && !(ctx.dialog && s.scope === ctx.dialog)) return false
  }
  else if (s.scope !== 'global' && s.scope !== 'list') return false
  if (!ctx.singleKey && isSingleKey(binding)) return false
  if (ctx.activatable && (binding === 'enter' || binding === 'space')) return false
  return (!s.available || s.available()) && (!s.when || s.when())
}

export type Resolution =
  | { kind: 'run', shortcut: Shortcut }
  /** The first key of a sequence: wait for the next one. */
  | { kind: 'prefix', prefix: string }
  /** The key after a sequence's first key that completes nothing: it is dropped, as it always was. */
  | { kind: 'drop' }
  | { kind: 'none' }

/**
 * What a chord does, `pending` being the first key of a sequence pressed just before (or null). Among several matches
 * the dialog's scope wins over a list, a list over the global ones, and the latest registered within a scope.
 */
export function resolveShortcut(list: readonly Shortcut[], chord: string, ctx: KeyContext, pending: string | null): Resolution {
  const plain = !/^(?:mod|alt|shift)\+./.test(chord)
  const binding = pending && plain ? `${pending} ${chord}` : chord
  let best: Shortcut | null = null
  for (const s of list) {
    if (!s.run || !s.keys.includes(binding) || !allowed(s, binding, ctx)) continue
    if (!best || SCOPE_ORDER[s.scope] <= SCOPE_ORDER[best.scope]) best = s
  }
  if (best) return { kind: 'run', shortcut: best }
  if (pending && plain) return { kind: 'drop' }
  if (list.some(s => s.run && s.keys.some(k => k.startsWith(`${chord} `) && allowed(s, k, ctx)))) return { kind: 'prefix', prefix: chord }
  return { kind: 'none' }
}

// ---- the help (the `?` dialog and the /shortcuts page read the same rows: `useShortcutHelp`)

const chordsOf = (s: Shortcut) => s.keys.flatMap(k => k.split(/\s+/))

/**
 * One row per shortcut (`listed` already has one entry per name). A help-only row of a list gives way to a live list
 * entry of its group that shares a key with it (on the board, «entre targetes» replaces «mou la fila activa»). Other
 * help-only rows always stay: the planning grid's arrows are not the week's arrows, though both are ← →.
 */
export function helpRows(listed: readonly Shortcut[]) {
  return listed.filter(s => s.run || s.scope !== 'list'
    || !listed.some(o => o !== s && o.run && o.scope === 'list' && o.group === s.group && chordsOf(o).some(c => chordsOf(s).includes(c))))
}

/** Folds case and accents (the help's search and the pickers forgive both). */
export const foldText = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase().trim()

/** Whether a binding uses `key` as a plain key: `s`, the `a` of `g a`, the `k` of the list's «j k». */
export function bindingUsesKey(binding: string, key: string) {
  return binding.trim().split(/\s+/).includes(key)
}

/**
 * Whether a row answers what was typed in the help's field. One character is a key (`s`, `?`, `x`); longer, what the
 * shortcut does, what a picker takes (`demà`) or a key as written (`⌘k`, `ctrl+k`, `g a`). `label` writes a binding for
 * this device.
 */
export function shortcutMatches(s: Shortcut, query: string, label: (binding: string) => string) {
  const f = foldText(query)
  if (!f) return true
  if ([...f].length === 1) return s.keys.some(k => bindingUsesKey(k, f))
  const forms = (k: string) => [k, label(k), k.replace(/mod/g, 'ctrl'), k.replace(/mod/g, 'cmd')].map(foldText)
  return foldText(s.label).includes(f) || (s.typed ?? []).some(w => foldText(w).includes(f)) || s.keys.some(k => forms(k).some(x => x.includes(f)))
}

/** The rows in the help's groups and order, without empty groups. */
export function groupRows(rows: readonly Shortcut[]) {
  return SHORTCUT_GROUPS.map(group => ({ group, rows: rows.filter(s => s.group === group) })).filter(g => g.rows.length)
}

/** Which group colours a key of the drawn keyboard when several use it: lists (J, K), a task's letters, then the rest. */
const KEY_GROUP_ORDER: readonly ShortcutGroup[] = ['lists', 'task', 'selection', 'planning', 'general', 'goTo', 'palette', 'editor', 'pickers']

/**
 * The group a key of the /shortcuts keyboard is coloured with, in that order (T is the task's timer before the general
 * one, G is «Anar a», J and K the lists'); null when no row uses it as a plain key (⌘B does not make B a shortcut).
 */
export function keyGroup(rows: readonly Shortcut[], key: string): ShortcutGroup | null {
  return KEY_GROUP_ORDER.find(g => rows.some(s => s.group === g && s.keys.some(k => bindingUsesKey(k, key)))) ?? null
}

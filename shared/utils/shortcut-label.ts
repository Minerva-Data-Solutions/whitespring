// How a shortcut is written for people (keyboard-first OR-3, decision 07): ⌘ on a Mac (and iPad, iPhone), Ctrl
// elsewhere; «Maj» for Shift, as on Catalan keyboards. A binding is the registry's notation: `mod+k`, `shift+arrowdown`,
// `g a` (a sequence), `s`, `?`. `aria-keyshortcuts` takes its own notation (`Meta+K`, `Shift+ArrowDown`).

export type KeyPlatform = 'mac' | 'other'

/** Mac or not, from what the browser says (`navigator.userAgentData.platform`, `navigator.platform`, the user agent). */
export function keyPlatform(nav: { platform?: string | null, userAgentData?: { platform?: string | null } | null, userAgent?: string | null } | null | undefined): KeyPlatform {
  const s = `${nav?.userAgentData?.platform ?? ''} ${nav?.platform ?? ''} ${nav?.userAgent ?? ''}`
  return /mac|iphone|ipad|ipod/i.test(s) ? 'mac' : 'other'
}

const NAMES: Record<string, string> = {
  arrowup: '↑', arrowdown: '↓', arrowleft: '←', arrowright: '→',
  enter: 'Enter', escape: 'Esc', delete: 'Supr', backspace: '⌫', tab: 'Tab', space: 'Espai', home: 'Inici', end: 'Fi',
}
const ARIA: Record<string, string> = {
  arrowup: 'ArrowUp', arrowdown: 'ArrowDown', arrowleft: 'ArrowLeft', arrowright: 'ArrowRight',
  enter: 'Enter', escape: 'Escape', delete: 'Delete', backspace: 'Backspace', tab: 'Tab', space: 'Space', home: 'Home', end: 'End',
}

function chord(binding: string, platform: KeyPlatform) {
  const parts = binding.split('+')
  const key = parts.pop()!
  const name = NAMES[key] ?? (key.length === 1 ? key.toUpperCase() : key)
  if (!parts.length) return key.length === 1 ? key : name
  // A Mac shows its glyphs in one run (⌘K, ⌘⇧Z, ⇧↓); elsewhere the names are joined with «+» (Ctrl+K, Maj+↓).
  if (platform === 'mac') return parts.map(m => ({ mod: '⌘', ctrl: '⌃', alt: '⌥', shift: '⇧' })[m] ?? m).join('') + name
  return [...parts.map(m => ({ mod: 'Ctrl', ctrl: 'Ctrl', alt: 'Alt', shift: 'Maj' })[m] ?? m), name].join('+')
}

/** «⌘K» / «Ctrl+K», «Maj+↓», «g a», «s». */
export function shortcutLabel(binding: string, platform: KeyPlatform) {
  return binding.trim().split(/\s+/).map(c => chord(c, platform)).join(' ')
}

/**
 * The `aria-keyshortcuts` value of one or more bindings: `mod+k` → `Meta+K` on a Mac, `Control+K` elsewhere. A sequence
 * (`g a`) cannot be said there (a space separates alternatives), so it is left out; '' when nothing is left.
 */
export function ariaKeyshortcuts(bindings: string | string[], platform: KeyPlatform) {
  return (Array.isArray(bindings) ? bindings : [bindings]).map(b => b.trim()).filter(b => b && !/\s/.test(b)).map((c) => {
    const parts = c.split('+')
    const key = parts.pop()!
    const mods = parts.map(m => (m === 'mod' ? (platform === 'mac' ? 'Meta' : 'Control') : m === 'shift' ? 'Shift' : m === 'alt' ? 'Alt' : m === 'ctrl' ? 'Control' : m))
    return [...mods, ARIA[key] ?? (key.length === 1 ? key.toUpperCase() : key)].join('+')
  }).join(' ')
}

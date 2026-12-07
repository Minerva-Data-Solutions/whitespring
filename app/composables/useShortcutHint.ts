// A shortcut shown where its action is (keyboard-first OR-9, decision 07): the key in a tooltip, a <kbd> or
// `aria-keyshortcuts` — but only while it works: with «Dreceres d'una tecla» off, letters, `/`, `?` and `g + letter`
// are not offered (⌘K, ⌘J, arrows, Enter and Esc always are).
//
//   const hint = useShortcutHint()
//   <button :title="hint.title(t('timer.pause'), 't')" :aria-keyshortcuts="hint.aria('t')">
//   <kbd v-if="hint.on('g a')">{{ hint.label('g a') }}</kbd>
import { isSingleKey } from '~/utils/shortcuts'

export function useShortcutHint() {
  const me = useMe()
  const { label, aria } = useShortcutLabel()
  const on = (binding: string) => !(me.value?.singleKeyShortcuts === false && isSingleKey(binding))
  return {
    on,
    label: (binding: string) => (on(binding) ? label(binding) : ''),
    aria: (binding: string) => (on(binding) ? aria(binding) : undefined),
    /** A tooltip: «Pausa (T)», or just the text when the key is off. */
    title: (text: string, binding: string) => (on(binding) ? `${text} (${label(binding)})` : text),
  }
}

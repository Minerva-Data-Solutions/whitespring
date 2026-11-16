// A19: a modal <dialog> keeps Tab / Shift+Tab inside it (wrapping at the ends) instead of letting focus escape to the
// browser UI. Esc and returning focus to the opener are native to showModal()/close().
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export default defineNuxtPlugin(() => {
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return
    const dialogs = document.querySelectorAll<HTMLDialogElement>('dialog[open]')
    const dialog = dialogs[dialogs.length - 1]
    if (!dialog) return
    // The backdrop's close button is for the pointer; keyboard users close with Esc or the visible buttons.
    const inside = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(el => !el.closest('.modal-backdrop') && !el.closest('[inert]') && el.getClientRects().length > 0)
    if (!inside.length) return
    const first = inside[0]!
    const last = inside[inside.length - 1]!
    const active = document.activeElement as HTMLElement | null
    if (e.shiftKey && (active === first || !dialog.contains(active))) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && (active === last || !dialog.contains(active))) { e.preventDefault(); first.focus() }
  })
})

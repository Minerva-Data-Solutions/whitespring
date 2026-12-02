// One in-app confirmation dialog (mounted in the layouts) instead of the browser's confirm()/prompt(): same look,
// keyboard and focus behaviour as every other dialog. Asking is all it does; the caller still calls the API.
export interface ConfirmRequest {
  title: string
  text?: string
  /** Label of the button that goes ahead (default: «Confirma»). */
  confirmLabel?: string
  /** Destructive action: the button is styled as such. */
  danger?: boolean
  /** A short summary of what is being confirmed (label → value), e.g. the amounts an invoice is issued with. */
  rows?: { label: string, value: string, strong?: boolean }[]
  /** Warnings shown after the summary. */
  notes?: string[]
  /** Ask for a written reason in the same step (e.g. correcting someone else's hours). */
  reason?: { label: string, help?: string, required?: boolean }
}
export interface ConfirmAnswer { ok: boolean, reason: string }
interface Pending extends ConfirmRequest { resolve: (answer: ConfirmAnswer) => void }

// Client-only state: a dialog is never open during server rendering.
const pending = shallowRef<Pending | null>(null)

export function useConfirm() {
  /** Opens the dialog and resolves with the answer (and the reason, when one was asked). */
  function ask(request: ConfirmRequest) {
    pending.value?.resolve({ ok: false, reason: '' })
    return new Promise<ConfirmAnswer>((resolve) => { pending.value = { ...request, resolve } })
  }
  return { pending, ask, confirm: async (request: ConfirmRequest) => (await ask(request)).ok }
}

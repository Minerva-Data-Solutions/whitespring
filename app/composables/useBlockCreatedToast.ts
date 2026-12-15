/**
 * One toast for a block just planned (plan-due-tasks): what was planned and, in the same line, what it falls on (another
 * block, busy time of the connected calendar). One toast, not three: on a phone a stack covers the block and the dialog.
 */
export function useBlockCreatedToast() {
  const { t } = useI18n()
  const toasts = useToasts()
  return (text: string, res: { hasOverlap: boolean, overlapsBusy?: boolean }) => {
    const notes = [res.hasOverlap ? t('planning.createdOverlap') : '', res.overlapsBusy ? t('planning.createdBusy') : ''].filter(Boolean)
    if (notes.length) toasts.warning([text, ...notes].join(' '))
    else toasts.success(text)
  }
}

import type { RecurringPreview } from '~/utils/recurring-invoices'

/** Same resolved rate or exemption before saving and when reviewing someone else's changes. */
export function useRecurringTaxLabel(get: () => RecurringPreview | null | undefined) {
  const { t, locale } = useI18n()
  return computed(() => {
    const c = get()
    if (!c?.taxName) return t('accounting.document.taxPick')
    return c.taxPercent === null ? t('accounting.document.exemptShort', { name: c.taxName }) : `${c.taxName} · ${formatPercent(c.taxPercent, locale.value)}`
  })
}

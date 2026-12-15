/**
 * The treasury accounts a payroll or a distribution can be paid from (payroll-dividends 8 and 16): the company's active
 * accounts (bank, cash or card) in its currency, plus the one a record already has even if it was archived since. The
 * API decides (`400 invalid_account`); this only offers the same choice.
 */
export interface PaymentAccount { id: string, name: string, kind: 'bank' | 'cash' | 'card', iban: string | null, currency: string, active: boolean }

export function usePaymentAccounts(entity: () => { id: string, currency: string }) {
  const { data: accounts, refresh } = useFetch<PaymentAccount[]>(() => `/api/v1/legal-entities/${entity().id}/bank-accounts`, { default: () => [] })
  const options = (currentId?: string | null) => accounts.value.filter(a => (a.active && a.currency === entity().currency) || a.id === currentId)
  return { accounts, options, refresh }
}

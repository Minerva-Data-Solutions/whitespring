// Accounting home (accounting-treasury OR-5b): the shape of GET /accounting/dashboard and what the page works out
// before asking for it (the months of a period preset) or to link a figure to the list that explains it. Presentation
// only: every amount is the server's, nothing here adds money up.

export type DashboardBasis = 'accrual' | 'cash'
export interface AgingBucket { fromDays: number, toDays: number | null, amount: string, count: number }
export interface Outstanding {
  currency: string, total: string, count: number, open: string, openCount: number, overdue: string, overdueCount: number, aging: AgingBucket[]
}
export interface Dashboard {
  legalEntity: { id: string, name: string, currency: string }
  from: string, to: string, basis: DashboardBasis, currency: string, today: string, expensesApply: boolean
  figures: {
    income: string, expenses: string, result: string, depreciation: string | null, investments: string | null
    adjustmentsIn: string | null, adjustmentsOut: string | null, recordedExpenses: string | null
  }
  hasActivity: boolean
  incompleteExpenses: number, unknownDepreciation: number
  months: { month: string, income: string, expenses: string, result: string, cashIn: string, cashOut: string, net: string }[]
  receivables: Outstanding
  payables: Outstanding & { incompleteCount: number }
  expensesByCategory: { category: { id: string, name: string }, amount: string }[]
  incomeByClient: { clientId: string | null, name: string | null, amount: string }[]
  accounts: { id: string, name: string, kind: 'bank' | 'cash' | 'card', currency: string, balance: string }[]
  unassigned: { payments: number, expenses: number }
  latest: {
    invoices: { id: string, kind: 'invoice' | 'credit_note', number: string, date: string, name: string | null, amount: string, pending: string | null, state: 'unpaid' | 'partial' | 'paid' | 'overdue' | 'cancelled' | 'issued' }[]
    expenses: { id: string, number: string, date: string, name: string, amount: string | null, state: 'pending' | 'paid' | 'overdue' }[]
    payments: { id: string, invoiceId: string, number: string, date: string, name: string | null, amount: string, method: string }[]
  }
  currencies: string[]
}

/** Period presets of the home, «this year» first (the default). */
export const DASHBOARD_PERIODS = ['thisYear', 'thisMonth', 'thisQuarter', 'lastQuarter', 'last12', 'lastYear', 'custom'] as const
export type DashboardPeriod = typeof DASHBOARD_PERIODS[number]
/** The server's limit for a range of months (else 400 invalid_month_range). */
export const DASHBOARD_MAX_MONTHS = 36

import { isMonth, lastDayOf, monthIndex, monthOfIndex } from '#shared/utils/tz'

/** The months (`YYYY-MM`, both included) of a preset on `today` (`YYYY-MM-DD`). «This year» and «this quarter» end with
 *  the current month, as the server's default: the months to come have nothing yet. */
export function periodMonths(p: Exclude<DashboardPeriod, 'custom'>, today: string): { from: string, to: string } {
  const now = monthIndex(today)
  const year = Math.floor(now / 12)
  const quarterStart = now - (now % 3)
  switch (p) {
    case 'thisMonth': return { from: monthOfIndex(now), to: monthOfIndex(now) }
    case 'thisQuarter': return { from: monthOfIndex(quarterStart), to: monthOfIndex(now) }
    case 'lastQuarter': return { from: monthOfIndex(quarterStart - 3), to: monthOfIndex(quarterStart - 1) }
    case 'last12': return { from: monthOfIndex(now - 11), to: monthOfIndex(now) }
    case 'lastYear': return { from: `${year - 1}-01`, to: `${year - 1}-12` }
    default: return { from: `${year}-01`, to: monthOfIndex(now) }
  }
}

/** The months a person can pick for an interval: from the current one back to January `years` years ago, newest first
 *  (plus `extra` months, e.g. one an address asked for, when they are older). */
export function monthChoices(today: string, years = 6, extra: string[] = []): string[] {
  const now = monthIndex(today)
  const first = (Math.floor(now / 12) - years) * 12
  const list: string[] = []
  for (let i = now; i >= first; i--) list.push(monthOfIndex(i))
  for (const m of extra) if (isMonth(m) && !list.includes(m)) list.push(m)
  return list.sort().reverse()
}

/** The first and last civil day of a range of months: what the lists filter by (document dates). */
export function monthDays(from: string, to: string): { from: string, to: string } {
  return { from: `${from}-01`, to: lastDayOf(to) }
}

/** A list's address with its filters (empty values left out). */
export function listLink(path: string, query: Record<string, string | null | undefined>): string {
  const q = new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => !!e[1]))
  const s = q.toString()
  return s ? `${path}?${s}` : path
}

/** -1, 0 or 1: the sign of a decimal string (exact; never through a float). */
export function amountSign(amount: string | null | undefined): -1 | 0 | 1 {
  if (!amount) return 0
  const t = amount.trim()
  if (!/[1-9]/.test(t)) return 0
  return t.startsWith('-') ? -1 : 1
}

/** What the home asks for, besides the company and the currency: remembered per browser and stated in the address. */
export interface DashboardPrefs { basis: DashboardBasis, period: DashboardPeriod, from: string, to: string }
export const DASHBOARD_DEFAULTS: DashboardPrefs = { basis: 'accrual', period: 'thisYear', from: '', to: '' }
const DASHBOARD_KEYS = ['basis', 'period', 'from', 'to', 'legalEntityId', 'currency'] as const

/**
 * The view an address asks for. An address with any of the home's parameters is a whole view (a shared link): what it
 * leaves out means the default, never what this browser remembered (`null` for the company and the currency: the
 * server's default company, its own currency). Without any, the remembered view stays (`undefined`: keep).
 */
export function dashboardViewFromQuery(query: Record<string, unknown>, stored: DashboardPrefs): { prefs: DashboardPrefs, entity?: string | null, currency?: string | null } {
  if (!DASHBOARD_KEYS.some(k => typeof query[k] === 'string' && query[k] !== '')) return { prefs: stored }
  const prefs = { ...DASHBOARD_DEFAULTS }
  if (query.basis === 'accrual' || query.basis === 'cash') prefs.basis = query.basis
  if (DASHBOARD_PERIODS.includes(query.period as DashboardPeriod) && query.period !== 'custom') prefs.period = query.period as DashboardPeriod
  if (typeof query.from === 'string' && isMonth(query.from) && typeof query.to === 'string' && isMonth(query.to)) Object.assign(prefs, { period: 'custom', from: query.from, to: query.to })
  const entity = typeof query.legalEntityId === 'string' && query.legalEntityId ? query.legalEntityId : null
  const currency = typeof query.currency === 'string' && /^[A-Z]{3}$/.test(query.currency) ? query.currency : null
  return { prefs, entity, currency }
}

/** The address of a view: the basis, the period (the months of an interval) and the company always said, so a link
 *  opens the same view whatever the browser that opens it remembers; the currency when it is not the company's. */
export function dashboardQueryOf(prefs: DashboardPrefs, entity: string, currency: string): Record<string, string> {
  return {
    ...(entity ? { legalEntityId: entity } : {}),
    period: prefs.period,
    ...(prefs.period === 'custom' ? { from: prefs.from, to: prefs.to } : {}),
    basis: prefs.basis,
    ...(currency ? { currency } : {}),
  }
}

/**
 * A company with nothing yet: nothing moved in the period, no document of this currency ever, nothing pending, and no
 * account with money in it (code review round 4: an account with a balance or with movements — an opening balance, a
 * transfer, an adjustment of another period — is something to show, with the controls to find its period). Only in the
 * company's own currency (another one is a view, not a company without anything).
 */
export function isFirstSteps(d: Pick<Dashboard, 'hasActivity' | 'expensesApply' | 'latest' | 'receivables' | 'payables' | 'accounts'>): boolean {
  return !d.hasActivity && d.expensesApply
    && !d.latest.invoices.length && !d.latest.expenses.length && !d.latest.payments.length
    && !d.receivables.count && !d.payables.count
    && d.accounts.every(a => amountSign(a.balance) === 0)
}

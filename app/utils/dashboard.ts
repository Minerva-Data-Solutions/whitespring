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
    adjustmentsIn: string | null, adjustmentsOut: string | null
  }
  incompleteExpenses: number, unknownDepreciation: number
  months: { month: string, income: string, expenses: string, result: string, cashIn: string, cashOut: string, net: string }[]
  receivables: Outstanding
  payables: Outstanding & { incompleteCount: number }
  expensesByCategory: { category: { id: string, name: string }, amount: string }[]
  incomeByClient: { clientId: string | null, name: string | null, amount: string }[]
  accounts: { id: string, name: string, kind: 'bank' | 'cash' | 'card', currency: string, balance: string }[]
  unassigned: { payments: number, expenses: number }
  latest: {
    invoices: { id: string, kind: 'invoice' | 'credit_note', number: string, date: string, name: string | null, amount: string, state: 'unpaid' | 'partial' | 'paid' | 'overdue' | 'cancelled' | 'issued' }[]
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

const pad = (n: number) => String(n).padStart(2, '0')
const index = (m: string) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1
const monthOf = (i: number) => `${Math.floor(i / 12)}-${pad((i % 12) + 1)}`
export const isMonth = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v)

/** The months (`YYYY-MM`, both included) of a preset on `today` (`YYYY-MM-DD`). «This year» and «this quarter» end with
 *  the current month, as the server's default: the months to come have nothing yet. */
export function periodMonths(p: Exclude<DashboardPeriod, 'custom'>, today: string): { from: string, to: string } {
  const now = index(today.slice(0, 7))
  const year = Math.floor(now / 12)
  const quarterStart = now - (now % 3)
  switch (p) {
    case 'thisMonth': return { from: monthOf(now), to: monthOf(now) }
    case 'thisQuarter': return { from: monthOf(quarterStart), to: monthOf(now) }
    case 'lastQuarter': return { from: monthOf(quarterStart - 3), to: monthOf(quarterStart - 1) }
    case 'last12': return { from: monthOf(now - 11), to: monthOf(now) }
    case 'lastYear': return { from: `${year - 1}-01`, to: `${year - 1}-12` }
    default: return { from: `${year}-01`, to: monthOf(now) }
  }
}

/** How many months a range has, both ends included (0 or less when `to` is before `from`). */
export const monthCount = (from: string, to: string) => index(to) - index(from) + 1

/** The months a person can pick for an interval: from the current one back to January `years` years ago, newest first
 *  (plus `extra` months, e.g. one an address asked for, when they are older). */
export function monthChoices(today: string, years = 6, extra: string[] = []): string[] {
  const now = index(today.slice(0, 7))
  const first = (Math.floor(now / 12) - years) * 12
  const list: string[] = []
  for (let i = now; i >= first; i--) list.push(monthOf(i))
  for (const m of extra) if (isMonth(m) && !list.includes(m)) list.push(m)
  return list.sort().reverse()
}

/** The first and last civil day of a range of months: what the lists filter by (document dates). */
export function monthDays(from: string, to: string): { from: string, to: string } {
  const [y, m] = to.split('-').map(Number) as [number, number]
  return { from: `${from}-01`, to: `${to}-${pad(new Date(Date.UTC(y, m, 0)).getUTCDate())}` }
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

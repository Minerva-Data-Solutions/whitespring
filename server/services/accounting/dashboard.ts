// The accounting dashboard (accounting-treasury OR-4, spec «Inici», decision 20 questions 4–8): everything the home of
// the accounting module shows, computed here in one read-only REPEATABLE READ transaction (`snapshot`), so every figure
// is of the same moment. Sums are done by PostgreSQL (grouped by month, category or client), never by loading rows;
// what is added up in JS (the months into the period) is BigInt cents. Nothing is converted: one currency at a time.
//
//   accrual  income   = `net_total` of issued invoices and credit notes by `issue_date` (a credit note is negative, so it
//                       takes off). A cancelled invoice counts too: it is cancelled by its full credit note, which takes
//                       it off in the month of the credit note — leaving the invoice out as well would take it off twice
//                       (the same rows as the register of issued invoices).
//            expenses = the expense summary's cost (recorded, not archived, complete expenses by `issue_date`, without
//                       the part turned into assets) + the depreciation of the company's assets in those months
//                       + the personnel cost of the payrolls by their month (gross + employer CASS; v0.41.0).
//   cash     income   = payments of invoices by `paid_on` + positive adjustments of the accounts in that currency.
//            expenses = recorded, not archived expenses paid by `paid_on` (what the bank charged, else what was payable)
//                       + the net of the payrolls paid by `paid_on` + negative adjustments. Transfers never count (they
//                       move money between the company's accounts).
// Distributions to partners (dividends) are never an expense nor part of the result, in either basis: `distributions`
// says apart what was distributed in the period (accrual: gross; cash: the net paid), like transfers they are not a
// result (payroll-dividends 12).
// Expenses exist only in the company's currency: with another currency their figures are 0 and `expensesApply` is
// false (in cash, that currency's adjustments still count: they are its own). An incomplete expense (no exchange rate
// yet) adds nothing and is counted in `incompleteExpenses`, never as 0.
//
// Receivables and payables are as of today (not the period), as the invoice and expense lists compute them: the same
// SQL (`paymentState`, `overdueOn`), so `overdue` here is what the lists show with `paymentStatus=overdue` and
// `payment=overdue`. Balances come from `treasury.ts`.
//
// Whether anything happened is said from records, never from amounts (UI review round 5): `hasActivity` counts the
// period's records (an invoice and a credit note that cancel each other out are two records), and `firstSteps` says the
// company has never recorded anything at all (no invoice, expense, payment or treasury movement ever, and no account
// with an opening balance), whatever the period or the currency asked.
import { and, desc, eq, isNull, sql } from 'drizzle-orm'
import { z } from 'zod'
import { snapshot, type DbOrTx } from '../../database'
import { expenses, invoices, legalEntities } from '../../database/schema'
import type { Actor } from '../access/actor'
import { fail, notFound } from '../errors'
import { fromCents, toCents } from '../../../shared/utils/money'
import { lastDayOf, monthCount, monthIndex, monthOfIndex } from '../../../shared/utils/tz'
import { id, yearMonth } from '../../utils/schemas'
import { requireAccounting } from './access'
import { depreciationByMonth } from './assets'
import { today } from './documents'
import { countedExpenses, expenseCostSql, investmentsOf, paidAmountSql, paidExpenses, recordedExpenses } from './expense-exports'
import { overdueOn } from './expenses'
import { paymentState } from './payments'
import { accountBalances } from './treasury'

export const DASHBOARD_BASES = ['accrual', 'cash'] as const
/** Longest period: three years of months. */
export const MAX_DASHBOARD_MONTHS = 36
/** How many rows `latest` gives of each kind, and how many clients `incomeByClient` names before «others». */
const LATEST = 5
const TOP_CLIENTS = 5
/** Overdue age buckets, in days past the due date (the last one is open-ended). */
const AGING = [[1, 30], [31, 60], [61, 90], [91, null]] as const

export const DashboardQuery = z.object({
  legalEntityId: id.optional().meta({ description: 'The company (default: the first active one by name; 404 not_found if there is none)' }),
  from: yearMonth.optional().meta({ description: 'First month, YYYY-MM (default: January of `to`\'s year)' }),
  to: yearMonth.optional().meta({ description: 'Last month, YYYY-MM (default: the current month). At most 36 months from `from`, both included: else 400 invalid_month_range' }),
  basis: z.enum(DASHBOARD_BASES).optional().meta({ description: 'accrual (default): invoices and expenses by document date, with depreciation · cash: payments and paid expenses by the day the money moved, with account adjustments' }),
  currency: z.string().regex(/^[A-Z]{3}$/).optional().meta({ description: 'ISO 4217 code (default: the company\'s). Nothing is converted: the figures are of this currency only' }),
})

const cents = (v: string | null | undefined) => (v == null ? 0n : toCents(v))
const money = (c: bigint) => fromCents(c)

type MonthRow = { month: string, source: string, amount: string | null, n: number }

/** GET /accounting/dashboard. */
export async function accountingDashboard(actor: Actor, q: z.output<typeof DashboardQuery>) {
  requireAccounting(actor)
  return snapshot(async (db) => {
    const day = await today(db)
    const entity = await entityOf(db, q.legalEntityId)
    const to = q.to ?? day.slice(0, 7)
    const from = q.from ?? `${to.slice(0, 4)}-01`
    const span = monthCount(from, to)
    if (span < 1 || span > MAX_DASHBOARD_MONTHS) fail(400, 'invalid_month_range')
    const basis = q.basis ?? 'accrual'
    const currency = q.currency ?? entity.currency
    const expensesApply = currency === entity.currency
    const range = { le: entity.id, from: `${from}-01`, to: lastDayOf(to), currency }
    const months = Array.from({ length: span }, (_, k) => monthOfIndex(monthIndex(from) + k))

    const flows = await monthlyFlows(db, range, expensesApply)
    const depreciation = expensesApply ? await depreciationByMonth(db, entity.id, from, to) : { months: new Map<string, bigint>(), unknownCount: 0 }
    const investments = expensesApply ? await investmentsOf(db, entity.id, range.from, range.to) : { count: 0, cost: '0.00' }
    const of = flows.of

    const sum = { income: 0n, expenses: 0n, depreciation: 0n, cashIn: 0n, cashOut: 0n, adjustmentsIn: 0n, adjustmentsOut: 0n, personnel: 0n, distributions: 0n }
    // Anything at all in the period, by either basis: records (whatever their amounts add up to), or depreciation.
    let moved = flows.records + flows.incomplete.accrual + flows.incomplete.cash + depreciation.unknownCount > 0
    const monthRows = months.map((month) => {
      const accrualIncome = of('invoices', month)
      const dep = depreciation.months.get(month) ?? 0n
      const accrualExpenses = of('expenses', month) + of('personnel', month) + dep
      const adjIn = of('adjustments_in', month)
      const adjOut = of('adjustments_out', month)
      const cashIn = of('payments', month) + adjIn
      const cashOut = of('paid_expenses', month) + of('paid_payrolls', month) + adjOut
      const income = basis === 'accrual' ? accrualIncome : cashIn
      const spent = basis === 'accrual' ? accrualExpenses : cashOut
      sum.income += income
      sum.expenses += spent
      sum.depreciation += dep
      sum.cashIn += cashIn
      sum.cashOut += cashOut
      sum.adjustmentsIn += adjIn
      sum.adjustmentsOut += adjOut
      sum.personnel += basis === 'accrual' ? of('personnel', month) : of('paid_payrolls', month)
      sum.distributions += basis === 'accrual' ? of('distributions', month) : of('paid_distributions', month)
      if (dep) moved = true
      const accrualCount = flows.count(['invoices', 'expenses', 'personnel'], month)
      const cashCount = flows.count(['payments', 'paid_expenses', 'paid_payrolls', 'adjustments_in', 'adjustments_out'], month)
      return {
        month, income: money(income), expenses: money(spent), result: money(income - spent), cashIn: money(cashIn), cashOut: money(cashOut), net: money(cashIn - cashOut),
        accrualCount, cashCount,
      }
    })
    const accrual = basis === 'accrual'
    const categories = expensesApply ? await byCategory(db, range, basis) : []

    return {
      legalEntity: { id: entity.id, name: entity.name, currency: entity.currency },
      from, to, basis, currency, today: day, expensesApply,
      figures: {
        income: money(sum.income), expenses: money(sum.expenses), result: money(sum.income - sum.expenses),
        depreciation: accrual ? money(sum.depreciation) : null,
        investments: accrual ? fromCents(cents(investments.cost)) : null,
        adjustmentsIn: accrual ? null : money(sum.adjustmentsIn),
        adjustmentsOut: accrual ? null : money(sum.adjustmentsOut),
        personnel: expensesApply ? money(sum.personnel) : null,
        distributions: expensesApply ? money(sum.distributions) : null,
        // The records' part of `expenses` (what the categories add up to), so the home can say what is apart.
        recordedExpenses: expensesApply ? money(categories.reduce((s, c) => s + toCents(c.amount), 0n)) : null,
      },
      // The cash flow's totals, always cash whatever the basis (accounting-home-glance): «Entrades − Sortides = Resultat».
      cashTotals: { in: money(sum.cashIn), out: money(sum.cashOut), net: money(sum.cashIn - sum.cashOut) },
      hasActivity: moved,
      firstSteps: await nothingYet(db, entity.id),
      incompleteExpenses: expensesApply ? flows.incomplete[basis] : 0,
      unknownDepreciation: accrual ? depreciation.unknownCount : 0,
      months: monthRows,
      receivables: await receivables(db, entity.id, currency, day),
      payables: await payables(db, entity.id, entity.currency, day),
      expensesByCategory: categories,
      incomeByClient: await byClient(db, range, basis),
      accounts: orderAccounts(await accountBalances(db, entity.id, day), currency),
      unassigned: await unassigned(db, range),
      latest: await latest(db, entity.id, currency, expensesApply, day),
      currencies: await currenciesOf(db, entity.id, entity.currency),
    }
  })
}

async function entityOf(db: DbOrTx, legalEntityId?: string) {
  const cols = { id: legalEntities.id, name: legalEntities.name, currency: legalEntities.currency }
  if (legalEntityId) {
    const [e] = await db.select(cols).from(legalEntities).where(eq(legalEntities.id, legalEntityId))
    return e ?? notFound()
  }
  // The first active company by name (the order of the selector); with none active, the first one.
  const [first] = await db.select(cols).from(legalEntities).orderBy(desc(legalEntities.active), legalEntities.name, legalEntities.id).limit(1)
  return first ?? notFound()
}

type Range = { le: string, from: string, to: string, currency: string }

// What each basis counts, once (the figures, the months, the categories and the clients group the same rows):
/** Accrual income: issued invoices and credit notes (`i`) of the currency by invoice date, cancelled ones too. */
const accrualInvoices = (r: Range) => sql`i.legal_entity_id = ${r.le} and i.currency = ${r.currency} and i.status in ('issued', 'cancelled')
       and i.issue_date between ${r.from}::date and ${r.to}::date`
/** Cash income: payments (`p`) of the company's invoices (`i`) of the currency by payment date. */
const cashPayments = (r: Range) => sql`i.legal_entity_id = ${r.le} and i.currency = ${r.currency} and p.paid_on between ${r.from}::date and ${r.to}::date`

/**
 * Every flow of the period by month and source, in one query: `invoices` (accrual income), `expenses` and `personnel`
 * (accrual cost), `payments`, `paid_expenses`, `paid_payrolls`, `adjustments_in` and `adjustments_out` (cash;
 * `adjustments_out` positive), and `distributions` (gross) and `paid_distributions` (net, counted once, as
 * `distributions`), which are no expense. The expense, payroll and distribution sources only with the company's
 * currency (they exist only in it). Also how many expenses are incomplete in each basis.
 */
async function monthlyFlows(db: DbOrTx, r: Range, expensesApply: boolean) {
  const month = (c: unknown) => sql`to_char(${c}, 'YYYY-MM')`
  const expenseSources = expensesApply
    ? sql`
      union all
      select ${month(expenses.issueDate)}, 'expenses', sum(${expenseCostSql})::text, count(*)::int
        from ${expenses} where ${countedExpenses(r.le, r.from, r.to)} group by 1
      union all
      select ${month(expenses.paidOn)}, 'paid_expenses', sum(${paidAmountSql})::text, count(${paidAmountSql})::int
        from ${expenses} where ${paidExpenses(r.le, r.from, r.to)} group by 1
      union all
      select to_char(r.period, 'YYYY-MM'), 'personnel', sum(r.gross + r.employer_cass)::text, count(*)::int
        from payrolls r where r.legal_entity_id = ${r.le} and r.period between ${r.from}::date and ${r.to}::date group by 1
      union all
      select to_char(r.paid_on, 'YYYY-MM'), 'paid_payrolls', sum(r.net)::text, count(*)::int
        from payrolls r where r.legal_entity_id = ${r.le} and r.paid_on between ${r.from}::date and ${r.to}::date group by 1
      union all
      select to_char(d.paid_on, 'YYYY-MM'), 'distributions', sum(d.gross)::text, count(*)::int
        from distributions d where d.legal_entity_id = ${r.le} and d.paid_on between ${r.from}::date and ${r.to}::date group by 1
      union all
      select to_char(d.paid_on, 'YYYY-MM'), 'paid_distributions', sum(d.net)::text, 0
        from distributions d where d.legal_entity_id = ${r.le} and d.paid_on between ${r.from}::date and ${r.to}::date group by 1
      union all
      select null, 'incomplete_accrual', null, count(*)::int
        from ${expenses} where ${and(recordedExpenses(r.le, r.from, r.to), isNull(expenses.total))}
      union all
      select null, 'incomplete_cash', null, count(*)::int
        from ${expenses} where ${paidExpenses(r.le, r.from, r.to)} and ${paidAmountSql} is null`
    : sql``
  const { rows } = await db.execute<MonthRow>(sql`
    select to_char(i.issue_date, 'YYYY-MM') as month, 'invoices' as source, sum(i.net_total)::text as amount, count(*)::int as n
      from invoices i where ${accrualInvoices(r)} group by 1
    union all
    select to_char(p.paid_on, 'YYYY-MM'), 'payments', sum(p.amount)::text, count(*)::int
      from invoice_payments p join invoices i on i.id = p.invoice_id where ${cashPayments(r)} group by 1
    union all
    select to_char(m.moved_on, 'YYYY-MM'), case when m.amount > 0 then 'adjustments_in' else 'adjustments_out' end, abs(sum(m.amount))::text, count(*)::int
      from treasury_movements m join bank_accounts a on a.id = m.account_id
     where m.legal_entity_id = ${r.le} and m.kind = 'adjustment' and a.currency = ${r.currency}
       and m.moved_on between ${r.from}::date and ${r.to}::date
     group by 1, 2
    ${expenseSources}`)
  const amounts = new Map<string, bigint>()
  const counts = new Map<string, number>()
  const incomplete = { accrual: 0, cash: 0 }
  let records = 0
  for (const row of rows) {
    if (row.source === 'incomplete_accrual') incomplete.accrual = row.n
    else if (row.source === 'incomplete_cash') incomplete.cash = row.n
    else {
      amounts.set(`${row.source}|${row.month}`, cents(row.amount))
      counts.set(`${row.source}|${row.month}`, row.n)
      records += row.n
    }
  }
  return {
    of: (source: string, month: string) => amounts.get(`${source}|${month}`) ?? 0n,
    /** How many records of these sources the month has (whatever their amounts add up to). */
    count: (sources: string[], month: string) => sources.reduce((n, s) => n + (counts.get(`${s}|${month}`) ?? 0), 0),
    records, incomplete,
  }
}

/** The company has never recorded anything: no invoice or credit note (drafts too), expense, payment, treasury
 *  movement, payroll or distribution, in any currency, and no account with an opening balance. */
async function nothingYet(db: DbOrTx, legalEntityId: string) {
  const { rows } = await db.execute<{ any: boolean }>(sql`
    select exists (select 1 from invoices where legal_entity_id = ${legalEntityId})
        or exists (select 1 from expenses where legal_entity_id = ${legalEntityId})
        or exists (select 1 from treasury_movements where legal_entity_id = ${legalEntityId})
        or exists (select 1 from payrolls where legal_entity_id = ${legalEntityId})
        or exists (select 1 from distributions where legal_entity_id = ${legalEntityId})
        or exists (select 1 from bank_accounts where legal_entity_id = ${legalEntityId} and opening_balance <> 0) as any`)
  return !rows[0]!.any
}

/**
 * The accounts as the home lists them (UI review round 5): the company's default account first, then those below zero,
 * then those of the chosen currency and then the others, each by the size of its balance (largest first); by name on a
 * tie. The flag that orders them is not returned.
 */
function orderAccounts(accounts: Awaited<ReturnType<typeof accountBalances>>, currency: string) {
  const abs = (c: bigint) => (c < 0n ? -c : c)
  const rank = (a: (typeof accounts)[number]) => (a.isDefault ? 0 : toCents(a.balance) < 0n ? 1 : a.currency === currency ? 2 : 3)
  return [...accounts]
    .sort((a, b) => {
      const r = rank(a) - rank(b)
      if (r) return r
      const d = abs(toCents(b.balance)) - abs(toCents(a.balance))
      return d > 0n ? 1 : d < 0n ? -1 : a.name.localeCompare(b.name, 'ca') || a.id.localeCompare(b.id)
    })
    .map(a => ({ id: a.id, name: a.name, kind: a.kind, currency: a.currency, balance: a.balance }))
}

/**
 * Rows grouped by age (`late`: days past the due date, null or < 1 = not due yet; `n` documents adding up `amount`)
 * into open, overdue and the overdue age buckets.
 */
function outstanding(rows: { amount: string, late: number | null, n: number }[]) {
  let open = 0n
  let openCount = 0
  let overdue = 0n
  let overdueCount = 0
  const aging = AGING.map(([fromDays, toDays]) => ({ fromDays, toDays: toDays as number | null, amount: 0n, count: 0 }))
  for (const r of rows) {
    const c = toCents(r.amount)
    const late = r.late ?? 0
    if (late < 1) {
      open += c
      openCount += r.n
      continue
    }
    overdue += c
    overdueCount += r.n
    const bucket = aging.find(x => late >= x.fromDays && (x.toDays === null || late <= x.toDays))!
    bucket.amount += c
    bucket.count += r.n
  }
  return {
    total: money(open + overdue), count: openCount + overdueCount, open: money(open), openCount, overdue: money(overdue), overdueCount,
    aging: aging.map(x => ({ ...x, amount: money(x.amount) })),
  }
}

/**
 * What the issued invoices of a currency still owe today, by days past their due date (grouped in SQL: one row per
 * distinct age). Pending and overdue are the invoice list's (`paymentState`).
 */
async function receivables(db: DbOrTx, legalEntityId: string, currency: string, day: string) {
  const s = paymentState(day)
  const { rows } = await db.execute<{ amount: string, late: number | null, n: number }>(sql`
    with r as (
      select ${s.pendingTotal} as pending, case when ${s.overdue} then ${day}::date - ${invoices.dueDate} end as late
        from ${invoices}
       where ${invoices.legalEntityId} = ${legalEntityId} and ${invoices.currency} = ${currency} and ${invoices.kind} = 'invoice' and ${invoices.status} = 'issued')
    select sum(pending)::text as amount, late, count(*)::int as n from r where pending > 0 group by late`)
  return { currency, ...outstanding(rows) }
}

/**
 * What the company owes today: `payable` of the recorded, not archived, unpaid expenses (company currency), overdue by
 * the expense list's rule (`overdueOn`: a due date before today; none = open). Incomplete ones (no amount yet) are
 * counted apart.
 */
async function payables(db: DbOrTx, legalEntityId: string, currency: string, day: string) {
  const unpaid = and(recordedExpenses(legalEntityId), isNull(expenses.paidOn))
  const { rows } = await db.execute<{ amount: string, late: number | null, n: number }>(sql`
    select sum(${expenses.payable})::text as amount, case when ${overdueOn(day)} then ${day}::date - ${expenses.dueDate} end as late, count(*)::int as n
      from ${expenses} where ${unpaid} and ${expenses.payable} is not null group by 2`)
  const { rows: [inc] } = await db.execute<{ n: number }>(sql`select count(*)::int as n from ${expenses} where ${unpaid} and ${expenses.payable} is null`)
  return { currency, ...outstanding(rows), incompleteCount: inc!.n }
}

/**
 * Expenses of the period per expense category (the basis's amount), and the payrolls as one «personnel» row (accrual:
 * gross + employer CASS by month; cash: the net paid), largest first; rows with nothing left out.
 */
async function byCategory(db: DbOrTx, r: Range, basis: typeof DASHBOARD_BASES[number]) {
  const query = basis === 'accrual'
    ? sql`select c.id, c.name, sum(${expenseCostSql})::text as amount
            from ${expenses} join expense_categories c on c.id = ${expenses.categoryId}
           where ${countedExpenses(r.le, r.from, r.to)} group by c.id, c.name
          union all
          select null, null, sum(p.gross + p.employer_cass)::text from payrolls p
           where p.legal_entity_id = ${r.le} and p.period between ${r.from}::date and ${r.to}::date`
    : sql`select c.id, c.name, sum(${paidAmountSql})::text as amount
            from ${expenses} join expense_categories c on c.id = ${expenses.categoryId}
           where ${paidExpenses(r.le, r.from, r.to)} and ${paidAmountSql} is not null group by c.id, c.name
          union all
          select null, null, sum(p.net)::text from payrolls p
           where p.legal_entity_id = ${r.le} and p.paid_on between ${r.from}::date and ${r.to}::date`
  const { rows } = await db.execute<{ id: string | null, name: string | null, amount: string | null }>(sql`
    select * from (${query}) t where coalesce(amount::numeric, 0) <> 0 order by amount::numeric desc, id is null, name, id`)
  return rows.map(c => (c.id
    ? { kind: 'category' as const, category: { id: c.id, name: c.name! }, amount: fromCents(toCents(c.amount!)) }
    : { kind: 'personnel' as const, category: null, amount: fromCents(toCents(c.amount!)) }))
}

/** Income of the period per client (the basis's amount), the first five by amount and the rest as one «others» row. */
async function byClient(db: DbOrTx, r: Range, basis: typeof DASHBOARD_BASES[number]) {
  const query = basis === 'accrual'
    ? sql`select i.client_id, sum(i.net_total) as amount from invoices i where ${accrualInvoices(r)} group by i.client_id`
    : sql`select i.client_id, sum(p.amount) as amount
            from invoice_payments p join invoices i on i.id = p.invoice_id where ${cashPayments(r)} group by i.client_id`
  const { rows } = await db.execute<{ client_id: string | null, name: string | null, amount: string }>(sql`
    with t as (select x.client_id, x.amount, c.name, row_number() over (order by x.amount desc, c.name, x.client_id) as k
                 from (${query}) x join client_accounts c on c.id = x.client_id where x.amount <> 0)
    select client_id, name, amount::text from t where k <= ${TOP_CLIENTS}
    union all
    select null, null, sum(amount)::text from t where k > ${TOP_CLIENTS} having count(*) > 0`)
  return rows.map(c => ({ clientId: c.client_id, name: c.name, amount: fromCents(toCents(c.amount)) }))
}

/**
 * Payments and paid expenses of the period that went to no account (they move no balance), and the currencies they are
 * in (payments: the invoice's; expenses: the document's), so the notice can say its scope (UI review round 6).
 */
async function unassigned(db: DbOrTx, r: Range) {
  const { rows: [u] } = await db.execute<{ payments: number, expenses: number, currencies: string[] }>(sql`
    with p as (select i.currency from invoice_payments p join invoices i on i.id = p.invoice_id
                where i.legal_entity_id = ${r.le} and p.bank_account_id is null and p.paid_on between ${r.from}::date and ${r.to}::date),
         e as (select ${expenses.currency} as currency from ${expenses} where ${paidExpenses(r.le, r.from, r.to)} and ${expenses.bankAccountId} is null)
    select (select count(*) from p)::int as payments, (select count(*) from e)::int as expenses,
           coalesce((select array_agg(distinct c order by c) from (select currency as c from p union select currency from e) x), '{}')::text[] as currencies`)
  return { payments: u!.payments, expenses: u!.expenses, currencies: u!.currencies.map(c => c.trim()) }
}

/**
 * The last issued invoices and credit notes (by invoice date, with what is still to collect: the same SQL as the invoice
 * list) and payments (by payment date) of the currency, and the last recorded expenses (by document date; only in the
 * company's currency).
 */
async function latest(db: DbOrTx, legalEntityId: string, currency: string, expensesApply: boolean, day: string) {
  const s = paymentState(day)
  const { rows: docs } = await db.execute<{ id: string, kind: 'invoice' | 'credit_note', number: string, issue_date: string, name: string | null, total: string, pending: string | null, status: string, payment_status: string | null, overdue: boolean }>(sql`
    select ${invoices.id} as id, ${invoices.kind} as kind, ${invoices.number} as number, ${invoices.issueDate}::text as issue_date,
           ${invoices.clientSnapshot}->>'name' as name, ${invoices.total}::text as total, ${s.pendingTotal}::text as pending, ${invoices.status} as status,
           ${s.paymentStatus} as payment_status, ${s.overdue} as overdue
      from ${invoices}
     where ${invoices.legalEntityId} = ${legalEntityId} and ${invoices.currency} = ${currency} and ${invoices.status} in ('issued', 'cancelled')
     order by ${invoices.issueDate} desc, ${invoices.issuedAt} desc, ${invoices.id} desc limit ${LATEST}`)
  const { rows: pays } = await db.execute<{ id: string, invoice_id: string, number: string, paid_on: string, name: string | null, amount: string, method: string }>(sql`
    select p.id, i.id as invoice_id, i.number, p.paid_on::text as paid_on, i.client_snapshot->>'name' as name, p.amount::text as amount, p.method
      from invoice_payments p join invoices i on i.id = p.invoice_id
     where i.legal_entity_id = ${legalEntityId} and i.currency = ${currency}
     order by p.paid_on desc, p.created_at desc, p.id desc limit ${LATEST}`)
  const { rows: spent } = expensesApply
    ? await db.execute<{ id: string, number: string, issue_date: string, name: string, total: string | null, state: 'paid' | 'pending' | 'overdue' }>(sql`
      select ${expenses.id} as id, ${expenses.registerNumber} as number, ${expenses.issueDate}::text as issue_date,
             coalesce(s.name, ${expenses.description}, c.name) as name, ${expenses.total}::text as total,
             case when ${expenses.paidOn} is not null then 'paid' when ${overdueOn(day)} then 'overdue' else 'pending' end as state
        from ${expenses} join expense_categories c on c.id = ${expenses.categoryId} left join suppliers s on s.id = ${expenses.supplierId}
       where ${recordedExpenses(legalEntityId)}
       order by ${expenses.issueDate} desc, ${expenses.createdAt} desc, ${expenses.id} desc limit ${LATEST}`)
    : { rows: [] }
  return {
    invoices: docs.map(d => ({
      id: d.id, kind: d.kind, number: d.number, date: d.issue_date, name: d.name, amount: fromCents(toCents(d.total)),
      pending: d.pending === null ? null : fromCents(toCents(d.pending)),
      state: (d.status === 'cancelled' ? 'cancelled' : d.kind === 'credit_note' ? 'issued' : d.overdue ? 'overdue' : d.payment_status!) as 'unpaid' | 'partial' | 'paid' | 'overdue' | 'cancelled' | 'issued',
    })),
    expenses: spent.map(e => ({ id: e.id, number: e.number, date: e.issue_date, name: e.name, amount: e.total === null ? null : fromCents(toCents(e.total)), state: e.state })),
    payments: pays.map(p => ({ id: p.id, invoiceId: p.invoice_id, number: p.number, date: p.paid_on, name: p.name, amount: fromCents(toCents(p.amount)), method: p.method })),
  }
}

/** Currencies the dashboard can be read in: those of the company's issued invoices and active accounts, and its own. */
async function currenciesOf(db: DbOrTx, legalEntityId: string, own: string) {
  const { rows } = await db.execute<{ currency: string }>(sql`
    select currency from invoices where legal_entity_id = ${legalEntityId} and status <> 'draft'
    union select currency from bank_accounts where legal_entity_id = ${legalEntityId} and active
    union select ${own}::char(3)
    order by 1`)
  return rows.map(r => r.currency.trim())
}

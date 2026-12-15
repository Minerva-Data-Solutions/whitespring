// Treasury accounts: balances and movements (accounting-treasury OR-3, spec «Moviments» and «Saldo»). This module owns
// what an account holds; the dashboard (OR-4) reads it through `accountBalances` and `accountMovements`.
//
// The movements of an account are read from their own rows, never copied (one SQL UNION ALL):
//   payment       a payment received for an invoice with `bank_account_id` = the account (+ amount, the invoice's currency)
//   expense       a recorded, non-archived expense paid from the account (− `charged_amount` if given, else − `payable`;
//                 both in the company's currency)
//   transfer_out  a transfer leaving the account (− amount)
//   transfer_in   a transfer arriving to the account (+ amount)
//   adjustment    an adjustment of the account (signed amount: fees, contributions, corrections)
//   payroll       a payroll paid from the account (− net; v0.41.0, payroll-dividends 9)
//   distribution  a distribution to a partner paid from the account (− net; payroll-dividends 11)
// Nothing is converted: a movement whose amount is not in the account's currency (a payment of an invoice in another
// currency; a paid expense when the account is not in the company's currency, or an incomplete expense without a
// known amount) does not add to it and is counted apart (`currencyMismatch`). A movement dated before the account's
// `opening_date` does not count either and is counted apart (`beforeOpening`).
//
// Balance at a day = `opening_balance` + the movements that count from `opening_date` to that day (a day before the
// opening date: the opening balance). Sums are numeric in PostgreSQL; the running balance is added up in BigInt cents.
//
// Manual movements (transfers and adjustments) are written by anyone with the accounting flag, agents included, with
// no approval: they record what happened, they move no money. They are never edited: deleted (a confirmed action) and
// made again. Audited with the kind, the accounts and the day, never the amount nor the concept.
import { and, eq, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, snapshot, type DbOrTx } from '../../database'
import { bankAccounts, expenses, legalEntities, TREASURY_MOVEMENT_KINDS, treasuryMovements } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { csvOf } from '../exports'
import { onceByKey } from '../idempotency'
import { fromCents, toCents } from '../../../shared/utils/money'
import { addDays } from '../../../shared/utils/tz'
import { dateOnly, exportFormat, id, signedMoney } from '../../utils/schemas'
import { requireAccounting } from './access'
import { checkDayRange, today } from './documents'
import { paidAmountSql, recordedExpense } from './expense-exports'

export const MOVEMENT_TYPES = ['payment', 'expense', 'transfer_out', 'transfer_in', 'adjustment', 'payroll', 'distribution'] as const
/** The record a movement comes from, when it is not a manual one. */
export type MovementDocumentKind = 'invoice' | 'expense' | 'payroll' | 'distribution'
export type MovementType = typeof MOVEMENT_TYPES[number]

/** Default range: the last 90 days up to today. */
export const DEFAULT_RANGE_DAYS = 90

// ---- input

export const MovementsQuery = z.object({
  from: dateOnly.optional().meta({ description: 'First day, YYYY-MM-DD (default: 89 days before `to`, so 90 days)' }),
  to: dateOnly.optional().meta({ description: 'Last day, YYYY-MM-DD (default today; on or after `from`, at most 366 days counting both: else 400 invalid_date_range)' }),
})
export const MovementsExportQuery = MovementsQuery.extend({ format: exportFormat })

export const TreasuryMovementInput = z.object({
  kind: z.enum(TREASURY_MOVEMENT_KINDS).meta({ description: 'transfer: money moved between two accounts of the company · adjustment: a fee, a contribution, a tax paid or a correction of one account' }),
  accountId: id.meta({ description: 'Adjustment: the account. Transfer: the account the money leaves' }),
  toAccountId: id.nullish().meta({ description: 'Transfer only: the account the money arrives to (same company and currency, not the same account)' }),
  movedOn: dateOnly.optional().meta({ description: 'The day it happened, YYYY-MM-DD (default today; never in the future: 400 moved_on_future)' }),
  amount: signedMoney.meta({ description: 'Decimal string in the account\'s currency. Transfer: greater than 0. Adjustment: with sign (− takes money out, e.g. "-12.50" for a bank fee), never 0' }),
  concept: z.string().trim().max(200).nullish().transform(v => (v === '' ? null : v)).meta({ description: 'What it was; required for an adjustment' }),
}).superRefine((b, ctx) => {
  const cents = toCents(b.amount)
  if (b.kind === 'transfer') {
    if (!b.toAccountId) ctx.addIssue({ code: 'custom', path: ['toAccountId'], message: 'required for a transfer' })
    if (cents <= 0n) ctx.addIssue({ code: 'custom', path: ['amount'], message: 'must be greater than 0' })
  }
  else {
    if (b.toAccountId) ctx.addIssue({ code: 'custom', path: ['toAccountId'], message: 'only for a transfer' })
    if (cents === 0n) ctx.addIssue({ code: 'custom', path: ['amount'], message: 'must not be 0' })
    if (!b.concept) ctx.addIssue({ code: 'custom', path: ['concept'], message: 'required for an adjustment' })
  }
})

// ---- the movements of some accounts, in SQL

/**
 * Every movement of the accounts `scope` selects (a subquery of `bank_accounts.id`), signed in the account's view.
 * `in_currency` says whether its amount is in the account's currency (else it does not add up).
 */
const moves = (scope: SQL) => sql`
  select p.bank_account_id as account_id, 'payment' as type, p.id, p.paid_on as moved_on, p.created_at,
         p.amount as amount, (i.currency = a.currency) as in_currency,
         i.client_snapshot->>'name' as concept, 'invoice' as doc_kind, i.id as doc_id, i.number as doc_number, null::uuid as counter_id
    from invoice_payments p
    join invoices i on i.id = p.invoice_id
    join bank_accounts a on a.id = p.bank_account_id
   where p.bank_account_id in (${scope})
  union all
  select ${expenses.bankAccountId}, 'expense', ${expenses.id}, ${expenses.paidOn}, ${expenses.createdAt},
         -${paidAmountSql}, (a.currency = le.currency and ${paidAmountSql} is not null),
         coalesce(s.name, ${expenses.description}, c.name), 'expense', ${expenses.id}, ${expenses.registerNumber}, null::uuid
    from ${expenses}
    join bank_accounts a on a.id = ${expenses.bankAccountId}
    join legal_entities le on le.id = a.legal_entity_id
    join expense_categories c on c.id = ${expenses.categoryId}
    left join suppliers s on s.id = ${expenses.supplierId}
   where ${expenses.bankAccountId} in (${scope}) and ${recordedExpense} and ${expenses.paidOn} is not null
  union all
  select m.account_id, case m.kind when 'transfer' then 'transfer_out' else 'adjustment' end, m.id, m.moved_on, m.created_at,
         case m.kind when 'transfer' then -m.amount else m.amount end, true,
         m.concept, null, null::uuid, null, m.to_account_id
    from treasury_movements m
   where m.account_id in (${scope})
  union all
  select m.to_account_id, 'transfer_in', m.id, m.moved_on, m.created_at, m.amount, true,
         m.concept, null, null::uuid, null, m.account_id
    from treasury_movements m
   where m.to_account_id in (${scope})
  union all
  select r.bank_account_id, 'payroll', r.id, r.paid_on, r.created_at, -r.net, (a.currency = le.currency),
         e.name, 'payroll', r.id, to_char(r.period, 'YYYY-MM'), null::uuid
    from payrolls r
    join employees e on e.id = r.employee_id
    join bank_accounts a on a.id = r.bank_account_id
    join legal_entities le on le.id = r.legal_entity_id
   where r.bank_account_id in (${scope}) and r.paid_on is not null
  union all
  select d.bank_account_id, 'distribution', d.id, d.paid_on, d.created_at, -d.net, (a.currency = le.currency),
         p.name, 'distribution', d.id, null, null::uuid
    from distributions d
    join partners p on p.id = d.partner_id
    join bank_accounts a on a.id = d.bank_account_id
    join legal_entities le on le.id = d.legal_entity_id
   where d.bank_account_id in (${scope})`

type BalanceRow = { id: string, balance: string, beforeOpening: number, currencyMismatch: number }

/** Balance at `on` of the accounts `where` selects (on `bank_accounts b`), with what does not count (all time). One query. */
async function balanceRows(db: DbOrTx, where: SQL, on: string): Promise<BalanceRow[]> {
  const scope = sql`select b.id from bank_accounts b where ${where}`
  const { rows } = await db.execute<{ id: string, balance: string, before_opening: number, currency_mismatch: number }>(sql`
    with moves as (${moves(scope)})
    select a.id,
           (a.opening_balance + coalesce(sum(m.amount) filter (where m.in_currency and m.moved_on >= a.opening_date and m.moved_on <= ${on}::date), 0))::text as balance,
           (count(m.id) filter (where m.moved_on < a.opening_date))::int as before_opening,
           (count(m.id) filter (where m.moved_on >= a.opening_date and not m.in_currency))::int as currency_mismatch
      from bank_accounts a
      left join moves m on m.account_id = a.id
     where a.id in (${scope})
     group by a.id`)
  return rows.map(r => ({ id: r.id, balance: fromCents(toCents(r.balance)), beforeOpening: r.before_opening, currencyMismatch: r.currency_mismatch }))
}

const ofCompany = (legalEntityId: string) => sql`b.legal_entity_id = ${legalEntityId}`
const ofAccount = (accountId: string) => sql`b.id = ${accountId}`

/** Balance (at `on`), `beforeOpening` and `currencyMismatch` of every account of a company, archived ones too, by id. */
export async function companyBalances(db: DbOrTx, legalEntityId: string, on: string) {
  return new Map((await balanceRows(db, ofCompany(legalEntityId), on)).map(r => [r.id, r]))
}

/**
 * For the dashboard (OR-4): every active account of a company (any kind and currency), by name, with its balance at
 * `on` in its own currency, and whether it is the company's default account (the dashboard orders by it).
 */
export async function accountBalances(db: DbOrTx, legalEntityId: string, on: string) {
  const accounts = await db.select({ id: bankAccounts.id, name: bankAccounts.name, kind: bankAccounts.kind, currency: bankAccounts.currency, isDefault: bankAccounts.isDefault })
    .from(bankAccounts).where(and(eq(bankAccounts.legalEntityId, legalEntityId), eq(bankAccounts.active, true)))
    .orderBy(bankAccounts.name, bankAccounts.id)
  const balances = await companyBalances(db, legalEntityId, on)
  return accounts.map(a => ({ ...a, balance: balances.get(a.id)!.balance }))
}

export type AccountMovement = {
  type: MovementType, id: string, date: string, amount: string, balance: string, concept: string | null,
  document: { kind: MovementDocumentKind, id: string, number: string | null } | null,
  counterAccount: { id: string, name: string } | null, createdAt: Date,
}

/**
 * The movements of an account that count (from its opening date, in its currency) between `from` and `to`, oldest
 * first (day, then when they were entered), each with the balance after it; `balanceBefore` is the balance at the end
 * of the day before `from` and `balanceAfter` the one at the end of `to`. Read it inside a snapshot.
 */
export async function accountMovements(db: DbOrTx, accountId: string, from: string, to: string) {
  const [before] = await balanceRows(db, ofAccount(accountId), addDays(from, -1))
  if (!before) notFound()
  const { rows } = await db.execute<{ type: MovementType, id: string, moved_on: string, created_at: Date, amount: string, concept: string | null, doc_kind: MovementDocumentKind | null, doc_id: string | null, doc_number: string | null, counter_id: string | null, counter_name: string | null }>(sql`
    with moves as (${moves(sql`select ${accountId}::uuid`)})
    select m.type, m.id, m.moved_on::text as moved_on, m.created_at, m.amount::text as amount, m.concept,
           m.doc_kind, m.doc_id, m.doc_number, m.counter_id, ca.name as counter_name
      from moves m
      join bank_accounts a on a.id = m.account_id
      left join bank_accounts ca on ca.id = m.counter_id
     where m.in_currency and m.moved_on >= a.opening_date and m.moved_on between ${from}::date and ${to}::date
     order by m.moved_on, m.created_at, m.id`)
  let running = toCents(before!.balance)
  const movements: AccountMovement[] = rows.map((r) => {
    const amount = toCents(r.amount)
    running += amount
    return {
      type: r.type, id: r.id, date: r.moved_on, amount: fromCents(amount), balance: fromCents(running), concept: r.concept,
      document: r.doc_kind && r.doc_id ? { kind: r.doc_kind, id: r.doc_id, number: r.doc_number } : null,
      counterAccount: r.counter_id ? { id: r.counter_id, name: r.counter_name! } : null,
      createdAt: new Date(r.created_at),
    }
  })
  return { balanceBefore: before!.balance, balanceAfter: fromCents(running), movements }
}

/**
 * Whether anything moves through an account (a payment, an expense paid from it — archived or to confirm too —, a
 * transfer, an adjustment, a paid payroll or a distribution): its currency is then fixed, or what is there would add up in another currency.
 */
export async function accountHasMovements(db: DbOrTx, accountId: string) {
  const { rows } = await db.execute<{ used: boolean }>(sql`select (
    exists (select 1 from invoice_payments where bank_account_id = ${accountId})
    or exists (select 1 from expenses where bank_account_id = ${accountId})
    or exists (select 1 from treasury_movements where account_id = ${accountId} or to_account_id = ${accountId})
    or exists (select 1 from payrolls where bank_account_id = ${accountId})
    or exists (select 1 from distributions where bank_account_id = ${accountId})) as used`)
  return rows[0]!.used
}

// ---- the account

/** What an account is, as every route answers it (the list and the detail add their balance). */
export const accountColumns = {
  id: bankAccounts.id, legalEntityId: bankAccounts.legalEntityId, name: bankAccounts.name, holder: bankAccounts.holder,
  bankName: bankAccounts.bankName, kind: bankAccounts.kind, iban: bankAccounts.iban, bic: bankAccounts.bic, currency: bankAccounts.currency,
  openingBalance: bankAccounts.openingBalance, openingDate: bankAccounts.openingDate, isDefault: bankAccounts.isDefault, active: bankAccounts.active, version: bankAccounts.version,
  createdAt: bankAccounts.createdAt, updatedAt: bankAccounts.updatedAt,
}

/**
 * An active account of the company that money can be recorded on, held `FOR SHARE` until the transaction ends (so
 * archiving it or changing its currency meanwhile waits), else 400 `code`. Lock order: a caller that also locks the
 * company (or writes a row whose FK checks it) takes the company first, as the configuration does (company, then
 * account; `createTreasuryMovement`). Paying an invoice or an expense locks its document and then the account and never
 * touches the company row (neither `invoice_payments` nor the paid columns of `expenses` reference it), so no cycle.
 */
export async function usableAccount(tx: DbOrTx, accountId: string, legalEntityId: string, code: 'invalid_account' | 'invalid_bank_account') {
  const [a] = await tx.select(accountColumns).from(bankAccounts).where(eq(bankAccounts.id, accountId)).for('share')
  if (!a || a.legalEntityId !== legalEntityId || !a.active) fail(400, code)
  return a!
}

async function loadAccount(db: DbOrTx, accountId: string) {
  const [a] = await db.select(accountColumns).from(bankAccounts).where(eq(bankAccounts.id, accountId))
  return a ?? notFound()
}

/** GET /bank-accounts/{id}: the account with its balance today and what does not count. */
export async function getBankAccount(actor: Actor, accountId: string) {
  requireAccounting(actor)
  return snapshot(async (db) => {
    const account = await loadAccount(db, accountId)
    const [b] = await balanceRows(db, ofAccount(accountId), await today(db))
    return { ...account, balance: b!.balance, beforeOpening: b!.beforeOpening, currencyMismatch: b!.currencyMismatch }
  })
}

/** The range asked for, with its defaults (the last 90 days up to today), at most 366 days. */
async function resolveRange(db: DbOrTx, q: z.output<typeof MovementsQuery>) {
  const to = q.to ?? await today(db)
  const from = q.from ?? addDays(to, -(DEFAULT_RANGE_DAYS - 1))
  checkDayRange(from, to)
  return { from, to }
}

/** GET /bank-accounts/{id}/movements (and its export): one read, so the balances and the rows always agree. */
export async function listAccountMovements(actor: Actor, accountId: string, q: z.output<typeof MovementsQuery>) {
  requireAccounting(actor)
  return snapshot(async (db) => {
    const account = await loadAccount(db, accountId)
    const { from, to } = await resolveRange(db, q)
    const [counts] = await balanceRows(db, ofAccount(accountId), to)
    const { balanceBefore, balanceAfter, movements } = await accountMovements(db, accountId, from, to)
    return {
      account: { id: account.id, legalEntityId: account.legalEntityId, name: account.name, kind: account.kind, currency: account.currency, active: account.active },
      openingBalance: account.openingBalance, openingDate: account.openingDate, from, to,
      balanceBefore, balanceAfter, beforeOpening: counts!.beforeOpening, currencyMismatch: counts!.currencyMismatch, movements,
    }
  })
}

const MOVEMENT_COLUMNS = [
  ['date', 'date'], ['type', 'type'], ['concept', 'concept'], ['document', 'document'], ['counter_account', 'counterAccount'],
  ['amount', 'amount'], ['balance', 'balance'], ['currency', 'currency'],
] as const

export const accountMovementsCsv = (r: Awaited<ReturnType<typeof listAccountMovements>>) => csvOf(MOVEMENT_COLUMNS, r.movements.map(m => ({
  ...m, document: m.document?.number ?? null, counterAccount: m.counterAccount?.name ?? null, currency: r.account.currency,
})))

// ---- manual movements

const movementColumns = {
  id: treasuryMovements.id, legalEntityId: treasuryMovements.legalEntityId, kind: treasuryMovements.kind, accountId: treasuryMovements.accountId,
  toAccountId: treasuryMovements.toAccountId, movedOn: treasuryMovements.movedOn, amount: treasuryMovements.amount, concept: treasuryMovements.concept,
  createdBy: treasuryMovements.createdBy, createdAt: treasuryMovements.createdAt,
}

/**
 * POST /legal-entities/{id}/treasury-movements: a transfer or an adjustment. The accounts must be active accounts of
 * that company and, for a transfer, two different ones in the same currency (else 400 invalid_account). The company
 * and then the accounts are held `FOR SHARE` (the configuration's order), so archiving one meanwhile waits.
 */
export async function createTreasuryMovement(actor: Actor, legalEntityId: string, input: z.output<typeof TreasuryMovementInput>, key?: string) {
  requireAccounting(actor)
  return onceByKey(actor.userId, key, 'treasury_movements.create', async (tx) => {
    // The company first (FOR SHARE), then the accounts: the order `updateBankAccount` and `createBankAccount` take them
    // in (company FOR UPDATE, then the account). Locking an account first would deadlock with an edit of it: the insert
    // below checks the company FK (KEY SHARE on the company) while the edit holds the company and waits for the account.
    const [entity] = await tx.select({ id: legalEntities.id }).from(legalEntities).where(eq(legalEntities.id, legalEntityId)).for('share')
    if (!entity) notFound()
    const ids = input.kind === 'transfer' ? [input.accountId, input.toAccountId!] : [input.accountId]
    if (new Set(ids).size !== ids.length) fail(400, 'invalid_account')
    // Locked in id order, so two transfers between the same accounts never wait for each other in a cycle.
    const currencies = new Set<string>()
    for (const accountId of [...ids].sort()) currencies.add((await usableAccount(tx, accountId, legalEntityId, 'invalid_account')).currency)
    if (currencies.size !== 1) fail(400, 'invalid_account')
    const day = await today(tx)
    const movedOn = input.movedOn ?? day
    if (movedOn > day) fail(400, 'moved_on_future')
    const [row] = await tx.insert(treasuryMovements).values({
      legalEntityId, kind: input.kind, accountId: input.accountId, toAccountId: input.kind === 'transfer' ? input.toAccountId! : null,
      movedOn, amount: fromCents(toCents(input.amount)), concept: input.concept ?? null, createdBy: actor.userId,
    }).returning(movementColumns)
    // Never the amount nor the concept.
    await audit(tx, actor, 'treasury_movement.create', 'treasury_movement', row!.id, { legalEntityId, kind: row!.kind, accountId: row!.accountId, toAccountId: row!.toAccountId, movedOn })
    return row!
  })
}

/** DELETE /treasury-movements/{id}: a transfer or an adjustment entered by mistake; the balances go back. Audited. */
export async function deleteTreasuryMovement(actor: Actor, movementId: string) {
  requireAccounting(actor)
  return getDb().transaction(async (tx) => {
    const [cur] = await tx.select(movementColumns).from(treasuryMovements).where(eq(treasuryMovements.id, movementId)).for('update')
    if (!cur) notFound()
    await tx.delete(treasuryMovements).where(eq(treasuryMovements.id, movementId))
    await audit(tx, actor, 'treasury_movement.delete', 'treasury_movement', movementId, { legalEntityId: cur!.legalEntityId, kind: cur!.kind, accountId: cur!.accountId, toAccountId: cur!.toAccountId, movedOn: cur!.movedOn })
    return { ok: true as const }
  })
}

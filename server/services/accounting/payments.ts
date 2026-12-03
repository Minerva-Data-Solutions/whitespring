// Invoice payments and the derived payment state (accounting-invoicing OR-6, accounting 09). Payments are registered
// on an issued invoice, in its currency, several per invoice, never more than what is pending; the payment state
// (unpaid, partial, paid, overdue) is derived from them when reading, never stored. Registering and deleting a payment
// touch amounts: agents propose them (`approval: 'accounting'`).
import { and, asc, eq, inArray, or, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type DbOrTx } from '../../database'
import { bankAccounts, invoicePayments, invoices, PAYMENT_METHODS } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { onceByKey } from '../idempotency'
import { fromCents, toCents } from '../../../shared/utils/money'
import { dateOnly, id, money, optText } from '../../utils/schemas'
import { requireAccounting } from './access'
import { today } from './documents'

export const PAYMENT_STATUSES = ['unpaid', 'partial', 'paid'] as const
export type PaymentStatus = typeof PAYMENT_STATUSES[number]
/** List filter values: the three states plus `overdue` (pending and past its due date). */
export const PAYMENT_FILTERS = [...PAYMENT_STATUSES, 'overdue'] as const

export const PaymentInput = z.object({
  paidOn: dateOnly.optional().meta({ description: 'Day the money arrived; default today (installation time zone). Never in the future' }),
  amount: money.refine(v => /[1-9]/.test(v), { message: 'must be greater than 0' }).meta({ description: 'In the invoice\'s currency, greater than 0 and at most what is pending (409 overpaid)' }),
  method: z.enum(PAYMENT_METHODS).meta({ description: 'How it was paid' }),
  bankAccountId: id.nullable().optional().meta({ description: 'Account it arrived to: an active account of the invoice\'s issuing company, in its currency' }),
  note: optText(1000).meta({ description: 'For the team (not printed)' }),
})

const paid = sql`coalesce((select sum(p.amount) from invoice_payments p where p.invoice_id = ${invoices.id}), 0)`
const credited = sql`coalesce((select -sum(c.total) from invoices c where c.rectifies_invoice_id = ${invoices.id} and c.kind = 'credit_note' and c.status = 'issued'), 0)`
/** Total − issued credit notes − payments; negative when a credit note came after the invoice was paid. */
const owed = sql`(${invoices.total} - ${credited} - ${paid})`

/**
 * The payment state of each `invoices` row, as SQL (one definition for the invoice, the list and its filters):
 * pending = total − issued credit notes − payments, never below 0. Only an issued invoice has a state; a cancelled one
 * has nothing pending; drafts and credit notes have neither. Overdue: something pending and the due date before `on`.
 */
export function paymentState(on: string) {
  const isInvoice = sql`${invoices.kind} = 'invoice'`
  const issued = sql`${isInvoice} and ${invoices.status} = 'issued'`
  return {
    paidTotal: sql<string | null>`(case when ${isInvoice} and ${invoices.status} <> 'draft' then ${paid} end)::numeric(16,2)`,
    pendingTotal: sql<string | null>`(case when ${issued} then greatest(${owed}, 0) when ${isInvoice} and ${invoices.status} = 'cancelled' then 0 end)::numeric(16,2)`,
    paymentStatus: sql<PaymentStatus | null>`case when ${issued} then (case when ${owed} <= 0 then 'paid' when ${paid} > 0 then 'partial' else 'unpaid' end) end`,
    overdue: sql<boolean>`coalesce(${issued} and ${owed} > 0 and ${invoices.dueDate} < ${on}::date, false)`,
  }
}

/** Where-clause for `?paymentStatus=` (any of the values). */
export function paymentFilter(on: string, values: readonly (typeof PAYMENT_FILTERS[number])[]): SQL | undefined {
  if (!values.length) return undefined
  const s = paymentState(on)
  const states = values.filter((v): v is PaymentStatus => v !== 'overdue')
  return or(states.length ? sql`${s.paymentStatus} in (${sql.join(states.map(v => sql`${v}`), sql`, `)})` : undefined, values.includes('overdue') ? s.overdue : undefined)
}

/** The payment state of one invoice. */
export async function paymentStateOf(db: DbOrTx, invoiceId: string) {
  const [s] = await db.select(paymentState(await today(db))).from(invoices).where(eq(invoices.id, invoiceId))
  return s ?? notFound()
}

const paymentColumns = {
  id: invoicePayments.id, invoiceId: invoicePayments.invoiceId, paidOn: invoicePayments.paidOn, amount: invoicePayments.amount,
  method: invoicePayments.method, bankAccountId: invoicePayments.bankAccountId, bankAccountName: bankAccounts.name, note: invoicePayments.note,
  createdBy: invoicePayments.createdBy, createdAt: invoicePayments.createdAt,
}

async function paymentsOf(db: DbOrTx, where: SQL) {
  const rows = await db.select(paymentColumns).from(invoicePayments).leftJoin(bankAccounts, eq(bankAccounts.id, invoicePayments.bankAccountId))
    .where(where).orderBy(asc(invoicePayments.paidOn), asc(invoicePayments.createdAt), asc(invoicePayments.id))
  return rows.map(({ bankAccountId, bankAccountName, ...p }) => ({ ...p, bankAccount: bankAccountId ? { id: bankAccountId, name: bankAccountName! } : null }))
}

async function loadInvoice(db: DbOrTx, invoiceId: string, lock = false) {
  const q = db.select().from(invoices).where(eq(invoices.id, invoiceId))
  const [row] = lock ? await q.for('update') : await q
  return row ?? notFound()
}

/** GET /invoices/{id}/payments: the payments, oldest first, with the invoice's payment state. */
export async function listInvoicePayments(actor: Actor, invoiceId: string) {
  requireAccounting(actor)
  const db = getDb()
  const inv = await loadInvoice(db, invoiceId)
  return { invoiceId, currency: inv.currency, items: await paymentsOf(db, eq(invoicePayments.invoiceId, invoiceId)), ...await paymentStateOf(db, invoiceId) }
}

/**
 * POST /invoices/{id}/payments. The invoice row is held `FOR UPDATE` while what is pending is computed and the payment
 * stored, so two payments at once can never add up to more than the invoice (issuing a credit note holds it too).
 */
export async function createInvoicePayment(actor: Actor, invoiceId: string, input: z.output<typeof PaymentInput>, key?: string) {
  requireAccounting(actor)
  return onceByKey(actor.userId, key, 'invoices.payment', async (tx) => {
    const inv = await loadInvoice(tx, invoiceId, true)
    // Only an issued invoice is owed: a draft has no number yet, a credit note pays nothing, a cancelled one is settled.
    if (inv.kind !== 'invoice' || inv.status !== 'issued') fail(409, 'not_payable')
    const day = await today(tx)
    const paidOn = input.paidOn ?? day
    if (paidOn > day) fail(400, 'paid_on_future')
    if (input.bankAccountId) {
      // Held FOR SHARE: changing the account's currency meanwhile waits (its currency is fixed once it has a movement).
      const [b] = await tx.select().from(bankAccounts).where(eq(bankAccounts.id, input.bankAccountId)).for('share')
      if (!b || b.legalEntityId !== inv.legalEntityId || !b.active) fail(400, 'invalid_bank_account')
      if (b!.currency !== inv.currency) fail(400, 'currency_mismatch')
    }
    const [s] = await tx.select({ owed: sql<string>`${owed}::numeric(16,2)` }).from(invoices).where(eq(invoices.id, inv.id))
    const pending = toCents(s!.owed)
    const amount = toCents(input.amount)
    if (amount > pending) fail(409, 'overpaid', { pendingTotal: fromCents(pending > 0n ? pending : 0n) })
    const [row] = await tx.insert(invoicePayments).values({
      invoiceId: inv.id, paidOn, amount: fromCents(amount), method: input.method, bankAccountId: input.bankAccountId ?? null, note: input.note ?? null, createdBy: actor.userId,
    }).returning({ id: invoicePayments.id })
    await audit(tx, actor, 'invoice.payment', 'invoice', inv.id, { paymentId: row!.id, number: inv.number, paidOn, amount: fromCents(amount), method: input.method })
    return (await paymentsOf(tx, eq(invoicePayments.id, row!.id)))[0]!
  })
}

/** DELETE /invoice-payments/{id}: a payment registered by mistake. Audited with what it was. */
export async function deleteInvoicePayment(actor: Actor, paymentId: string) {
  requireAccounting(actor)
  await getDb().transaction(async (tx) => {
    const [p] = await tx.select().from(invoicePayments).where(eq(invoicePayments.id, paymentId))
    if (!p) notFound()
    // Same lock as registering one: the pending amount is computed against a stable set of payments.
    const inv = await loadInvoice(tx, p!.invoiceId, true)
    await tx.delete(invoicePayments).where(eq(invoicePayments.id, paymentId))
    await audit(tx, actor, 'invoice.payment_delete', 'invoice', inv.id, { paymentId, number: inv.number, paidOn: p!.paidOn, amount: p!.amount, method: p!.method })
  })
}

/** Ids of the issued invoices with something pending past their due date, as of `on` (the overdue notices). */
export async function overdueInvoices(db: DbOrTx, on: string) {
  return db.select({ id: invoices.id, number: invoices.number }).from(invoices)
    .where(and(inArray(invoices.status, ['issued']), eq(invoices.kind, 'invoice'), paymentState(on).overdue))
}

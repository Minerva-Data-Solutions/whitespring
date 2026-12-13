// One period, one locked contract, one transaction. Savepoints isolate issuance and queuing:
// a failed issue leaves the draft and a failed send leaves the numbered invoice for manual recovery.
import { and, asc, eq, lte } from 'drizzle-orm'
import { addDays } from '../../../shared/utils/tz'
import { getDb, type Tx } from '../../database'
import { clientAccounts, internalMemberships, legalEntities, recurringInvoicePeriods, recurringInvoices, taxExemptions, taxRates, user } from '../../database/schema'
import { loadActor } from '../access/actor'
import { audit } from '../audit'
import { fail } from '../errors'
import { discard } from '../files'
import { insertInvoice } from './invoices'
import { issueIn } from './issue'
import { morningOf } from './overdue-notices'
import { periodFor } from './recurring-calendar'
import { draftMode, lockRecurringAccess } from './recurring-invoice-access'
import { recurringNotice } from './recurring-invoice-notices'
import { billingRecipient, sendInvoiceIn } from './send'

type Contract = typeof recurringInvoices.$inferSelect
type Period = NonNullable<ReturnType<typeof periodFor>>

/** Hold the membership until commit so a concurrent revocation cannot land between the check and the outbox. */
async function executionActor(tx: Tx, row: Contract) {
  const id = row.authorizedBy ?? (row.mode === 'draft' ? row.createdBy : null)
  if (!id) fail(403, 'authorization_revoked')
  const [member] = await tx.select({ kind: user.kind, role: user.role, banned: user.banned, allowed: internalMemberships.canManageAccounting })
    .from(user).innerJoin(internalMemberships, eq(internalMemberships.userId, user.id)).where(eq(user.id, id)).for('share')
  if (!member?.allowed || member.banned || member.role === 'client' || (row.mode !== 'draft' && member.kind !== 'person')) fail(403, 'authorization_revoked')
  return loadActor(id, tx)
}

const errorCode = (err: unknown) => (err as { data?: { code?: string } })?.data?.code ?? 'recurring_invoice_failed'

async function prepare(tx: Tx, row: Contract, period: Period) {
  const actor = await executionActor(tx, row)
  const [client] = await tx.select({ status: clientAccounts.status, email: clientAccounts.email, billingEmail: clientAccounts.billingEmail })
    .from(clientAccounts).where(eq(clientAccounts.id, row.clientId)).for('share')
  if (client?.status !== 'active') fail(400, 'invalid_client')
  // Use the same lock order as tax edits. Keep the resolved tax and company stable through PDF generation.
  if (row.taxRateId) await tx.select({ id: taxRates.id }).from(taxRates).where(eq(taxRates.id, row.taxRateId)).for('share')
  if (row.taxExemptionId) await tx.select({ id: taxExemptions.id }).from(taxExemptions).where(eq(taxExemptions.id, row.taxExemptionId)).for('share')
  const [entity] = await tx.select({ currency: legalEntities.currency }).from(legalEntities).where(eq(legalEntities.id, row.legalEntityId)).for('share')
  if (entity?.currency !== row.currency) fail(400, 'invalid_legal_entity')
  const line = (description: string, unitPrice: string) => ({ description, unitPrice, quantity: '1', taxRateId: row.taxRateId, taxExemptionId: row.taxExemptionId })
  const invoice = await insertInvoice(tx, actor, {
    legalEntityId: row.legalEntityId, clientId: row.clientId, currency: row.currency,
    issueDate: period.issueOn, operationDate: row.timing === 'advance' ? period.startOn : period.endOn,
    lines: [
      line(`${row.description} · ${period.startOn} – ${period.endOn}`, period.amount),
      ...(row.extra ? [line(row.extra.description, row.extra.amount)] : []),
    ],
  })
  return { actor, invoice, recipient: billingRecipient(client) }
}

// The preview and the scheduler must describe the same effect, especially for make-up periods.
export function nextExecution(row: Contract, day: string) {
  if (row.status !== 'active' || !row.nextOn) return { nextMode: null, nextReview: null }
  const nextReview = row.extra ? 'extra' : row.nextOn < day ? 'late' : null
  return { nextMode: nextReview ? 'draft' : row.mode, nextReview } as const
}

async function automate(tx: Tx, row: Contract, day: string, prepared: Awaited<ReturnType<typeof prepare>>, written: string[]) {
  const { actor, invoice, recipient } = prepared
  if (row.mode === 'draft') return null
  if (row.mode === 'send' && (!recipient || row.authorizedEmail !== recipient)) return 'recipient_changed'
  if (invoice.lines[0]!.taxPercent !== row.authorizedTaxPercent) return 'tax_rate_changed'
  if (nextExecution(row, day).nextMode === 'draft') return null
  try {
    await tx.transaction(inner => issueIn(inner, actor, invoice.id, invoice.version, written))
  }
  catch (err) {
    await Promise.all(written.splice(0).map(discard))
    return errorCode(err)
  }
  if (row.mode === 'send') {
    try {
      await tx.transaction(inner => sendInvoiceIn(inner, actor, invoice.id, { to: [row.authorizedEmail!] }))
    }
    catch (err) {
      return errorCode(err)
    }
  }
  return null
}

/** Caller holds the contract FOR UPDATE and must discard written PDFs if the outer transaction fails. */
export async function processRecurringInvoice(tx: Tx, row: Contract, day: string, written: string[]) {
  const period = periodFor(row, row.periodIndex)
  if (row.status !== 'active' || !period || period.issueOn !== row.nextOn || period.issueOn > day) fail(409, 'recurring_not_due')
  const update = { updatedAt: new Date(), version: row.version + 1 }
  const identity = { recurringInvoiceId: row.id, periodIndex: row.periodIndex }
  let prepared: Awaited<ReturnType<typeof prepare>>
  try {
    prepared = await tx.transaction(inner => prepare(inner, row, period))
  }
  catch (err) {
    const error = errorCode(err)
    if (row.error === error) return row
    const [blocked] = await tx.update(recurringInvoices).set({
      ...update, error, ...(error === 'authorization_revoked' ? draftMode : {}),
    }).where(eq(recurringInvoices.id, row.id)).returning()
    await audit(tx, null, 'recurring_invoice.failed', 'recurring_invoice', row.id, { periodIndex: row.periodIndex, error })
    await recurringNotice(tx, blocked!, 'failed')
    return blocked!
  }

  const invoiceId = prepared.invoice.id
  const error = await automate(tx, row, day, prepared, written)
  const next = periodFor(row, row.periodIndex + 1)
  const revoke = error === 'recipient_changed' || error === 'tax_rate_changed'
  await tx.insert(recurringInvoicePeriods).values({ ...identity, ...period, invoiceId })
  const [result] = await tx.update(recurringInvoices).set({
    ...update, periodIndex: row.periodIndex + 1, nextOn: next?.issueOn ?? null, status: next ? 'active' : 'completed', extra: null, error,
    ...(revoke ? draftMode : {}),
  }).where(eq(recurringInvoices.id, row.id)).returning()
  await audit(tx, null, 'recurring_invoice.generate', 'recurring_invoice', row.id, {
    invoiceId, periodIndex: row.periodIndex, mode: row.mode, authorizedBy: row.authorizedBy, late: period.issueOn < day, extra: !!row.extra, error,
  })
  await recurringNotice(tx, { ...row, version: update.version }, error ? 'failed' : 'created')
  if (!next) await recurringNotice(tx, row, 'completed')
  return result!
}

async function tick(id: string, day: string) {
  const written: string[] = []
  try {
    return await getDb().transaction(async (tx) => {
      await lockRecurringAccess(tx)
      const [row] = await tx.select().from(recurringInvoices).where(eq(recurringInvoices.id, id)).for('update', { skipLocked: true })
      if (row?.status !== 'active' || !row.nextOn) return false
      if (row.nextOn > day) {
        if (row.nextOn <= addDays(day, 3)) await recurringNotice(tx, row, 'due')
        return false
      }
      const updated = await processRecurringInvoice(tx, row, day, written)
      return updated.periodIndex > row.periodIndex && !!updated.nextOn && updated.nextOn <= day
    })
  }
  catch (err) {
    await Promise.all(written.map(discard))
    console.error('[recurring-invoices] transaction failed', errorCode(err))
    return false
  }
}

/** Up to 24 missed periods per contract per pass. Another replica may pick up a contract between periods. */
export async function runRecurringInvoices(now = new Date()) {
  const db = getDb()
  const day = await morningOf(db, now)
  if (!day) return
  const rows = await db.select({ id: recurringInvoices.id }).from(recurringInvoices)
    .where(and(eq(recurringInvoices.status, 'active'), lte(recurringInvoices.nextOn, addDays(day, 3))))
    .orderBy(asc(recurringInvoices.nextOn), asc(recurringInvoices.id))
  for (const { id } of rows) {
    for (let i = 0; i < 24; i++) if (!await tick(id, day)) break
  }
}

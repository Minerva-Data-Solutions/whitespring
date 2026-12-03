// Closed period of a company's expenses (accounting-expenses OR-7, spec «Període tancat»): what the tax adviser has
// already filed is not touched. `legal_entities.expenses_closed_until` (null = open); an expense dated on or before it
// cannot be created, confirmed, archived or restored, nor have its fiscal fields changed (409 period_closed with
// `closedUntil`); its payment, notes, review and receipts still can. Only an admin person with the accounting flag moves
// the date, with a reason (audited `expenses_period.update`, from and to). Every expense write reads the date with the
// company row held `FOR SHARE`, and moving it takes the row `FOR UPDATE`: a close and an expense write never interleave.
import { and, desc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type DbOrTx, type Tx } from '../../database'
import { auditEvents, legalEntities, user } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { dateOnly } from '../../utils/schemas'
import { requireAccounting, requireAccountingAdmin } from './access'
import { today } from './documents'

export const ExpensesPeriodInput = z.object({
  closedUntil: dateOnly.nullable().meta({ description: 'Last day of the closed period (e.g. the end of the quarter already filed), today or earlier (400 closed_until_future); null opens everything again' }),
  reason: z.string().trim().min(1).max(500).meta({ description: 'Why it is closed or opened again (kept in the audit trail)' }),
})

/**
 * The company row held `FOR SHARE` until the transaction ends: its closed period (and its currency and proration) do
 * not move meanwhile, since moving them takes the row `FOR UPDATE`. Every expense and asset write reads it here.
 */
export async function companyForShare(tx: Tx, legalEntityId: string) {
  return (await tx.select().from(legalEntities).where(eq(legalEntities.id, legalEntityId)).for('share'))[0]!
}

/** The closed date of a company, reading its row `FOR SHARE` (held until the transaction ends). */
export async function closedUntilOf(tx: Tx, legalEntityId: string) {
  return (await companyForShare(tx, legalEntityId))?.expensesClosedUntil ?? null
}

/** 409 period_closed when any of `dates` (YYYY-MM-DD) is on or before `closedUntil`. */
export function assertPeriodOpen(closedUntil: string | null, ...dates: string[]) {
  if (closedUntil && dates.some(d => d <= closedUntil)) fail(409, 'period_closed', { closedUntil })
}

/** The current date and its last change (who, when, why), from the audit trail. */
async function periodOf(db: DbOrTx, legalEntityId: string) {
  const [e] = await db.select({ closedUntil: legalEntities.expensesClosedUntil }).from(legalEntities).where(eq(legalEntities.id, legalEntityId))
  if (!e) notFound()
  const [last] = await db.select({ at: auditEvents.at, changes: auditEvents.changes, actorId: auditEvents.actorId, actorName: user.name })
    .from(auditEvents).leftJoin(user, eq(user.id, auditEvents.actorId))
    .where(and(eq(auditEvents.action, 'expenses_period.update'), eq(auditEvents.resourceType, 'legal_entity'), eq(auditEvents.resourceId, legalEntityId)))
    .orderBy(desc(auditEvents.at), desc(auditEvents.id)).limit(1)
  return {
    legalEntityId, closedUntil: e!.closedUntil,
    lastChange: last
      ? { at: last.at, by: last.actorId ? { id: last.actorId, name: last.actorName ?? '' } : null, reason: String((last.changes as { reason?: unknown } | null)?.reason ?? '') }
      : null,
  }
}

export async function getExpensesPeriod(actor: Actor, legalEntityId: string) {
  requireAccounting(actor)
  return periodOf(getDb(), legalEntityId)
}

/** PUT /legal-entities/{id}/expenses-period: close until a day (today or earlier) or open again (null). */
export async function setExpensesPeriod(actor: Actor, legalEntityId: string, input: z.output<typeof ExpensesPeriodInput>) {
  requireAccountingAdmin(actor)
  return getDb().transaction(async (tx) => {
    const [cur] = await tx.select({ closedUntil: legalEntities.expensesClosedUntil }).from(legalEntities).where(eq(legalEntities.id, legalEntityId)).for('update')
    if (!cur) notFound()
    if (input.closedUntil && input.closedUntil > await today(tx)) fail(400, 'closed_until_future')
    await tx.update(legalEntities).set({ expensesClosedUntil: input.closedUntil, updatedAt: new Date() }).where(eq(legalEntities.id, legalEntityId))
    await audit(tx, actor, 'expenses_period.update', 'legal_entity', legalEntityId, { from: cur!.closedUntil, to: input.closedUntil, reason: input.reason })
    return periodOf(tx, legalEntityId)
  })
}

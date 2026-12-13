import { and, eq, isNotNull, ne, sql } from 'drizzle-orm'
import type { Tx } from '../../database'
import { recurringInvoices } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { recurringNotice } from './recurring-invoice-notices'

export const draftMode = { mode: 'draft' as const, authorizedEmail: null, authorizedTaxPercent: null }

/** Take before locking a contract. updateUser holds this lock exclusively before changing a person's access.
 * Billing transactions can run concurrently, but cannot interleave with a revocation or invert its lock order. */
export async function lockRecurringAccess(tx: Tx) {
  await tx.execute(sql`select pg_advisory_xact_lock_shared(hashtext('whitespring.admins'))`)
}

/** Only a person can authorize automatic issuance. Removing their access cancels even paused authorizations,
 * so granting access again between two billing dates cannot silently resume a previously approved send. */
export async function revokeRecurringAuthorizations(tx: Tx, actor: Actor, userId: string) {
  const rows = await tx.update(recurringInvoices).set({
    ...draftMode, error: 'authorization_revoked', version: sql`${recurringInvoices.version} + 1`, updatedAt: new Date(),
  }).where(and(eq(recurringInvoices.authorizedBy, userId), ne(recurringInvoices.mode, 'draft'), isNotNull(recurringInvoices.nextOn)))
    .returning({ id: recurringInvoices.id, version: recurringInvoices.version, nextOn: recurringInvoices.nextOn, periodIndex: recurringInvoices.periodIndex })
  for (const row of rows) {
    await audit(tx, actor, 'recurring_invoice.revoke', 'recurring_invoice', row.id, { authorizedBy: userId })
    await recurringNotice(tx, row, 'failed')
  }
}

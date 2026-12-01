// Client picker of the accounting module (accounting-invoicing OR-1): a projection with the name and the fiscal data
// only, for whoever has the accounting flag. It never depends on areas and never carries project content.
import { and, asc, eq, ilike, or } from 'drizzle-orm'
import { getDb } from '../../database'
import { clientAccounts } from '../../database/schema'
import type { Actor } from '../access/actor'
import { requireAccounting } from './access'

export const accountingClientColumns = {
  id: clientAccounts.id, name: clientAccounts.name, legalName: clientAccounts.legalName, taxId: clientAccounts.taxId,
  addressLine1: clientAccounts.addressLine1, addressLine2: clientAccounts.addressLine2, postalCode: clientAccounts.postalCode,
  city: clientAccounts.city, region: clientAccounts.region, country: clientAccounts.country, isBusiness: clientAccounts.isBusiness,
  billingEmail: clientAccounts.billingEmail, dueDays: clientAccounts.dueDays, status: clientAccounts.status,
}

export async function listAccountingClients(actor: Actor, f: { q?: string, status?: 'active' | 'inactive', limit?: number } = {}) {
  requireAccounting(actor)
  const q = f.q?.trim().replace(/[\\%_]/g, m => `\\${m}`)
  return getDb().select(accountingClientColumns).from(clientAccounts)
    .where(and(
      q ? or(ilike(clientAccounts.name, `%${q}%`), ilike(clientAccounts.legalName, `%${q}%`), ilike(clientAccounts.taxId, `%${q}%`)) : undefined,
      f.status ? eq(clientAccounts.status, f.status) : undefined,
    ))
    .orderBy(asc(clientAccounts.name), asc(clientAccounts.id)).limit(f.limit ?? 200)
}

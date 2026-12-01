import { and, asc, eq, ilike } from 'drizzle-orm'
import { getDb } from '../database'
import { clientAccounts, clientContacts, externalRefs, projects } from '../database/schema'
import type { Actor } from './access/actor'
import { projectVisible } from './access/scope'
import { audit } from './audit'
import { notFound } from './errors'

/** Fiscal data (accounting-invoicing OR-1): optional on every write; omitted = kept. */
export const CLIENT_FISCAL_FIELDS = ['addressLine1', 'addressLine2', 'postalCode', 'city', 'region', 'country', 'isBusiness', 'billingEmail', 'dueDays'] as const
export type ClientInput = Pick<typeof clientAccounts.$inferInsert, 'name' | 'legalName' | 'taxId' | 'email' | 'phone' | 'locale' | 'status' | 'notes'>
  & Partial<Pick<typeof clientAccounts.$inferInsert, typeof CLIENT_FISCAL_FIELDS[number]>>
export type ContactInput = Pick<typeof clientContacts.$inferInsert, 'name' | 'email' | 'phone' | 'role'>

// Client accounts are company-wide for internal users; their projects stay scoped by area.
export async function listClients(_actor: Actor, filter: { q?: string, status?: 'active' | 'inactive' } = {}) {
  const conds = [filter.q ? ilike(clientAccounts.name, `%${filter.q}%`) : undefined, filter.status ? eq(clientAccounts.status, filter.status) : undefined]
  return getDb().select({ id: clientAccounts.id, name: clientAccounts.name, status: clientAccounts.status, email: clientAccounts.email })
    .from(clientAccounts).where(and(...conds)).orderBy(asc(clientAccounts.name))
}

export async function getClient(actor: Actor, id: string) {
  const db = getDb()
  const [c] = await db.select().from(clientAccounts).where(eq(clientAccounts.id, id))
  if (!c) notFound()
  const [contacts, visibleProjects, refs] = await Promise.all([
    db.select().from(clientContacts).where(eq(clientContacts.clientId, id)).orderBy(asc(clientContacts.name)),
    db.select({ id: projects.id, name: projects.name, status: projects.status }).from(projects)
      .where(and(eq(projects.clientId, id), projectVisible(actor))).orderBy(asc(projects.name)),
    db.select().from(externalRefs).where(and(eq(externalRefs.resourceType, 'client'), eq(externalRefs.resourceId, id))),
  ])
  return { ...c!, contacts, projects: visibleProjects, externalRefs: refs }
}

export async function saveClient(actor: Actor, input: ClientInput, id?: string) {
  const db = getDb()
  if (!id) {
    const [c] = await db.insert(clientAccounts).values(input).returning()
    await audit(db, actor, 'client.create', 'client', c!.id)
    return c!
  }
  const [c] = await db.update(clientAccounts).set({ ...input, updatedAt: new Date() }).where(eq(clientAccounts.id, id)).returning()
  return c ?? notFound()
}

export async function saveContact(_actor: Actor, clientId: string, input: ContactInput, id?: string) {
  const db = getDb()
  if (!id) {
    const [exists] = await db.select({ id: clientAccounts.id }).from(clientAccounts).where(eq(clientAccounts.id, clientId))
    if (!exists) notFound()
    return (await db.insert(clientContacts).values({ ...input, clientId }).returning())[0]!
  }
  const [c] = await db.update(clientContacts).set({ ...input, updatedAt: new Date() })
    .where(and(eq(clientContacts.id, id), eq(clientContacts.clientId, clientId))).returning()
  return c ?? notFound()
}

export async function deleteContact(_actor: Actor, clientId: string, id: string) {
  await getDb().delete(clientContacts).where(and(eq(clientContacts.id, id), eq(clientContacts.clientId, clientId)))
}


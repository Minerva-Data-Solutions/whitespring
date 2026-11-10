import { smtpConfig } from './mail'
import { asc, eq } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../database'
import { instanceSettings, legalEntities } from '../database/schema'
import { requireAdmin, type Actor } from './access/actor'
import { audit } from './audit'
import { notFound } from './errors'

/** Pass the caller's transaction when inside one: borrowing a second pool connection can exhaust the pool. */
export async function getSettings(db: DbOrTx = getDb()) {
  const [s] = await db.select().from(instanceSettings).where(eq(instanceSettings.id, 1))
  return s!
}

/** Branding needed before sign-in (login page). Nothing sensitive. */
export async function getPublicSettings() {
  const s = await getSettings()
  return { brandName: s.brandName, logoUrl: s.logoUrl, primaryColor: s.primaryColor, locale: s.locale, emailEnabled: smtpConfig() !== null }
}

export type SettingsPatch = Partial<Pick<typeof instanceSettings.$inferInsert,
  'companyName' | 'brandName' | 'logoUrl' | 'primaryColor' | 'locale' | 'currency' | 'timezone' | 'longSessionMinutes'>>

export async function updateSettings(actor: Actor, patch: SettingsPatch) {
  requireAdmin(actor)
  const [s] = await getDb().update(instanceSettings).set({ ...patch, updatedAt: new Date() }).where(eq(instanceSettings.id, 1)).returning()
  await audit(getDb(), actor, 'settings.update', 'settings', '1', { fields: Object.keys(patch) })
  return s!
}

export async function listLegalEntities(actor: Actor) {
  requireAdmin(actor)
  return getDb().select().from(legalEntities).orderBy(asc(legalEntities.name))
}

export type LegalEntityInput = Pick<typeof legalEntities.$inferInsert, 'name' | 'taxId' | 'country' | 'currency' | 'active'>

export async function saveLegalEntity(actor: Actor, input: LegalEntityInput, id?: string) {
  requireAdmin(actor)
  const db = getDb()
  if (!id) return (await db.insert(legalEntities).values(input).returning())[0]!
  const [row] = await db.update(legalEntities).set({ ...input, updatedAt: new Date() }).where(eq(legalEntities.id, id)).returning()
  return row ?? notFound()
}

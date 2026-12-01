import { smtpConfig } from './mail'
import { asc, eq } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../database'
import { instanceSettings, legalEntities } from '../database/schema'
import { requireAdmin, type Actor } from './access/actor'
import { audit } from './audit'
import { notFound } from './errors'
import { renderMarkdown } from './markdown'

/** Pass the caller's transaction when inside one: borrowing a second pool connection can exhaust the pool. */
export async function getSettings(db: DbOrTx = getDb()) {
  const [s] = await db.select().from(instanceSettings).where(eq(instanceSettings.id, 1))
  return s!
}

/** Branding needed before sign-in (login page). Nothing sensitive. */
export async function getPublicSettings() {
  const s = await getSettings()
  return { brandName: s.brandName, logoUrl: s.logoUrl, primaryColor: s.primaryColor, locale: s.locale, emailEnabled: smtpConfig() !== null, hasLegal: !!s.legalText?.trim() }
}

/** Terms of use and privacy, public (before sign-in and in the portal). Markdown rendered safely on the server. */
export async function getLegal() {
  const s = await getSettings()
  const text = s.legalText?.trim() || null
  return { brandName: s.brandName, companyName: s.companyName, html: text ? renderMarkdown(text) : null, updatedAt: text ? s.legalUpdatedAt : null }
}

export type SettingsPatch = Partial<Pick<typeof instanceSettings.$inferInsert,
  'companyName' | 'brandName' | 'logoUrl' | 'primaryColor' | 'locale' | 'currency' | 'timezone' | 'longSessionMinutes' | 'workdayStart' | 'legalText' | 'clientFileQuotaBytes'>>

export async function updateSettings(actor: Actor, patch: SettingsPatch) {
  requireAdmin(actor)
  const legal = patch.legalText !== undefined ? { legalText: patch.legalText?.trim() || null, legalUpdatedAt: new Date() } : {}
  const [s] = await getDb().update(instanceSettings).set({ ...patch, ...legal, updatedAt: new Date() }).where(eq(instanceSettings.id, 1)).returning()
  await audit(getDb(), actor, 'settings.update', 'settings', '1', { fields: Object.keys(patch) })
  return s!
}

/** Issuing companies: the admin (settings) and whoever has the accounting flag (accounting 14) read them. */
export async function listLegalEntities(actor: Actor) {
  if (!actor.canManageAccounting) requireAdmin(actor)
  return getDb().select().from(legalEntities).orderBy(asc(legalEntities.name))
}

/** Fiscal data and document template (accounting-invoicing OR-1). Omitted fields keep their value. */
export const FISCAL_FIELDS = ['legalName', 'addressLine1', 'addressLine2', 'postalCode', 'city', 'region', 'registryText', 'accentColor', 'footerText', 'defaultNotes', 'defaultDueDays'] as const
export type LegalEntityInput = Pick<typeof legalEntities.$inferInsert, 'name' | 'taxId' | 'country' | 'currency' | 'active'>
  & Partial<Pick<typeof legalEntities.$inferInsert, typeof FISCAL_FIELDS[number]>>

export async function saveLegalEntity(actor: Actor, input: LegalEntityInput, id?: string) {
  requireAdmin(actor)
  const db = getDb()
  if (!id) return (await db.insert(legalEntities).values(input).returning())[0]!
  return db.transaction(async (tx) => {
    const [row] = await tx.update(legalEntities).set({ ...input, updatedAt: new Date() }).where(eq(legalEntities.id, id)).returning()
    if (!row) notFound()
    // Which fields, never their values (an address or a tax id is not for the audit trail's readers).
    const fields = [...FISCAL_FIELDS, 'taxId', 'country'].filter(k => (input as Record<string, unknown>)[k] !== undefined)
    if (fields.length) await audit(tx, actor, 'legal_entity.fiscal', 'legal_entity', id, { fields })
    return row!
  })
}

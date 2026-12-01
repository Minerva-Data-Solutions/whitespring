import { smtpConfig } from './mail'
import { asc, eq } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../database'
import { instanceSettings, legalEntities } from '../database/schema'
import { requireAdmin, type Actor } from './access/actor'
import { appIdentity } from './app-identity'
import { audit } from './audit'
import { notFound } from './errors'
import { renderMarkdown } from './markdown'
import { pwaWorkerMode } from '../../shared/utils/pwa-worker'

/** Pass the caller's transaction when inside one: borrowing a second pool connection can exhaust the pool. */
export async function getSettings(db: DbOrTx = getDb()) {
  const [s] = await db.select().from(instanceSettings).where(eq(instanceSettings.id, 1))
  return s!
}

/** Settings as the API returns them: where the app icon is stored stays inside (its addresses are in the public settings). */
export function settingsView<T extends { appIconHash: string | null }>({ appIconHash: _stored, ...s }: T) {
  return s
}

/** Branding needed before sign-in (login page). Nothing sensitive. */
export async function getPublicSettings() {
  const s = await getSettings()
  const app = appIdentity(s)
  return { brandName: s.brandName, logoUrl: s.logoUrl, primaryColor: s.primaryColor, locale: s.locale, emailEnabled: smtpConfig() !== null, hasLegal: !!s.legalText?.trim(), appShortName: app.shortName, appIcons: app.icons, pwaWorker: pwaWorkerMode(process.env.PWA_WORKER) }
}

/** Terms of use and privacy, public (before sign-in and in the portal). Markdown rendered safely on the server. */
export async function getLegal() {
  const s = await getSettings()
  const text = s.legalText?.trim() || null
  return { brandName: s.brandName, companyName: s.companyName, html: text ? renderMarkdown(text) : null, updatedAt: text ? s.legalUpdatedAt : null }
}

export type SettingsPatch = Partial<Pick<typeof instanceSettings.$inferInsert,
  'companyName' | 'brandName' | 'logoUrl' | 'primaryColor' | 'locale' | 'currency' | 'timezone' | 'longSessionMinutes' | 'workdayStart' | 'legalText' | 'clientFileQuotaBytes' | 'appShortName'>>

export async function updateSettings(actor: Actor, patch: SettingsPatch) {
  requireAdmin(actor)
  const legal = patch.legalText !== undefined ? { legalText: patch.legalText?.trim() || null, legalUpdatedAt: new Date() } : {}
  // An empty short name means «use the brand name».
  const short = patch.appShortName !== undefined ? { appShortName: patch.appShortName?.trim() || null } : {}
  const [s] = await getDb().update(instanceSettings).set({ ...patch, ...legal, ...short, updatedAt: new Date() }).where(eq(instanceSettings.id, 1)).returning()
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

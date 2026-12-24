import { smtpConfig } from './mail'
import { APP_VERSION } from '../../shared/utils/app-version'
import { and, asc, eq, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../database'
import { assets, expenses, instanceSettings, invoices, legalEntities, quotes, recurringExpenses, recurringInvoices, taxExemptions, taxRates } from '../database/schema'
import { requireAdmin, type Actor } from './access/actor'
import { appIdentity } from './app-identity'
import { audit } from './audit'
import { fail, notFound } from './errors'
import { createDefaultSeries } from './accounting/series'
import { requireAccountingAdmin } from './accounting/access'
import { renderMarkdown } from './markdown'
import { pwaWorkerMode } from '../../shared/utils/pwa-worker'
import { DEFAULT_HEALTH_THRESHOLDS, healthThresholds, type HealthThresholds } from './health/thresholds'
import { assertDefaultTheme, publicDefaultTheme } from './themes/preference'

/** Pass the caller's transaction when inside one: borrowing a second pool connection can exhaust the pool. */
export async function getSettings(db: DbOrTx = getDb()) {
  const [s] = await db.select().from(instanceSettings).where(eq(instanceSettings.id, 1))
  return s!
}

/** Settings as the API returns them: where the app icon is stored stays inside (its addresses are in the public settings). */
export function settingsView<T extends { appIconHash: string | null, healthThresholds: Partial<HealthThresholds> }>({ appIconHash: _stored, ...s }: T) {
  return { ...s, healthThresholds: healthThresholds(s.healthThresholds), appVersion: APP_VERSION }
}

/** Branding needed before sign-in (login page). Nothing sensitive. */
export async function getPublicSettings() {
  const s = await getSettings()
  const app = appIdentity(s)
  return { brandName: s.brandName, logoUrl: s.logoUrl, primaryColor: s.primaryColor, locale: s.locale, emailEnabled: smtpConfig() !== null, hasLegal: !!s.legalText?.trim(), appShortName: app.shortName, appIcons: app.icons, pwaWorker: pwaWorkerMode(process.env.PWA_WORKER), defaultTheme: publicDefaultTheme(s.defaultTheme) }
}

/** Terms of use and privacy, public (before sign-in and in the portal). Markdown rendered safely on the server. */
export async function getLegal() {
  const s = await getSettings()
  const text = s.legalText?.trim() || null
  return { brandName: s.brandName, companyName: s.companyName, html: text ? renderMarkdown(text) : null, updatedAt: text ? s.legalUpdatedAt : null }
}

export type SettingsPatch = Partial<Pick<typeof instanceSettings.$inferInsert,
  'companyName' | 'brandName' | 'logoUrl' | 'primaryColor' | 'locale' | 'currency' | 'timezone' | 'longSessionMinutes' | 'workdayStart' | 'legalText' | 'clientFileQuotaBytes' | 'appShortName' | 'defaultTheme' | 'supportEmail'>>
  & { healthThresholds?: HealthThresholds | null, version?: number }

export async function updateSettings(actor: Actor, { version, healthThresholds: thresholds, ...rest }: SettingsPatch) {
  requireAdmin(actor)
  // Theme ids are stored lower case, as archiving and un-sharing compare them (a uuid may arrive in capitals).
  if (rest.defaultTheme) rest.defaultTheme = rest.defaultTheme.toLowerCase()
  // Null thresholds restore the defaults (project-health OR-6).
  const patch = { ...rest, ...(thresholds !== undefined ? { healthThresholds: thresholds ?? { ...DEFAULT_HEALTH_THRESHOLDS } } : {}) }
  const legal = patch.legalText !== undefined ? { legalText: patch.legalText?.trim() || null, legalUpdatedAt: new Date() } : {}
  // An empty short name means «use the brand name».
  const short = patch.appShortName !== undefined ? { appShortName: patch.appShortName?.trim() || null } : {}
  return getDb().transaction(async (tx) => {
    // The installation's theme (themes, v0.34.0): a preset or a shared theme, checked inside the transaction with the
    // theme's row locked, so archiving or un-sharing it at the same moment either sees the new default or waits.
    if (rest.defaultTheme !== undefined) await assertDefaultTheme(rest.defaultTheme, actor.userId, tx)
    // `version` is optional (older clients do not send it); when sent, a concurrent change in between is 409 stale.
    const [s] = await tx.update(instanceSettings).set({ ...patch, ...legal, ...short, updatedAt: new Date(), version: sql`${instanceSettings.version} + 1` })
      .where(and(eq(instanceSettings.id, 1), version !== undefined ? eq(instanceSettings.version, version) : undefined)).returning()
    if (!s) fail(409, 'stale')
    // The thresholds are not private: the audit keeps their new values (project-health OR-6).
    await audit(tx, actor, 'settings.update', 'settings', '1', { fields: Object.keys(patch), ...(patch.healthThresholds ? { healthThresholds: patch.healthThresholds } : {}) })
    return s!
  })
}

/** Issuing companies: the admin (settings) and whoever has the accounting flag (accounting 14) read them. */
export async function listLegalEntities(actor: Actor) {
  if (!actor.canManageAccounting) requireAdmin(actor)
  return getDb().select().from(legalEntities).orderBy(asc(legalEntities.name))
}

/** Fiscal data and document template (accounting-invoicing OR-1). Omitted fields keep their value. */
export const FISCAL_FIELDS = ['legalName', 'addressLine1', 'addressLine2', 'postalCode', 'city', 'region', 'registryText', 'accentColor', 'footerText', 'defaultNotes', 'defaultDueDays'] as const
export type LegalEntityInput = Pick<typeof legalEntities.$inferInsert, 'name' | 'taxId' | 'country' | 'currency' | 'active'>
  & Partial<Pick<typeof legalEntities.$inferInsert, typeof FISCAL_FIELDS[number] | 'defaultTaxRateId' | 'foreignExemptionId'>>

/**
 * The proposed tax (OR-2): the default rate and the reason for clients of other countries must be active and belong to
 * this company (400 `invalid_tax_rate` / `invalid_exemption`).
 */
async function checkTaxDefaults(tx: DbOrTx, id: string, input: LegalEntityInput) {
  if (input.defaultTaxRateId) {
    const [r] = await tx.select({ id: taxRates.id }).from(taxRates).where(and(eq(taxRates.id, input.defaultTaxRateId), eq(taxRates.legalEntityId, id), eq(taxRates.active, true)))
    if (!r) fail(400, 'invalid_tax_rate')
  }
  if (input.foreignExemptionId) {
    const [r] = await tx.select({ id: taxExemptions.id }).from(taxExemptions).where(and(eq(taxExemptions.id, input.foreignExemptionId), eq(taxExemptions.legalEntityId, id), eq(taxExemptions.active, true)))
    if (!r) fail(400, 'invalid_exemption')
  }
}

/**
 * A company's currency is the one of its stored amounts (an expense's totals and cost, its direct costs, the documents'
 * defaults, an asset's cost, depreciation and disposal): once it has any expense, recurring expense, invoice, quote or
 * asset, archived ones included, it is fixed (409 currency_in_use). Changing it would relabel stored sums and turn
 * complete expenses incomplete.
 */
async function assertCurrencyFree(tx: DbOrTx, id: string) {
  const used = await tx.execute<{ used: boolean }>(sql`select (
    exists (select 1 from ${expenses} where ${expenses.legalEntityId} = ${id})
    or exists (select 1 from ${recurringExpenses} where ${recurringExpenses.legalEntityId} = ${id})
    or exists (select 1 from ${recurringInvoices} where ${recurringInvoices.legalEntityId} = ${id})
    or exists (select 1 from ${invoices} where ${invoices.legalEntityId} = ${id})
    or exists (select 1 from ${quotes} where ${quotes.legalEntityId} = ${id})
    or exists (select 1 from ${assets} where ${assets.legalEntityId} = ${id})) as used`)
  if (used.rows[0]?.used) fail(409, 'currency_in_use')
}

export async function saveLegalEntity(actor: Actor, input: LegalEntityInput, id?: string) {
  requireAdmin(actor)
  // Fiscal and template data and the tax defaults are accounting configuration (accounting 14): the flag too.
  if ([...FISCAL_FIELDS, 'defaultTaxRateId', 'foreignExemptionId'].some(k => (input as Record<string, unknown>)[k] !== undefined)) requireAccountingAdmin(actor)
  const db = getDb()
  // A new company has no rates or reasons yet; it gets its three numbering series (accounting 07), nothing else.
  if (!id) {
    return db.transaction(async (tx) => {
      const [row] = await tx.insert(legalEntities).values(input).returning()
      await checkTaxDefaults(tx, row!.id, input)
      await createDefaultSeries(tx, row!.id)
      return row!
    })
  }
  return db.transaction(async (tx) => {
    // The row `FOR UPDATE`: every expense write holds it `FOR SHARE`, so none can slip in between the check and the change.
    const [cur] = await tx.select({ currency: legalEntities.currency }).from(legalEntities).where(eq(legalEntities.id, id)).for('update')
    if (!cur) notFound()
    if (input.currency !== undefined && input.currency !== cur!.currency) await assertCurrencyFree(tx, id)
    await checkTaxDefaults(tx, id, input)
    const [row] = await tx.update(legalEntities).set({ ...input, updatedAt: new Date() }).where(eq(legalEntities.id, id)).returning()
    if (!row) notFound()
    // Which fields, never their values (an address or a tax id is not for the audit trail's readers).
    const fields = [...FISCAL_FIELDS, 'taxId', 'country', 'defaultTaxRateId', 'foreignExemptionId'].filter(k => (input as Record<string, unknown>)[k] !== undefined)
    if (fields.length) await audit(tx, actor, 'legal_entity.fiscal', 'legal_entity', id, { fields })
    return row!
  })
}

// Tax rates and «no tax» reasons of an issuing company (accounting-invoicing OR-2, accounting 07). Nothing is seeded:
// every rate and legal text is the installation's configuration. Whoever has the accounting flag reads them; an admin
// person with the flag changes them. Archived with `active = false`, never deleted.
import { and, asc, eq, gte, isNull, lte, or } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type DbOrTx } from '../../database'
import { legalEntities, taxExemptions, taxRates } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound, pgCode } from '../errors'
import { onceByKey } from '../idempotency'
import { dateOnly, text } from '../../utils/schemas'
import { requireAccounting, requireAccountingAdmin } from './access'

export const Percent = z.string().trim().regex(/^\d{1,3}(\.\d{1,3})?$/).refine(v => Number(v) <= 100, { message: 'at most 100' })
  .meta({ description: 'Exact percentage as a decimal string, up to 3 decimals, 0–100 (e.g. "4.5"). "0" is a real 0 % rate, not «no tax»' })
export const TaxRateInput = z.object({
  name: text(100).meta({ description: 'How it shows on lines and documents, e.g. «IGI general»' }),
  percent: Percent,
  validFrom: dateOnly.nullish().meta({ description: 'First day it applies; null = always' }),
  validTo: dateOnly.nullish().meta({ description: 'Last day it applies; null = open' }),
  isDefault: z.boolean().optional().meta({ description: 'Make it the rate proposed for clients of the company\'s country' }),
})
export const TaxRatePatch = TaxRateInput.partial().extend({
  active: z.boolean().optional().meta({ description: 'false archives it; an archived rate stops being the default' }),
  version: z.number().int().positive(),
})
export const TaxExemptionInput = z.object({
  code: text(30).meta({ description: 'Short code, unique within the company (e.g. «export»)' }),
  label: text(200).meta({ description: 'What the team sees when choosing it' }),
  legalText: text(2000).meta({ description: 'The legal mention printed on the document' }),
  isForeignDefault: z.boolean().optional().meta({ description: 'Make it the reason proposed for clients of other countries' }),
})
export const TaxExemptionPatch = TaxExemptionInput.partial().extend({
  active: z.boolean().optional().meta({ description: 'false archives it; an archived reason stops being the proposed one' }),
  version: z.number().int().positive(),
})

async function requireEntity(db: DbOrTx, id: string, lock = false) {
  const q = db.select().from(legalEntities).where(eq(legalEntities.id, id))
  const [e] = lock ? await q.for('update') : await q
  return e ?? notFound()
}

const checkPeriod = (from: string | null | undefined, to: string | null | undefined) => {
  if (from && to && to < from) fail(400, 'invalid_interval')
}

// ---- tax rates

type Rate = typeof taxRates.$inferSelect
const rateView = (r: Rate, defaultId: string | null) => ({
  id: r.id, legalEntityId: r.legalEntityId, name: r.name, percent: r.percent, validFrom: r.validFrom, validTo: r.validTo,
  active: r.active, isDefault: r.id === defaultId, version: r.version, createdAt: r.createdAt, updatedAt: r.updatedAt,
})

/** A company's rates (archived ones too unless `active` is given); with `on`, only the active ones in force that day. */
export async function listTaxRates(actor: Actor, legalEntityId: string, f: { active?: boolean, on?: string } = {}) {
  requireAccounting(actor)
  const db = getDb()
  const entity = await requireEntity(db, legalEntityId)
  const rows = await db.select().from(taxRates).where(and(
    eq(taxRates.legalEntityId, legalEntityId),
    f.on ? eq(taxRates.active, true) : f.active === undefined ? undefined : eq(taxRates.active, f.active),
    f.on ? or(isNull(taxRates.validFrom), lte(taxRates.validFrom, f.on)) : undefined,
    f.on ? or(isNull(taxRates.validTo), gte(taxRates.validTo, f.on)) : undefined,
  )).orderBy(asc(taxRates.name), asc(taxRates.validFrom), asc(taxRates.id))
  return rows.map(r => rateView(r, entity.defaultTaxRateId))
}

export async function createTaxRate(actor: Actor, legalEntityId: string, input: z.output<typeof TaxRateInput>, key?: string) {
  requireAccountingAdmin(actor)
  checkPeriod(input.validFrom, input.validTo)
  const { isDefault, ...values } = input
  return onceByKey(actor.userId, key, 'tax_rates.create', async (tx) => {
    const entity = await requireEntity(tx, legalEntityId, true)
    const [row] = await tx.insert(taxRates).values({ ...values, legalEntityId }).returning()
    const defaultId = isDefault ? row!.id : entity.defaultTaxRateId
    if (isDefault) await tx.update(legalEntities).set({ defaultTaxRateId: row!.id, updatedAt: new Date() }).where(eq(legalEntities.id, legalEntityId))
    await audit(tx, actor, 'tax_rate.create', 'tax_rate', row!.id, { legalEntityId, percent: row!.percent, isDefault: !!isDefault })
    return rateView(row!, defaultId)
  })
}

export async function updateTaxRate(actor: Actor, id: string, patch: z.output<typeof TaxRatePatch>) {
  requireAccountingAdmin(actor)
  const { version, isDefault, ...set } = patch
  return getDb().transaction(async (tx) => {
    const [cur] = await tx.select().from(taxRates).where(eq(taxRates.id, id)).for('update')
    if (!cur) notFound()
    if (cur!.version !== version) fail(409, 'stale')
    checkPeriod(set.validFrom === undefined ? cur!.validFrom : set.validFrom, set.validTo === undefined ? cur!.validTo : set.validTo)
    const entity = await requireEntity(tx, cur!.legalEntityId, true)
    const active = set.active ?? cur!.active
    if (isDefault && !active) fail(400, 'invalid_tax_rate')
    // An archived rate cannot stay the default; `isDefault: false` on the default leaves the company without one.
    let defaultId = entity.defaultTaxRateId
    if (isDefault) defaultId = id
    else if ((isDefault === false || !active) && defaultId === id) defaultId = null
    if (defaultId !== entity.defaultTaxRateId) await tx.update(legalEntities).set({ defaultTaxRateId: defaultId, updatedAt: new Date() }).where(eq(legalEntities.id, entity.id))
    const [row] = await tx.update(taxRates).set({ ...set, version: version + 1, updatedAt: new Date() }).where(eq(taxRates.id, id)).returning()
    await audit(tx, actor, set.active === false && cur!.active ? 'tax_rate.archive' : 'tax_rate.update', 'tax_rate', id, {
      fields: Object.keys(patch).filter(k => k !== 'version'),
      ...(set.percent !== undefined && row!.percent !== cur!.percent ? { percent: { from: cur!.percent, to: row!.percent } } : {}),
    })
    return rateView(row!, defaultId)
  })
}

// ---- «no tax» reasons

type Exemption = typeof taxExemptions.$inferSelect
const exemptionView = (r: Exemption, foreignId: string | null) => ({
  id: r.id, legalEntityId: r.legalEntityId, code: r.code, label: r.label, legalText: r.legalText, active: r.active,
  isForeignDefault: r.id === foreignId, version: r.version, createdAt: r.createdAt, updatedAt: r.updatedAt,
})

/** The code is unique within the company (409 `code_taken`). */
async function uniqueCode<T>(fn: () => Promise<T>) {
  try { return await fn() }
  catch (err) {
    if (pgCode(err) === '23505') fail(409, 'code_taken')
    throw err
  }
}

export async function listTaxExemptions(actor: Actor, legalEntityId: string, f: { active?: boolean } = {}) {
  requireAccounting(actor)
  const db = getDb()
  const entity = await requireEntity(db, legalEntityId)
  const rows = await db.select().from(taxExemptions)
    .where(and(eq(taxExemptions.legalEntityId, legalEntityId), f.active === undefined ? undefined : eq(taxExemptions.active, f.active)))
    .orderBy(asc(taxExemptions.code), asc(taxExemptions.id))
  return rows.map(r => exemptionView(r, entity.foreignExemptionId))
}

export async function createTaxExemption(actor: Actor, legalEntityId: string, input: z.output<typeof TaxExemptionInput>, key?: string) {
  requireAccountingAdmin(actor)
  const { isForeignDefault, ...values } = input
  return uniqueCode(() => onceByKey(actor.userId, key, 'tax_exemptions.create', async (tx) => {
    const entity = await requireEntity(tx, legalEntityId, true)
    const [row] = await tx.insert(taxExemptions).values({ ...values, legalEntityId }).returning()
    const foreignId = isForeignDefault ? row!.id : entity.foreignExemptionId
    if (isForeignDefault) await tx.update(legalEntities).set({ foreignExemptionId: row!.id, updatedAt: new Date() }).where(eq(legalEntities.id, legalEntityId))
    await audit(tx, actor, 'tax_exemption.create', 'tax_exemption', row!.id, { legalEntityId, code: row!.code, isForeignDefault: !!isForeignDefault })
    return exemptionView(row!, foreignId)
  }))
}

export async function updateTaxExemption(actor: Actor, id: string, patch: z.output<typeof TaxExemptionPatch>) {
  requireAccountingAdmin(actor)
  const { version, isForeignDefault, ...set } = patch
  return uniqueCode(() => getDb().transaction(async (tx) => {
    const [cur] = await tx.select().from(taxExemptions).where(eq(taxExemptions.id, id)).for('update')
    if (!cur) notFound()
    if (cur!.version !== version) fail(409, 'stale')
    const entity = await requireEntity(tx, cur!.legalEntityId, true)
    const active = set.active ?? cur!.active
    if (isForeignDefault && !active) fail(400, 'invalid_exemption')
    let foreignId = entity.foreignExemptionId
    if (isForeignDefault) foreignId = id
    else if ((isForeignDefault === false || !active) && foreignId === id) foreignId = null
    if (foreignId !== entity.foreignExemptionId) await tx.update(legalEntities).set({ foreignExemptionId: foreignId, updatedAt: new Date() }).where(eq(legalEntities.id, entity.id))
    const [row] = await tx.update(taxExemptions).set({ ...set, version: version + 1, updatedAt: new Date() }).where(eq(taxExemptions.id, id)).returning()
    await audit(tx, actor, set.active === false && cur!.active ? 'tax_exemption.archive' : 'tax_exemption.update', 'tax_exemption', id, { fields: Object.keys(patch).filter(k => k !== 'version') })
    return exemptionView(row!, foreignId)
  }))
}

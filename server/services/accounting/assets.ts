// Assets (accounting-assets OR-3, spec «Actiu»): what a company owns and depreciates, in its currency. Registering one
// takes the next inventory number of the company's `asset` series in the same transaction that holds the series row
// (consecutive, never given again, archived or not). The values the schedule is made of (cost, residual, life, start of
// use, an opening for an asset already in use) are the initial ones; revisions (OR-5) change them from a month on. The
// schedule is never stored: every read computes it (`asset-schedule.ts`) with the company's proration, and the derived
// fields come from it — status (archived > disposed > fully_depreciated > active), the life and residual in force, the
// accumulated and net book value today (installation time zone), the month's quota and the last month.
// Anyone with the accounting flag, agents included, registers and edits directly (it moves no money). Archived, never
// deleted. Fiscal fields (cost, residual, life, dates, opening) vs the rest: `FISCAL_FIELDS`; the closed period (OR-6)
// guards them in `assertScheduleWritable`, the one place every write that moves a quota goes through.
// An asset made from an expense (OR-4, `expense-assets.ts`) keeps the assets of that expense within its cost: raising
// its cost or restoring it holds the expense row first (`asset-links.ts`). `depreciationOf` is the expense summary's.
import { and, asc, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type DbOrTx, type Tx } from '../../database'
import {
  assetCategories, assetRevisions, assets, ASSET_STATUSES, expenses, invoices, legalEntities, suppliers, user, type AssetStatus,
} from '../../database/schema'
import { requireInternalUser, type Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { onceByKey } from '../idempotency'
import { csvList, dateOnly, flag, id, money, optText, text } from '../../utils/schemas'
import { fromCents, toCents } from '../../../shared/utils/money'
import { requireAccounting } from './access'
import { lifeWarnings } from './asset-categories'
import { assertAssetFitsExpense } from './asset-links'
import { AssetOpening, assertOpening, scheduleRows } from './asset-preview'
import { assetSchedule, monthOf, type AssetProration, type AssetSchedule } from './asset-schedule'
import { afterCursor, pageOf, pickEntity, today } from './documents'
import { seriesOf, takeNumber } from './series'

// ---- inputs

const PositiveMoney = money.refine(v => /[1-9]/.test(v), { message: 'more than 0' })
const LifeMonths = z.number().int().min(1).max(1200)
const UserId = z.string().min(1).max(200)

const fields = {
  name: text(200).meta({ description: 'What it is, e.g. «Portàtil MacBook Pro 14"»' }),
  categoryId: id.meta({ description: 'Asset category (GET /asset-categories): an active one. Its `defaultLifeMonths` is the life when none is sent' }),
  acquiredOn: dateOnly.meta({ description: 'Day it was bought (the invoice date)' }),
  inServiceOn: dateOnly.meta({ description: 'Start of use: depreciation starts that day. Default `acquiredOn`' }),
  cost: PositiveMoney.meta({ description: 'Acquisition cost in the company\'s currency, decimal string, more than 0 (for an expense, its cost: base + non-deductible tax)' }),
  residualValue: money.meta({ description: 'Value left at the end of the life, less than the cost (400 invalid_residual); default 0' }),
  lifeMonths: LifeMonths.meta({ description: 'Useful life in months (1–1200); default the category\'s. Outside the category\'s range in years it is saved with a `life_out_of_range` warning' }),
  opening: AssetOpening.nullable(),
  assignedUserId: UserId.nullable().meta({ description: 'The person who has it (GET /users): an active internal person, not an agent (400 invalid_user). null = nobody' }),
  serialNumber: optText(100), location: optText(200).meta({ description: 'Where it is, e.g. «Oficina d\'Andorra la Vella»' }), notes: optText(5000).meta({ description: 'Internal notes' }),
  investmentGood: z.boolean().meta({ description: 'An investment good for the VAT/IGI regularisation (informative: Whitespring does not compute it)' }),
  regularizationUntil: dateOnly.nullable().meta({ description: 'Last day of its regularisation period (informative); only with `investmentGood`, else ignored' }),
}

export const AssetInput = z.object({
  legalEntityId: id.optional().meta({ description: 'Company that owns it (its currency and proration apply); default the only active one (400 legal_entity_required when there are several)' }),
  name: fields.name, categoryId: fields.categoryId, acquiredOn: fields.acquiredOn, inServiceOn: fields.inServiceOn.optional(), cost: fields.cost,
  residualValue: fields.residualValue.optional(), lifeMonths: fields.lifeMonths.optional(), opening: AssetOpening.optional(),
  assignedUserId: fields.assignedUserId.optional(), serialNumber: fields.serialNumber, location: fields.location, notes: fields.notes,
  investmentGood: fields.investmentGood.optional(), regularizationUntil: fields.regularizationUntil.optional(),
})
export const AssetPatch = z.object(fields).partial().extend({
  opening: AssetOpening.nullable().optional().meta({ description: 'What was depreciated before Whitespring; null removes it' }),
  version: z.number().int().positive().meta({ description: 'The current `version`; 409 stale if it changed since' }),
})
export const ArchiveAssetInput = z.object({
  version: z.number().int().positive(),
  reason: z.string().trim().min(1).max(500).meta({ description: 'Why it is archived, e.g. «Entrat per error» (kept with it)' }),
})
export const AssetListQuery = z.object({
  legalEntityId: id.optional(), categoryId: id.optional(),
  status: csvList(ASSET_STATUSES).meta({ description: 'Comma-separated: active · fully_depreciated · disposed · archived (archived ones only through this or `includeArchived`)' }),
  assignedUserId: UserId.optional().meta({ description: 'Only those the person has' }),
  expenseId: id.optional().meta({ description: 'Only those made from this expense' }),
  q: z.string().max(100).optional().meta({ description: 'Searches the name, the inventory number and the serial number' }),
  includeArchived: flag.meta({ description: 'true: archived ones too (status `archived`)' }),
  limit: z.coerce.number().int().min(1).max(200).optional().meta({ description: 'Page size, 1–200 (default 50)' }),
  cursor: z.string().max(200).optional().meta({ description: '`nextCursor` of the previous page' }),
})

// ---- schedule and derived values

type Asset = typeof assets.$inferSelect
type Revision = typeof assetRevisions.$inferSelect
type Entity = typeof legalEntities.$inferSelect

/** What a schedule is computed from (a saved asset, or the values an edit would leave). */
type ScheduleFields = Pick<Asset, 'cost' | 'residualValue' | 'lifeMonths' | 'inServiceOn' | 'openingAccumulated' | 'openingAsOf' | 'disposedOn'>

/** The schedule of an asset with its revisions and its company's proration (RangeError if a revision is out of place). */
export function assetScheduleOf(a: ScheduleFields, revisions: Pick<Revision, 'effectiveMonth' | 'lifeMonths' | 'residualValue'>[], proration: AssetProration) {
  return assetSchedule({
    cost: toCents(a.cost), residualValue: toCents(a.residualValue), lifeMonths: a.lifeMonths, inServiceOn: a.inServiceOn, proration,
    openingAccumulated: a.openingAccumulated === null ? null : toCents(a.openingAccumulated), openingAsOf: a.openingAsOf,
    revisions: revisions.map(r => ({ effectiveMonth: r.effectiveMonth, lifeMonths: r.lifeMonths, residualValue: toCents(r.residualValue) })),
    disposedOn: a.disposedOn,
  })
}

/** The revisions of these assets, oldest first, by asset. */
async function revisionsOf(db: DbOrTx, assetIds: string[]) {
  const out = new Map<string, Revision[]>()
  if (!assetIds.length) return out
  const rows = await db.select().from(assetRevisions).where(inArray(assetRevisions.assetId, assetIds)).orderBy(asc(assetRevisions.effectiveMonth))
  for (const r of rows) out.set(r.assetId, [...(out.get(r.assetId) ?? []), r])
  return out
}

const s = (c: bigint | null) => (c === null ? null : fromCents(c))

/** Everything a read derives from the schedule on `day` (YYYY-MM-DD, installation time zone). */
function derived(a: Asset, revisions: Revision[], sch: AssetSchedule, day: string) {
  const month = monthOf(day)
  const inForce = revisions.filter(r => monthOf(r.effectiveMonth) <= month).at(-1)
  const residual = sch.residualAt(month)
  const status: AssetStatus = a.archivedAt ? 'archived' : sch.statusAt(day)
  return {
    status, currentLifeMonths: inForce?.lifeMonths ?? a.lifeMonths, currentResidualValue: fromCents(residual),
    depreciable: fromCents(toCents(a.cost) - residual), monthlyQuota: fromCents(sch.nominalMonthlyQuota),
    currentMonthDepreciation: fromCents(sch.quotaIn(month)), accumulated: s(sch.accumulatedAt(day)), netBookValue: s(sch.netBookValueAt(day)),
    endMonth: sch.endMonth,
  }
}

/** The row (`lock`: held `FOR UPDATE`), 404 otherwise. */
async function load(db: DbOrTx, assetId: string, lock = false) {
  const q = db.select().from(assets).where(eq(assets.id, assetId))
  return (lock ? await q.for('update') : await q)[0] ?? notFound()
}

/** The full asset: company, category, expense, person and disposal projections, the schedule and its revisions. */
async function view(db: DbOrTx, a: Asset) {
  const [p] = await db.select({
    entityName: legalEntities.name, currency: legalEntities.currency, proration: legalEntities.assetProration,
    categoryName: assetCategories.name, categoryKind: assetCategories.kind, assigneeName: user.name,
    expenseNumber: expenses.registerNumber, expenseDate: expenses.issueDate, supplierName: suppliers.name, invoiceNumber: invoices.number,
  }).from(assets).innerJoin(legalEntities, eq(legalEntities.id, assets.legalEntityId)).innerJoin(assetCategories, eq(assetCategories.id, assets.categoryId))
    .leftJoin(user, eq(user.id, assets.assignedUserId)).leftJoin(expenses, eq(expenses.id, assets.expenseId)).leftJoin(suppliers, eq(suppliers.id, expenses.supplierId))
    .leftJoin(invoices, eq(invoices.id, assets.disposalInvoiceId)).where(eq(assets.id, a.id))
  const revisions = (await revisionsOf(db, [a.id])).get(a.id) ?? []
  const sch = assetScheduleOf(a, revisions, p!.proration)
  const proceeds = a.disposalProceeds === null ? null : toCents(a.disposalProceeds)
  return {
    id: a.id, inventoryNumber: a.inventoryNumber, name: a.name, legalEntity: { id: a.legalEntityId, name: p!.entityName }, currency: p!.currency, proration: p!.proration,
    category: { id: a.categoryId, name: p!.categoryName, kind: p!.categoryKind },
    expense: a.expenseId ? { id: a.expenseId, registerNumber: p!.expenseNumber, issueDate: p!.expenseDate!, supplierName: p!.supplierName } : null,
    acquiredOn: a.acquiredOn, inServiceOn: a.inServiceOn, cost: a.cost, residualValue: a.residualValue, lifeMonths: a.lifeMonths,
    opening: a.openingAsOf ? { accumulated: a.openingAccumulated!, asOf: a.openingAsOf } : null,
    ...derived(a, revisions, sch, await today(db)),
    assignedUser: a.assignedUserId ? { id: a.assignedUserId, name: p!.assigneeName ?? '' } : null,
    serialNumber: a.serialNumber, location: a.location, notes: a.notes, investmentGood: a.investmentGood, regularizationUntil: a.regularizationUntil,
    disposal: a.disposedOn
      ? {
          disposedOn: a.disposedOn, kind: a.disposalKind!, proceeds: a.disposalProceeds,
          invoice: a.disposalInvoiceId ? { id: a.disposalInvoiceId, number: p!.invoiceNumber } : null, notes: a.disposalNotes, disposedBy: a.disposedBy!,
          netBookValue: s(sch.netBookValueAt(a.disposedOn)), result: s(sch.disposalResult(proceeds)),
        }
      : null,
    schedule: scheduleRows(sch),
    revisions: revisions.map(r => ({ id: r.id, effectiveMonth: r.effectiveMonth, lifeMonths: r.lifeMonths, residualValue: r.residualValue, reason: r.reason, createdBy: r.createdBy, createdAt: r.createdAt })),
    archivedAt: a.archivedAt, archivedBy: a.archivedBy, archiveReason: a.archiveReason,
    createdBy: a.createdBy, version: a.version, createdAt: a.createdAt, updatedAt: a.updatedAt,
  }
}

export async function getAsset(actor: Actor, assetId: string) {
  requireAccounting(actor)
  const db = getDb()
  return view(db, await load(db, assetId))
}

// ---- the closed period (OR-6)

/**
 * The fiscal fields of an asset (spec «Edició i període tancat»): what its schedule is made of. A disposed asset does not
 * change them (409 asset_disposed) and the closed period (OR-6) locks them; name, category, person, serial number,
 * location, notes and the investment-good fields are not among them.
 */
const FISCAL_FIELDS = ['cost', 'residualValue', 'lifeMonths', 'acquiredOn', 'inServiceOn', 'openingAccumulated', 'openingAsOf'] as const satisfies readonly (keyof Asset)[]
type Fiscal = Pick<Asset, typeof FISCAL_FIELDS[number]>

/**
 * Every write that moves a quota goes through here with the asset before (null when creating) and after (null when
 * archiving or restoring takes the whole schedule in or out), with the company row held `FOR SHARE`.
 */
function assertScheduleWritable(_entity: Entity, _before: Fiscal | null, _after: Fiscal | null) {
  // TODO(accounting-assets OR-6): with `expenses_closed_until` set, 409 period_closed when the start of depreciation in
  // Whitespring (`inServiceOn`, or the day after `openingAsOf`) is on or before it, before or after the change.
}

/** The company row `FOR SHARE`: its proration and closed period do not move until this write ends. */
async function entityFor(tx: Tx, legalEntityId: string) {
  return (await tx.select().from(legalEntities).where(eq(legalEntities.id, legalEntityId)).for('share'))[0]!
}

/** An active category (400 invalid_category); `keep` is the one the asset already has, accepted even if archived since. */
async function categoryFor(db: DbOrTx, categoryId: string, keep?: string) {
  const [c] = await db.select().from(assetCategories).where(eq(assetCategories.id, categoryId))
  if (!c || (!c.active && c.id !== keep)) fail(400, 'invalid_category')
  return c!
}

/** Residual below the cost (400 invalid_residual) and an opening that fits them (400 invalid_opening). */
function assertValues(f: Fiscal) {
  const cost = toCents(f.cost)
  const residual = toCents(f.residualValue)
  if (residual >= cost) fail(400, 'invalid_residual')
  if (f.openingAsOf) assertOpening({ accumulated: toCents(f.openingAccumulated!), asOf: f.openingAsOf }, { cost, residual, inServiceOn: f.inServiceOn })
}

// ---- writing

export async function createAsset(actor: Actor, input: z.output<typeof AssetInput>, key?: string) {
  requireAccounting(actor)
  return onceByKey(actor.userId, key, 'assets.create', tx => insertAsset(tx, actor, input))
}

/**
 * A new asset in the company's currency, with the next inventory number of its `asset` series (the series row is held
 * until the transaction ends, so two at once get consecutive numbers). Defaults: the start of use is the acquisition,
 * the life is the category's, the residual 0. `expenseId` (OR-4): made from that expense (checked by the caller).
 */
export async function insertAsset(tx: Tx, actor: Actor, input: z.output<typeof AssetInput>, opts: { expenseId?: string } = {}) {
  const entity = await entityFor(tx, (await pickEntity(tx, input.legalEntityId)).id)
  const category = await categoryFor(tx, input.categoryId)
  if (input.assignedUserId) await requireInternalUser(tx, input.assignedUserId, { personOnly: true })
  const fiscal: Fiscal = {
    cost: dec(input.cost), residualValue: dec(input.residualValue ?? '0'), lifeMonths: input.lifeMonths ?? category.defaultLifeMonths,
    acquiredOn: input.acquiredOn, inServiceOn: input.inServiceOn ?? input.acquiredOn,
    openingAccumulated: input.opening ? dec(input.opening.accumulated) : null, openingAsOf: input.opening?.asOf ?? null,
  }
  assertValues(fiscal)
  assertScheduleWritable(entity, null, fiscal)
  const day = await today(tx)
  const inventoryNumber = await takeNumber(tx, await seriesOf(tx, entity.id, 'asset', true), day)
  const investmentGood = !!input.investmentGood
  const [row] = await tx.insert(assets).values({
    legalEntityId: entity.id, inventoryNumber, name: input.name, categoryId: category.id, expenseId: opts.expenseId ?? null, ...fiscal,
    assignedUserId: input.assignedUserId ?? null, serialNumber: input.serialNumber ?? null, location: input.location ?? null, notes: input.notes ?? null,
    investmentGood, regularizationUntil: investmentGood ? input.regularizationUntil ?? null : null, createdBy: actor.userId,
  }).returning()
  await audit(tx, actor, 'asset.create', 'asset', row!.id, { inventoryNumber, legalEntityId: entity.id, origin: opts.expenseId ? 'expense' : 'manual' })
  return { ...await view(tx, row!), warnings: lifeWarnings(fiscal.lifeMonths, category) }
}

/** A decimal string as stored (two decimals). */
const dec = (v: string) => fromCents(toCents(v))

/**
 * Edit an asset (optimistic `version`). Fiscal fields (FISCAL_FIELDS) change what it depreciates: not on a disposed asset
 * (409 asset_disposed); a revision (OR-5) must still come after the new start (400 invalid_revision). The rest always
 * changes. An archived asset does not change (409 asset_archived). Sending the values it already has changes nothing fiscal.
 */
export async function updateAsset(actor: Actor, assetId: string, patch: z.output<typeof AssetPatch>) {
  requireAccounting(actor)
  return getDb().transaction(async (tx) => {
    const cur = await load(tx, assetId, true)
    if (cur.archivedAt) fail(409, 'asset_archived')
    if (cur.version !== patch.version) fail(409, 'stale')
    const { version, opening, ...set } = patch
    const entity = await entityFor(tx, cur.legalEntityId)
    const category = await categoryFor(tx, set.categoryId ?? cur.categoryId, cur.categoryId)
    if (set.assignedUserId && set.assignedUserId !== cur.assignedUserId) await requireInternalUser(tx, set.assignedUserId, { personOnly: true })
    const fiscal: Fiscal = {
      cost: set.cost !== undefined ? dec(set.cost) : cur.cost, residualValue: set.residualValue !== undefined ? dec(set.residualValue) : cur.residualValue,
      lifeMonths: set.lifeMonths ?? cur.lifeMonths, acquiredOn: set.acquiredOn ?? cur.acquiredOn, inServiceOn: set.inServiceOn ?? cur.inServiceOn,
      openingAccumulated: opening === undefined ? cur.openingAccumulated : opening ? dec(opening.accumulated) : null,
      openingAsOf: opening === undefined ? cur.openingAsOf : opening?.asOf ?? null,
    }
    const fiscalChanged = FISCAL_FIELDS.some(k => fiscal[k] !== cur[k])
    if (fiscalChanged) {
      if (cur.disposedOn) fail(409, 'asset_disposed')
      assertValues(fiscal)
      assertScheduleWritable(entity, cur, fiscal)
      // Revisions (OR-5) must still come after the start of depreciation in Whitespring.
      try { assetScheduleOf({ ...fiscal, disposedOn: null }, (await revisionsOf(tx, [cur.id])).get(cur.id) ?? [], entity.assetProration) }
      catch (err) {
        if (err instanceof RangeError) fail(400, 'invalid_revision')
        throw err
      }
      // Made from an expense (OR-4): a higher cost must still fit in the expense's cost.
      if (cur.expenseId && toCents(fiscal.cost) > toCents(cur.cost)) await assertAssetFitsExpense(tx, cur.expenseId, cur.id, fiscal.cost)
    }
    const investmentGood = set.investmentGood ?? cur.investmentGood
    const regularizationUntil = !investmentGood ? null : set.regularizationUntil !== undefined ? set.regularizationUntil : cur.regularizationUntil
    const [row] = await tx.update(assets).set({
      ...fiscal, name: set.name ?? cur.name, categoryId: category.id,
      assignedUserId: set.assignedUserId !== undefined ? set.assignedUserId : cur.assignedUserId,
      serialNumber: set.serialNumber !== undefined ? set.serialNumber : cur.serialNumber, location: set.location !== undefined ? set.location : cur.location,
      notes: set.notes !== undefined ? set.notes : cur.notes, investmentGood, regularizationUntil,
      version: version + 1, updatedAt: new Date(),
    }).where(eq(assets.id, assetId)).returning()
    // Which fields were sent, never amounts nor people's names.
    await audit(tx, actor, 'asset.update', 'asset', assetId, { inventoryNumber: cur.inventoryNumber, fields: [...Object.keys(set), ...(opening !== undefined ? ['opening'] : [])] })
    const warnings = set.lifeMonths !== undefined || set.categoryId !== undefined ? lifeWarnings(fiscal.lifeMonths, category) : []
    return { ...await view(tx, row!), warnings }
  })
}

/** Archive a mistake (with a reason): it leaves the lists, the summary and the exports; its number is never given again. */
export async function archiveAsset(actor: Actor, assetId: string, input: z.output<typeof ArchiveAssetInput>) {
  requireAccounting(actor)
  return getDb().transaction(async (tx) => {
    const cur = await load(tx, assetId, true)
    if (cur.archivedAt) fail(409, 'asset_archived')
    if (cur.version !== input.version) fail(409, 'stale')
    assertScheduleWritable(await entityFor(tx, cur.legalEntityId), cur, null)
    const [row] = await tx.update(assets).set({ archivedAt: new Date(), archivedBy: actor.userId, archiveReason: input.reason, version: cur.version + 1, updatedAt: new Date() })
      .where(eq(assets.id, assetId)).returning()
    await audit(tx, actor, 'asset.archive', 'asset', assetId, { inventoryNumber: cur.inventoryNumber })
    return view(tx, row!)
  })
}

/** Bring an archived asset back, with its number and schedule. */
export async function restoreAsset(actor: Actor, assetId: string, input: { version: number }) {
  requireAccounting(actor)
  return getDb().transaction(async (tx) => {
    const cur = await load(tx, assetId, true)
    if (!cur.archivedAt) fail(409, 'not_archived')
    if (cur.version !== input.version) fail(409, 'stale')
    // Made from an expense (OR-4): it counts again within the expense's cost, which must still allow it.
    if (cur.expenseId) await assertAssetFitsExpense(tx, cur.expenseId, cur.id, cur.cost)
    assertScheduleWritable(await entityFor(tx, cur.legalEntityId), null, cur)
    const [row] = await tx.update(assets).set({ archivedAt: null, archivedBy: null, archiveReason: null, version: cur.version + 1, updatedAt: new Date() })
      .where(eq(assets.id, assetId)).returning()
    await audit(tx, actor, 'asset.restore', 'asset', assetId, { inventoryNumber: cur.inventoryNumber })
    return view(tx, row!)
  })
}

// ---- list

/**
 * Newest first; `nextCursor` continues the list. The status is derived from each schedule, so the filters the database
 * can apply run there, the schedules of everything that matches are computed once, and the page is read by id.
 * `summary` adds up, by the company's currency, the matching assets still on the books (not archived, not disposed):
 * cost, accumulated, net book value today and this month's depreciation; an asset already in use whose opening date is
 * still ahead has no known value today and is only counted in `unknownCount` (unknown ≠ 0).
 */
export async function listAssets(actor: Actor, f: Partial<z.output<typeof AssetListQuery>> = {}) {
  requireAccounting(actor)
  const db = getDb()
  const limit = f.limit ?? 50
  const day = await today(db)
  const statuses: readonly AssetStatus[] | null = f.status?.length ? f.status : null
  const archivedToo = f.includeArchived || statuses?.includes('archived')
  const q = f.q?.trim().replace(/[\\%_]/g, m => `\\${m}`)
  const where: (SQL | undefined)[] = [
    f.legalEntityId ? eq(assets.legalEntityId, f.legalEntityId) : undefined,
    f.categoryId ? eq(assets.categoryId, f.categoryId) : undefined,
    f.assignedUserId ? eq(assets.assignedUserId, f.assignedUserId) : undefined,
    f.expenseId ? eq(assets.expenseId, f.expenseId) : undefined,
    archivedToo ? undefined : isNull(assets.archivedAt),
    q ? or(ilike(assets.name, `%${q}%`), ilike(assets.inventoryNumber, `%${q}%`), ilike(assets.serialNumber, `%${q}%`)) : undefined,
  ]
  const all = await db.select({ asset: assets, currency: legalEntities.currency, proration: legalEntities.assetProration })
    .from(assets).innerJoin(legalEntities, eq(legalEntities.id, assets.legalEntityId)).where(and(...where))
  const revisions = await revisionsOf(db, all.map(r => r.asset.id))
  const computed = new Map(all.map(({ asset, currency, proration }) => {
    const revs = revisions.get(asset.id) ?? []
    const sch = assetScheduleOf(asset, revs, proration)
    return [asset.id, { asset, currency, sch, d: derived(asset, revs, sch, day) }]
  }))
  const matching = [...computed.values()].filter(c => !statuses || statuses.includes(c.d.status))

  const sums = new Map<string, { currency: string, count: number, cost: bigint, accumulated: bigint, netBookValue: bigint, currentMonthDepreciation: bigint }>()
  let unknownCount = 0
  for (const c of matching) {
    if (c.d.status === 'archived' || c.d.status === 'disposed') continue
    if (c.d.accumulated === null || c.d.netBookValue === null) { unknownCount++; continue }
    const t = sums.get(c.currency) ?? { currency: c.currency, count: 0, cost: 0n, accumulated: 0n, netBookValue: 0n, currentMonthDepreciation: 0n }
    t.count++
    t.cost += toCents(c.asset.cost)
    t.accumulated += toCents(c.d.accumulated)
    t.netBookValue += toCents(c.d.netBookValue)
    t.currentMonthDepreciation += toCents(c.d.currentMonthDepreciation)
    sums.set(c.currency, t)
  }

  const ids = matching.map(c => c.asset.id)
  const rows = !ids.length ? [] : await db.select({
    id: assets.id, at: sql<string>`${assets.createdAt}::text`, entityName: legalEntities.name, categoryName: assetCategories.name,
    assigneeName: user.name, expenseNumber: expenses.registerNumber,
  }).from(assets).innerJoin(legalEntities, eq(legalEntities.id, assets.legalEntityId)).innerJoin(assetCategories, eq(assetCategories.id, assets.categoryId))
    .leftJoin(user, eq(user.id, assets.assignedUserId)).leftJoin(expenses, eq(expenses.id, assets.expenseId))
    .where(and(inArray(assets.id, ids), f.cursor ? afterCursor(assets.createdAt, assets.id, f.cursor) : undefined))
    .orderBy(desc(assets.createdAt), desc(assets.id)).limit(limit + 1)
  const { page, nextCursor } = pageOf(rows, limit, r => [r.at, r.id])
  return {
    items: page.map((r) => {
      const { asset: a, currency, d } = computed.get(r.id)!
      return {
        id: a.id, inventoryNumber: a.inventoryNumber, name: a.name, status: d.status, legalEntity: { id: a.legalEntityId, name: r.entityName }, currency,
        category: { id: a.categoryId, name: r.categoryName }, assignedUser: a.assignedUserId ? { id: a.assignedUserId, name: r.assigneeName ?? '' } : null,
        serialNumber: a.serialNumber, location: a.location, expense: a.expenseId ? { id: a.expenseId, registerNumber: r.expenseNumber } : null,
        acquiredOn: a.acquiredOn, inServiceOn: a.inServiceOn, cost: a.cost, accumulated: d.accumulated, netBookValue: d.netBookValue,
        currentMonthDepreciation: d.currentMonthDepreciation, endMonth: d.endMonth, disposedOn: a.disposedOn, archivedAt: a.archivedAt,
        version: a.version, createdAt: a.createdAt, updatedAt: a.updatedAt,
      }
    }),
    nextCursor,
    summary: {
      totals: [...sums.values()].sort((x, y) => x.currency.localeCompare(y.currency)).map(t => ({
        currency: t.currency, count: t.count, cost: fromCents(t.cost), accumulated: fromCents(t.accumulated), netBookValue: fromCents(t.netBookValue),
        currentMonthDepreciation: fromCents(t.currentMonthDepreciation),
      })),
      unknownCount,
    },
  }
}

// ---- the expense summary (OR-4)

/**
 * The depreciation of a company's assets (not archived) in the months from `fromMonth` (null = from the start) to
 * `toMonth` (`YYYY-MM`, both included), in total and per asset category. A month counts whole when the period touches
 * it. An asset already in use whose history before Whitespring falls in the period (between its start of use and its
 * opening date) has an unknown share: it is counted in `unknownCount`, never as 0. `db` may be the caller's snapshot.
 */
export async function depreciationOf(db: DbOrTx, legalEntityId: string, fromMonth: string | null, toMonth: string) {
  const from = fromMonth ?? '0001-01'
  const rows = await db.select({ asset: assets, proration: legalEntities.assetProration, categoryName: assetCategories.name, categoryKind: assetCategories.kind, position: assetCategories.position })
    .from(assets).innerJoin(legalEntities, eq(legalEntities.id, assets.legalEntityId)).innerJoin(assetCategories, eq(assetCategories.id, assets.categoryId))
    .where(and(eq(assets.legalEntityId, legalEntityId), isNull(assets.archivedAt)))
  const revisions = await revisionsOf(db, rows.map(r => r.asset.id))
  const byCategory = new Map<string, { category: { id: string, name: string, kind: 'tangible' | 'intangible' }, position: number, count: number, amount: bigint }>()
  let total = 0n
  let unknownCount = 0
  for (const r of rows) {
    const a = r.asset
    if (a.openingAsOf && monthOf(a.inServiceOn) <= toMonth && monthOf(a.openingAsOf) >= from) unknownCount++
    const amount = assetScheduleOf(a, revisions.get(a.id) ?? [], r.proration).depreciationBetween(from, toMonth)
    if (amount === 0n) continue
    const c = byCategory.get(a.categoryId) ?? { category: { id: a.categoryId, name: r.categoryName, kind: r.categoryKind }, position: r.position, count: 0, amount: 0n }
    c.count++
    c.amount += amount
    byCategory.set(a.categoryId, c)
    total += amount
  }
  return {
    total: fromCents(total), unknownCount,
    byCategory: [...byCategory.values()].sort((x, y) => x.position - y.position || x.category.name.localeCompare(y.category.name))
      .map(c => ({ category: c.category, count: c.count, amount: fromCents(c.amount) })),
  }
}

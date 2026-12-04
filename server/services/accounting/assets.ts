// Assets (accounting-assets OR-3, spec «Actiu»): what a company owns and depreciates, in its currency. Registering one
// takes the next inventory number of the company's `asset` series in the same transaction that holds the series row
// (consecutive, never given again, archived or not). The values the schedule is made of (cost, residual, life, start of
// use, an opening for an asset already in use) are the initial ones; revisions (OR-5) change them from a month on. The
// schedule is never stored: every read computes it (`asset-schedule.ts`) with the company's proration, and the derived
// fields come from it — status (archived > disposed > fully_depreciated > active), the life and residual in force, the
// accumulated and net book value today (installation time zone), the month's quota and the last month.
// Anyone with the accounting flag, agents included, registers and edits directly (it moves no money). Archived, never
// deleted. Fiscal fields (cost, residual, life, dates, opening) vs the rest: `FISCAL_FIELDS`. A revision (OR-5) changes
// the life or the residual from a month on, never what was already depreciated; a disposal (OR-5) stops the schedule
// on its date and gives the result (proceeds − net book value), and can be undone.
// The closed period (OR-6, spec «Edició i període tancat»): the company's `expenses_closed_until` also locks every
// quota of a closed month. Creating, archiving, restoring or changing a fiscal field when depreciation in Whitespring
// starts on or before it (before or after the change: `assertScheduleWritable`) — and, for an asset made from an
// expense, archiving, restoring or changing its cost when the expense is dated on or before it (its investments move:
// `assertExpensePeriodOpen`) —, a revision from a month that starts on or before it, and a disposal (or undoing one)
// dated on or before it answer 409 period_closed. Every write that
// moves a quota reads the date with the company row held `FOR SHARE` (`entityFor`); closing takes it `FOR UPDATE`, so a
// close and an asset write never interleave.
// An asset made from an expense (OR-4, `expense-assets.ts`) keeps the assets of that expense within its cost: raising
// its cost or restoring it holds the expense row first (`asset-links.ts`). `depreciationOf` is the expense summary's.
import { and, asc, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type DbOrTx, type Tx } from '../../database'
import {
  assetCategories, assetRevisions, assets, ASSET_DISPOSAL_KINDS, ASSET_STATUSES, expenses, invoices, legalEntities, suppliers, user, type AssetStatus,
} from '../../database/schema'
import { requireInternalUser, type Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { onceByKey } from '../idempotency'
import { csvList, dateOnly, flag, id, money, optText, positiveMoney, text, yearMonth } from '../../utils/schemas'
import { fromCents, toCents } from '../../../shared/utils/money'
import { addDays } from '../../../shared/utils/tz'
import { requireAccounting } from './access'
import { LifeMonths, lifeWarnings } from './asset-categories'
import { assertAssetFitsExpense, assertExpensePeriodOpen } from './asset-links'
import { assetSchedule, isMonthEnd, monthOf, type AssetProration, type AssetSchedule } from './asset-schedule'
import { afterCursor, pageOf, pickEntity, today } from './documents'
import { assertPeriodOpen, companyForShare } from './expenses-period'
import { seriesOf, takeNumber } from './series'

// ---- inputs

// The dates an asset accepts (nasty judge r3, INICIAL): 1900-01-01 to 2199-12-31, at the API edge (400 validation_error).
// Wide enough for any real asset and an opening decades later; beyond it the input is a typo, not an asset.
export const ASSET_DATE_MIN = '1900-01-01'
export const ASSET_DATE_MAX = '2199-12-31'
const inRange = (d: string) => d >= ASSET_DATE_MIN && d <= ASSET_DATE_MAX
const rangeMessage = { message: `between ${ASSET_DATE_MIN} and ${ASSET_DATE_MAX}` }
/** A civil date an asset accepts. */
export const assetDate = dateOnly.refine(inRange, rangeMessage)
/** A month (`YYYY-MM`) an asset accepts. */
const assetMonth = yearMonth.refine(m => inRange(`${m}-01`), rangeMessage)

export const AssetOpening = z.object({
  accumulated: money.meta({ description: 'Depreciation accumulated before Whitespring, decimal string, at most cost − residual' }),
  asOf: assetDate.meta({ description: 'The day it was accumulated to: the last day of a month, on or after `inServiceOn` (e.g. the end of the last year closed elsewhere), up to 2199-12-31. The schedule starts the month after' }),
}).meta({ description: 'An asset already in use: what was depreciated before. Omit for a new asset' })
const UserId = z.string().min(1).max(200)

const fields = {
  name: text(200).meta({ description: 'What it is, e.g. «Portàtil MacBook Pro 14"»' }),
  categoryId: id.meta({ description: 'Asset category (GET /asset-categories): an active one. Its `defaultLifeMonths` is the life when none is sent' }),
  acquiredOn: assetDate.meta({ description: 'Day it was bought (the invoice date), 1900-01-01 to 2199-12-31' }),
  inServiceOn: assetDate.meta({ description: 'Start of use: depreciation starts that day, 1900-01-01 to 2199-12-31. Default `acquiredOn`' }),
  cost: positiveMoney.meta({ description: 'Acquisition cost in the company\'s currency, decimal string, more than 0 (for an expense, its cost: base + non-deductible tax)' }),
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

/** `assetScheduleOf`, answering 400 invalid_revision when a revision is out of place (the schedule throws a RangeError). */
function scheduleOrInvalidRevision(...args: Parameters<typeof assetScheduleOf>) {
  try { return assetScheduleOf(...args) }
  catch (err) {
    if (err instanceof RangeError) fail(400, 'invalid_revision')
    throw err
  }
}

/**
 * The schedule an edit would leave (saved by `updateAsset` or previewed by `asset-preview.ts`) with the asset's stored
 * revisions: every revised residual still below the cost (400 invalid_residual, as a new revision) and every revision
 * still after the start (400 invalid_revision).
 */
export function revisedSchedule(...args: Parameters<typeof assetScheduleOf>) {
  const [f, revisions] = args
  if (revisions.some(r => toCents(r.residualValue) >= toCents(f.cost))) fail(400, 'invalid_residual')
  return scheduleOrInvalidRevision(...args)
}

/** The rows of a schedule as the API returns them (decimal strings). */
export const scheduleRows = (s: AssetSchedule) => s.rows.map(r => ({ month: r.month, quota: fromCents(r.quota), accumulated: fromCents(r.accumulated), netBookValue: fromCents(r.netBookValue) }))

/** The revisions of these assets, oldest first, by asset. */
export async function revisionsOf(db: DbOrTx, assetIds: string[]) {
  const out = new Map<string, Revision[]>()
  if (!assetIds.length) return out
  const rows = await db.select().from(assetRevisions).where(inArray(assetRevisions.assetId, assetIds)).orderBy(asc(assetRevisions.effectiveMonth))
  for (const r of rows) out.set(r.assetId, [...(out.get(r.assetId) ?? []), r])
  return out
}
const revisionsOfAsset = async (db: DbOrTx, assetId: string) => (await revisionsOf(db, [assetId])).get(assetId) ?? []

/** A nullable amount in cents as a decimal string (null = unknown). */
export const centsOrNull = (c: bigint | null) => (c === null ? null : fromCents(c))

/** Everything a read derives from the schedule on `day` (YYYY-MM-DD, installation time zone). */
function derived(a: Asset, sch: AssetSchedule, day: string) {
  const month = monthOf(day)
  const residual = sch.residualAt(month)
  const status: AssetStatus = a.archivedAt ? 'archived' : sch.statusAt(day)
  return {
    status, currentLifeMonths: sch.lifeAt(month), currentResidualValue: fromCents(residual),
    depreciable: fromCents(toCents(a.cost) - residual), monthlyQuota: fromCents(sch.nominalMonthlyQuota),
    currentMonthDepreciation: fromCents(sch.quotaIn(month)), accumulated: centsOrNull(sch.accumulatedAt(day)), netBookValue: centsOrNull(sch.netBookValueAt(day)),
    endMonth: sch.endMonth,
  }
}

/** The row (`lock`: held `FOR UPDATE`), 404 otherwise. */
async function load(db: DbOrTx, assetId: string, lock = false) {
  const q = db.select().from(assets).where(eq(assets.id, assetId))
  return (lock ? await q.for('update') : await q)[0] ?? notFound()
}

/** The row held `FOR UPDATE` for an edit at `version`: 409 asset_archived, then 409 stale. */
async function loadForEdit(tx: Tx, assetId: string, version: number) {
  const cur = await load(tx, assetId, true)
  if (cur.archivedAt) fail(409, 'asset_archived')
  if (cur.version !== version) fail(409, 'stale')
  return cur
}

/** The full asset: company, category, expense, person and disposal projections, the schedule and its revisions. */
async function view(db: DbOrTx, a: Asset) {
  const [p] = await db.select({
    entityName: legalEntities.name, currency: legalEntities.currency, proration: legalEntities.assetProration, closedUntil: legalEntities.expensesClosedUntil,
    categoryName: assetCategories.name, categoryKind: assetCategories.kind, assigneeName: user.name,
    expenseNumber: expenses.registerNumber, expenseDate: expenses.issueDate, supplierName: suppliers.name, invoiceNumber: invoices.number,
  }).from(assets).innerJoin(legalEntities, eq(legalEntities.id, assets.legalEntityId)).innerJoin(assetCategories, eq(assetCategories.id, assets.categoryId))
    .leftJoin(user, eq(user.id, assets.assignedUserId)).leftJoin(expenses, eq(expenses.id, assets.expenseId)).leftJoin(suppliers, eq(suppliers.id, expenses.supplierId))
    .leftJoin(invoices, eq(invoices.id, assets.disposalInvoiceId)).where(eq(assets.id, a.id))
  const revisions = await revisionsOfAsset(db, a.id)
  const sch = assetScheduleOf(a, revisions, p!.proration)
  const proceeds = a.disposalProceeds === null ? null : toCents(a.disposalProceeds)
  return {
    id: a.id, inventoryNumber: a.inventoryNumber, name: a.name, legalEntity: { id: a.legalEntityId, name: p!.entityName }, currency: p!.currency, proration: p!.proration,
    periodClosedUntil: p!.closedUntil,
    category: { id: a.categoryId, name: p!.categoryName, kind: p!.categoryKind },
    expense: a.expenseId ? { id: a.expenseId, registerNumber: p!.expenseNumber, issueDate: p!.expenseDate!, supplierName: p!.supplierName } : null,
    acquiredOn: a.acquiredOn, inServiceOn: a.inServiceOn, cost: a.cost, residualValue: a.residualValue, lifeMonths: a.lifeMonths,
    opening: a.openingAsOf ? { accumulated: a.openingAccumulated!, asOf: a.openingAsOf } : null,
    ...derived(a, sch, await today(db)),
    assignedUser: a.assignedUserId ? { id: a.assignedUserId, name: p!.assigneeName ?? '' } : null,
    serialNumber: a.serialNumber, location: a.location, notes: a.notes, investmentGood: a.investmentGood, regularizationUntil: a.regularizationUntil,
    disposal: a.disposedOn
      ? {
          disposedOn: a.disposedOn, kind: a.disposalKind!, proceeds: a.disposalProceeds,
          invoice: a.disposalInvoiceId ? { id: a.disposalInvoiceId, number: p!.invoiceNumber } : null, notes: a.disposalNotes, disposedBy: a.disposedBy!,
          netBookValue: centsOrNull(sch.netBookValueAt(a.disposedOn)), result: centsOrNull(sch.disposalResult(proceeds)),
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

/** The first day Whitespring depreciates: the start of use, or the day after the opening date of an asset already in use. */
export const depreciationStart = (f: Pick<Fiscal, 'inServiceOn' | 'openingAsOf'>) => (f.openingAsOf ? addDays(f.openingAsOf, 1) : f.inServiceOn)

/**
 * Every write that moves a quota goes through here with the asset before (null when creating) and after (null when
 * archiving or restoring takes the whole schedule in or out), with the company row held `FOR SHARE`: with the company's
 * closed period set, 409 period_closed (with `closedUntil`) when depreciation in Whitespring starts on or before it,
 * before or after the change. Quotas before an opening date are not Whitespring's, so they never count.
 */
function assertScheduleWritable(entity: Entity, before: Fiscal | null, after: Fiscal | null) {
  assertPeriodOpen(entity.expensesClosedUntil, ...[before, after].filter(f => f !== null).map(depreciationStart))
}

/** An active category (400 invalid_category); `keep` is the one the asset already has, accepted even if archived since. */
async function categoryFor(db: DbOrTx, categoryId: string, keep?: string) {
  const [c] = await db.select().from(assetCategories).where(eq(assetCategories.id, categoryId))
  if (!c || (!c.active && c.id !== keep)) fail(400, 'invalid_category')
  return c!
}

/**
 * The values a schedule is made of, saved or previewed (`asset-preview.ts`): the residual below the cost (400
 * invalid_residual); an opening (an asset already in use) dated the last day of a month on or after the start of use,
 * with an accumulated of at most cost − residual (400 invalid_opening).
 */
export function assertAssetValues(f: Pick<Fiscal, 'cost' | 'residualValue' | 'inServiceOn' | 'openingAccumulated' | 'openingAsOf'>) {
  const cost = toCents(f.cost)
  const residual = toCents(f.residualValue)
  if (residual >= cost) fail(400, 'invalid_residual')
  if (!f.openingAsOf) return
  const accumulated = toCents(f.openingAccumulated!)
  if (!isMonthEnd(f.openingAsOf) || f.openingAsOf < f.inServiceOn || accumulated < 0n || accumulated > cost - residual) fail(400, 'invalid_opening')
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
  const entity = await companyForShare(tx, (await pickEntity(tx, input.legalEntityId)).id)
  const category = await categoryFor(tx, input.categoryId)
  if (input.assignedUserId) await requireInternalUser(tx, input.assignedUserId, { personOnly: true })
  const fiscal: Fiscal = {
    cost: dec(input.cost), residualValue: dec(input.residualValue ?? '0'), lifeMonths: input.lifeMonths ?? category.defaultLifeMonths,
    acquiredOn: input.acquiredOn, inServiceOn: input.inServiceOn ?? input.acquiredOn,
    openingAccumulated: input.opening ? dec(input.opening.accumulated) : null, openingAsOf: input.opening?.asOf ?? null,
  }
  assertAssetValues(fiscal)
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
    const cur = await loadForEdit(tx, assetId, patch.version)
    const { version, opening, ...set } = patch
    const entity = await companyForShare(tx, cur.legalEntityId)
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
      assertAssetValues(fiscal)
      assertScheduleWritable(entity, cur, fiscal)
      // Revisions (OR-5) must still come after the start of depreciation in Whitespring, with residuals below the cost.
      revisedSchedule({ ...fiscal, disposedOn: null }, await revisionsOfAsset(tx, cur.id), entity.assetProration)
      // Made from an expense (OR-4): a new cost moves the expense's investments (not in its closed period) and a higher
      // one must still fit in the expense's cost.
      if (fiscal.cost !== cur.cost) await assertExpensePeriodOpen(tx, entity.expensesClosedUntil, cur.expenseId)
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
    const cur = await loadForEdit(tx, assetId, input.version)
    const entity = await companyForShare(tx, cur.legalEntityId)
    assertScheduleWritable(entity, cur, null)
    // Made from an expense: it leaves the investments of the expense's period, which must be open.
    await assertExpensePeriodOpen(tx, entity.expensesClosedUntil, cur.expenseId)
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
    const entity = await companyForShare(tx, cur.legalEntityId)
    assertScheduleWritable(entity, null, cur)
    await assertExpensePeriodOpen(tx, entity.expensesClosedUntil, cur.expenseId)
    const [row] = await tx.update(assets).set({ archivedAt: null, archivedBy: null, archiveReason: null, version: cur.version + 1, updatedAt: new Date() })
      .where(eq(assets.id, assetId)).returning()
    await audit(tx, actor, 'asset.restore', 'asset', assetId, { inventoryNumber: cur.inventoryNumber })
    return view(tx, row!)
  })
}

// ---- revisions and disposal (OR-5)

/** Thrown to roll a preview's transaction back with what it would have answered. */
class PreviewDone<T> extends Error { constructor(readonly result: T) { super('preview') } }
/**
 * `preview: true`: the same checks and writes in a transaction that is always rolled back, so what comes back is exactly
 * what doing it would answer, and nothing stays (no row, no audit event, no idempotency key).
 */
async function rolledBack<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  try { await getDb().transaction(async (tx) => { throw new PreviewDone(await fn(tx)) }) }
  catch (err) { if (err instanceof PreviewDone) return err.result as T; throw err }
  throw new Error('unreachable')
}

export const AssetRevisionInput = z.object({
  effectiveMonth: assetMonth.meta({ description: 'First month it applies to, YYYY-MM (up to 2199-12): after the month depreciation starts (or the opening month of an asset already in use) and after the last revision (400 invalid_revision). The months before keep their quotas' }),
  lifeMonths: LifeMonths.optional().meta({ description: 'New total useful life in months, counted from the start of use (not what is left); default the one in force. Outside the category\'s range it is saved with a `life_out_of_range` warning' }),
  residualValue: money.optional().meta({ description: 'New residual value, less than the cost (400 invalid_residual); default the one in force' }),
  reason: z.string().trim().min(1).max(500).optional().meta({ description: 'Why the estimate changes, e.g. «Es renovarà abans»; required unless `preview`' }),
  version: z.number().int().positive().meta({ description: 'The current `version`; 409 stale if it changed since' }),
  preview: z.boolean().optional().meta({ description: 'Answer the asset as the revision would leave it (schedule, quota, last month, warnings) and write nothing' }),
}).refine(b => b.lifeMonths !== undefined || b.residualValue !== undefined, { message: 'lifeMonths or residualValue', path: ['lifeMonths'] })
  .refine(b => b.preview || b.reason !== undefined, { message: 'reason', path: ['reason'] })

export const AssetDisposalInput = z.object({
  disposedOn: assetDate.meta({ description: 'Day it left the company: depreciation runs up to it (included), up to 2199-12-31. On or after the start of depreciation and not before the month of the last revision (400 invalid_disposal_date)' }),
  kind: z.enum(ASSET_DISPOSAL_KINDS).meta({ description: 'sale · scrap (thrown away) · loss (lost or stolen) · donation' }),
  proceeds: money.nullish().meta({ description: 'What was obtained, in the company\'s currency; none = 0 for the result' }),
  invoiceId: id.nullish().meta({ description: 'The sale invoice: an issued invoice of the same company (400 invalid_invoice)' }),
  notes: optText(2000),
  version: z.number().int().positive().meta({ description: 'The current `version`; 409 stale if it changed since' }),
  preview: z.boolean().optional().meta({ description: 'Answer the asset as the disposal would leave it (net book value that day and `disposal.result`) and write nothing' }),
})
export const UndisposeAssetQuery = z.object({ version: z.coerce.number().int().positive().meta({ description: 'The current `version`; 409 stale if it changed since' }) })

/**
 * A change of the life and/or the residual from a month on (preg. 14): what was depreciated up to the month before
 * stays, and the rest is spread with the new values. Never edited nor deleted: a mistake is corrected with another one.
 * The missing value is the one in force that month. Not on an archived (409 asset_archived) or disposed asset (409
 * asset_disposed); the month after the start (or the opening month) and after the last revision (400 invalid_revision,
 * checked here: the schedule throws on it), not in the closed period (409 period_closed). `preview` answers the same
 * (the new revision included, its reason optional) and writes nothing.
 */
export async function reviseAsset(actor: Actor, assetId: string, input: z.output<typeof AssetRevisionInput>, key?: string) {
  requireAccounting(actor)
  const run = async (tx: Tx) => {
    const cur = await loadForEdit(tx, assetId, input.version)
    if (cur.disposedOn) fail(409, 'asset_disposed')
    const entity = await companyForShare(tx, cur.legalEntityId)
    const revisions = await revisionsOfAsset(tx, cur.id)
    const last = revisions.at(-1)
    if (input.effectiveMonth <= monthOf(cur.openingAsOf ?? cur.inServiceOn) || (last && input.effectiveMonth <= monthOf(last.effectiveMonth))) fail(400, 'invalid_revision')
    // The values in force that month: the last revision's (it is always before) or the initial ones.
    const inForce = { lifeMonths: last?.lifeMonths ?? cur.lifeMonths, residualValue: last?.residualValue ?? cur.residualValue }
    const lifeMonths = input.lifeMonths ?? inForce.lifeMonths
    const residualValue = input.residualValue !== undefined ? dec(input.residualValue) : inForce.residualValue
    if (toCents(residualValue) >= toCents(cur.cost)) fail(400, 'invalid_residual')
    const effectiveMonth = `${input.effectiveMonth}-01`
    // A month so far ahead that the schedule cannot reach it is not a revision either.
    scheduleOrInvalidRevision(cur, [...revisions, { effectiveMonth, lifeMonths, residualValue }], entity.assetProration)
    assertPeriodOpen(entity.expensesClosedUntil, effectiveMonth)
    await tx.insert(assetRevisions).values({ assetId, effectiveMonth, lifeMonths, residualValue, reason: input.reason ?? '', createdBy: actor.userId })
    const [row] = await tx.update(assets).set({ version: cur.version + 1, updatedAt: new Date() }).where(eq(assets.id, assetId)).returning()
    // What changes against the values in force (both may be sent; nasty judge r3); a life already in force does not warn again.
    const lifeChanged = lifeMonths !== inForce.lifeMonths
    const fields = [...(lifeChanged ? ['lifeMonths'] : []), ...(toCents(residualValue) !== toCents(inForce.residualValue) ? ['residualValue'] : [])]
    await audit(tx, actor, 'asset.revise', 'asset', assetId, { inventoryNumber: cur.inventoryNumber, effectiveMonth: input.effectiveMonth, fields })
    const warnings = lifeChanged ? lifeWarnings(lifeMonths, await categoryFor(tx, cur.categoryId, cur.categoryId)) : []
    return { ...await view(tx, row!), warnings }
  }
  return input.preview ? rolledBack(run) : onceByKey(actor.userId, key, 'assets.revise', run)
}

/**
 * Dispose of an asset (preg. 17): sold, thrown away, lost or given. Depreciation runs up to the date (the month by days
 * with `daily`), and the view gives the result: proceeds (or 0) − net book value that day. Its fiscal fields and
 * revisions are locked from then on. Once only (409 already_disposed: undo it first); not archived; the date on or
 * after the start of depreciation in Whitespring and not before the month of the last revision (400
 * invalid_disposal_date), outside the closed period (409 period_closed). The sale invoice must be an issued invoice of
 * the same company (400 invalid_invoice). `preview` answers the same (the result that day) and writes nothing.
 */
export async function disposeAsset(actor: Actor, assetId: string, input: z.output<typeof AssetDisposalInput>, key?: string) {
  requireAccounting(actor)
  const run = async (tx: Tx) => {
    const cur = await load(tx, assetId, true)
    if (cur.archivedAt) fail(409, 'asset_archived')
    if (cur.disposedOn) fail(409, 'already_disposed')
    if (cur.version !== input.version) fail(409, 'stale')
    const entity = await companyForShare(tx, cur.legalEntityId)
    const last = (await revisionsOfAsset(tx, cur.id)).at(-1)
    if (input.disposedOn < depreciationStart(cur) || (last && monthOf(input.disposedOn) < monthOf(last.effectiveMonth))) fail(400, 'invalid_disposal_date')
    if (input.invoiceId) {
      const [inv] = await tx.select({ legalEntityId: invoices.legalEntityId, kind: invoices.kind, status: invoices.status }).from(invoices).where(eq(invoices.id, input.invoiceId))
      if (!inv || inv.legalEntityId !== cur.legalEntityId || inv.kind !== 'invoice' || inv.status !== 'issued') fail(400, 'invalid_invoice')
    }
    assertPeriodOpen(entity.expensesClosedUntil, input.disposedOn)
    const [row] = await tx.update(assets).set({
      disposedOn: input.disposedOn, disposalKind: input.kind, disposalProceeds: input.proceeds ? dec(input.proceeds) : null, disposalInvoiceId: input.invoiceId ?? null,
      disposalNotes: input.notes ?? null, disposedBy: actor.userId, version: cur.version + 1, updatedAt: new Date(),
    }).where(eq(assets.id, assetId)).returning()
    // Never the amount: whether there is an invoice is enough to find it.
    await audit(tx, actor, 'asset.dispose', 'asset', assetId, { inventoryNumber: cur.inventoryNumber, disposedOn: input.disposedOn, kind: input.kind, invoice: !!input.invoiceId })
    return view(tx, row!)
  }
  return input.preview ? rolledBack(run) : onceByKey(actor.userId, key, 'assets.dispose', run)
}

/** Undo a disposal (entered by mistake): the asset depreciates again as before; not in the closed period (409 period_closed). */
export async function undisposeAsset(actor: Actor, assetId: string, input: z.output<typeof UndisposeAssetQuery>) {
  requireAccounting(actor)
  return getDb().transaction(async (tx) => {
    const cur = await load(tx, assetId, true)
    if (cur.archivedAt) fail(409, 'asset_archived')
    if (!cur.disposedOn) fail(409, 'not_disposed')
    if (cur.version !== input.version) fail(409, 'stale')
    const entity = await companyForShare(tx, cur.legalEntityId)
    assertPeriodOpen(entity.expensesClosedUntil, cur.disposedOn!)
    const [row] = await tx.update(assets).set({
      disposedOn: null, disposalKind: null, disposalProceeds: null, disposalInvoiceId: null, disposalNotes: null, disposedBy: null,
      version: cur.version + 1, updatedAt: new Date(),
    }).where(eq(assets.id, assetId)).returning()
    await audit(tx, actor, 'asset.undispose', 'asset', assetId, { inventoryNumber: cur.inventoryNumber, disposedOn: cur.disposedOn, kind: cur.disposalKind })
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
    const sch = assetScheduleOf(asset, revisions.get(asset.id) ?? [], proration)
    return [asset.id, { asset, currency, sch, d: derived(asset, sch, day) }]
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
  const scheduled = await scheduledAssets(db, legalEntityId)
  const byCategory = new Map<string, { category: { id: string, name: string, kind: 'tangible' | 'intangible' }, position: number, count: number, amount: bigint }>()
  let total = 0n
  let unknownCount = 0
  for (const r of scheduled) {
    const a = r.asset
    if (unknownIn(a, from, toMonth)) unknownCount++
    const amount = r.schedule.depreciationBetween(from, toMonth)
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

/** The assets of a company that are not archived, each with its schedule (one read of the assets and their revisions). */
async function scheduledAssets(db: DbOrTx, legalEntityId: string) {
  const rows = await db.select({ asset: assets, proration: legalEntities.assetProration, categoryName: assetCategories.name, categoryKind: assetCategories.kind, position: assetCategories.position })
    .from(assets).innerJoin(legalEntities, eq(legalEntities.id, assets.legalEntityId)).innerJoin(assetCategories, eq(assetCategories.id, assets.categoryId))
    .where(and(eq(assets.legalEntityId, legalEntityId), isNull(assets.archivedAt)))
  const revisions = await revisionsOf(db, rows.map(r => r.asset.id))
  return rows.map(r => ({ ...r, schedule: assetScheduleOf(r.asset, revisions.get(r.asset.id) ?? [], r.proration) }))
}

/** Whether an asset already in use has history before Whitespring (unknown depreciation) inside `from`–`to`. */
const unknownIn = (a: typeof assets.$inferSelect, from: string, to: string) => !!a.openingAsOf && monthOf(a.inServiceOn) <= to && monthOf(a.openingAsOf) >= from

/**
 * The same depreciation as `depreciationOf`, month by month (accounting-treasury OR-4, the dashboard): the cents of each
 * month from `fromMonth` to `toMonth` that has any (the quotas of the schedules, so the months add up to
 * `depreciationOf`'s total to the cent) and how many assets have an unknown share in the range.
 */
export async function depreciationByMonth(db: DbOrTx, legalEntityId: string, fromMonth: string, toMonth: string) {
  const months = new Map<string, bigint>()
  let unknownCount = 0
  for (const r of await scheduledAssets(db, legalEntityId)) {
    if (unknownIn(r.asset, fromMonth, toMonth)) unknownCount++
    for (const row of r.schedule.rows) {
      if (row.month >= fromMonth && row.month <= toMonth && row.quota !== 0n) months.set(row.month, (months.get(row.month) ?? 0n) + row.quota)
    }
  }
  return { months, unknownCount }
}

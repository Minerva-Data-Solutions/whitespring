// Asset exports (accounting-assets OR-8, spec «Exportacions»): what the tax adviser needs about a company's assets
// without retyping it. Archived assets (mistakes) are never in them. Amounts are decimal strings in the company's
// currency, computed from each asset's schedule (never stored) exactly as the asset page and the expense summary do.
// CSV by default (`toCsv` neutralises formulas), JSON with `format=json`; as MCP or assistant tools, always JSON.
// Anyone with the accounting flag, agents included, reads them.
//
//   register  one row per asset that the year concerns: in service before it with a net book value at its start,
//             depreciating or disposed of in it, or bought in it. Accumulated at the start of the year, the year's
//             depreciation, and the accumulated and net book value at its end (or on the disposal day): start + year =
//             end, and the year's depreciation adds up to the expense summary's for the same year. An asset already in
//             use whose history before Whitespring (up to its opening date) falls in or before the year has an unknown
//             start or year: those cells are empty and the row says `unknown`, never 0.
//   schedule  one row per asset and month of its schedule within `from`–`to`: quota, accumulated and net book value.
//
// Each one reads in a single read-only REPEATABLE READ transaction (`snapshot`), so an edit committed meanwhile never
// mixes an asset's old values with its new revisions.
import { and, asc, eq, isNull, sql } from 'drizzle-orm'
import { z } from 'zod'
import { type DbOrTx } from '../../database'
import { assetCategories, assets, expenses, legalEntities, suppliers } from '../../database/schema'
import type { Actor } from '../access/actor'
import { fail, notFound } from '../errors'
import { toCsv } from '../exports'
import { fromCents, toCents } from '../../../shared/utils/money'
import { id } from '../../utils/schemas'
import { requireAccounting } from './access'
import { monthOf } from './asset-schedule'
import { assetScheduleOf, revisionsOf } from './assets'
import { snapshot } from './expense-exports'

const format = z.enum(['csv', 'json']).optional().meta({ description: 'csv (default, a file) or json' })
const yearMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/)

export const AssetRegisterQuery = z.object({
  legalEntityId: id.meta({ description: 'The company whose assets they are' }),
  year: z.coerce.number().int().min(2000).max(2100).meta({ description: 'The year: depreciation of its months, values at its start and end' }),
  format,
})
/** Longest schedule export: ten years of months. */
const MAX_SCHEDULE_MONTHS = 120
export const AssetScheduleQuery = z.object({
  legalEntityId: id.meta({ description: 'The company whose assets they are' }),
  from: yearMonth.meta({ description: 'First month, YYYY-MM' }),
  to: yearMonth.meta({ description: 'Last month, YYYY-MM (on or after `from`, at most 120 months: else 400 invalid_month_range)' }),
  format,
})

const m = (c: bigint | null) => (c === null ? null : fromCents(c))
const monthIndex = (s: string) => Number(s.slice(0, 4)) * 12 + Number(s.slice(5, 7)) - 1

async function companyOf(db: DbOrTx, legalEntityId: string) {
  const [e] = await db.select({ id: legalEntities.id, currency: legalEntities.currency, proration: legalEntities.assetProration }).from(legalEntities).where(eq(legalEntities.id, legalEntityId))
  return e ?? notFound()
}

/** The company's assets (not archived) in inventory order, with their schedules computed once. */
async function schedulesOf(db: DbOrTx, legalEntityId: string) {
  const company = await companyOf(db, legalEntityId)
  const rows = await db.select({ a: assets, category: assetCategories.name, expenseNumber: expenses.registerNumber, supplierName: suppliers.name })
    .from(assets).innerJoin(assetCategories, eq(assetCategories.id, assets.categoryId))
    .leftJoin(expenses, eq(expenses.id, assets.expenseId)).leftJoin(suppliers, eq(suppliers.id, expenses.supplierId))
    .where(and(eq(assets.legalEntityId, company.id), isNull(assets.archivedAt)))
    .orderBy(sql`${assets.inventoryNumber} collate "C"`, asc(assets.id))
  const revisions = await revisionsOf(db, rows.map(r => r.a.id))
  return {
    company,
    assets: rows.map((r) => {
      const revs = revisions.get(r.a.id) ?? []
      return { ...r, revisions: revs, sch: assetScheduleOf(r.a, revs, company.proration) }
    }),
  }
}

// ---- the register of the year

export async function assetRegister(actor: Actor, q: Omit<z.output<typeof AssetRegisterQuery>, 'format'>) {
  requireAccounting(actor)
  return snapshot(db => registerRows(db, q))
}

async function registerRows(db: DbOrTx, q: Omit<z.output<typeof AssetRegisterQuery>, 'format'>) {
  const { company, assets: all } = await schedulesOf(db, q.legalEntityId)
  const first = `${q.year}-01-01`
  const last = `${q.year}-12-31`
  const from = `${q.year}-01`
  const to = `${q.year}-12`
  const before = `${q.year - 1}-12`
  return all.flatMap(({ a, category, expenseNumber, supplierName, revisions, sch }) => {
    if (a.disposedOn && a.disposedOn < first) return [] // gone before the year
    if (a.acquiredOn > last && a.inServiceOn > last) return [] // not yet the company's
    const disposedInYear = !!a.disposedOn && a.disposedOn <= last
    // The months before an opening date are not Whitespring's: the year (or its start) is unknown when it touches them.
    const unknownYear = !!a.openingAsOf && monthOf(a.inServiceOn) <= to && monthOf(a.openingAsOf) >= from
    const inServiceBefore = a.inServiceOn < first
    const start = !inServiceBefore ? 0n : sch.accumulatedAt(before)
    const depreciation = unknownYear ? null : sch.depreciationBetween(from, to)
    // At the end of the year, or on the disposal day (the schedule stops that month); 0 while not in use yet.
    const end = a.inServiceOn > last ? 0n : sch.accumulatedAt(disposedInYear ? a.disposedOn! : to)
    const cost = toCents(a.cost)
    const net = end === null ? null : cost - end
    const startNet = start === null ? null : cost - start
    // In use before the year, it is concerned while it had a value at its start, depreciated or left in the year; one
    // that starts (or was bought) in it always is.
    const concerned = !inServiceBefore || startNet === null || startNet > 0n || depreciation === null || depreciation !== 0n || disposedInYear
    if (!concerned) return []
    const endMonth = monthOf(disposedInYear ? a.disposedOn! : last)
    const inForce = revisions.filter(r => monthOf(r.effectiveMonth) <= endMonth).at(-1)
    const proceeds = a.disposalProceeds === null ? null : toCents(a.disposalProceeds)
    return [{
      assetId: a.id, inventoryNumber: a.inventoryNumber, name: a.name, category, acquiredOn: a.acquiredOn, inServiceOn: a.inServiceOn,
      cost: a.cost, residualValue: fromCents(sch.residualAt(endMonth)), lifeMonths: inForce?.lifeMonths ?? a.lifeMonths, currency: company.currency,
      openingAccumulated: a.openingAccumulated, openingAsOf: a.openingAsOf,
      accumulatedStart: m(start), depreciation: m(depreciation), accumulatedEnd: m(end), netBookValueEnd: m(net),
      disposedOn: disposedInYear ? a.disposedOn : null, disposalKind: disposedInYear ? a.disposalKind : null,
      disposalProceeds: disposedInYear ? a.disposalProceeds : null, disposalResult: disposedInYear ? m(sch.disposalResult(proceeds)) : null,
      investmentGood: a.investmentGood, regularizationUntil: a.regularizationUntil, expenseRegisterNumber: expenseNumber, supplierName,
      unknown: start === null || depreciation === null || end === null,
    }]
  })
}

const REGISTER_COLUMNS = [
  ['inventory_number', 'inventoryNumber'], ['name', 'name'], ['category', 'category'], ['acquired_on', 'acquiredOn'], ['in_service_on', 'inServiceOn'],
  ['cost', 'cost'], ['residual_value', 'residualValue'], ['life_months', 'lifeMonths'], ['currency', 'currency'],
  ['opening_accumulated', 'openingAccumulated'], ['opening_as_of', 'openingAsOf'], ['accumulated_start', 'accumulatedStart'],
  ['depreciation', 'depreciation'], ['accumulated_end', 'accumulatedEnd'], ['net_book_value_end', 'netBookValueEnd'], ['disposed_on', 'disposedOn'],
  ['disposal_kind', 'disposalKind'], ['disposal_proceeds', 'disposalProceeds'], ['disposal_result', 'disposalResult'], ['investment_good', 'investmentGood'],
  ['regularization_until', 'regularizationUntil'], ['expense_register_number', 'expenseRegisterNumber'], ['supplier_name', 'supplierName'],
  ['unknown', 'unknown'],
] as const

export const assetRegisterCsv = (rows: Awaited<ReturnType<typeof assetRegister>>) =>
  toCsv(REGISTER_COLUMNS.map(([h]) => h), rows.map(r => REGISTER_COLUMNS.map(([, k]) => r[k])))

// ---- the schedule of a range of months

export async function assetScheduleExport(actor: Actor, q: Omit<z.output<typeof AssetScheduleQuery>, 'format'>) {
  requireAccounting(actor)
  const span = monthIndex(q.to) - monthIndex(q.from)
  if (span < 0 || span >= MAX_SCHEDULE_MONTHS) fail(400, 'invalid_month_range')
  return snapshot(async (db) => {
    const { company, assets: all } = await schedulesOf(db, q.legalEntityId)
    return all.flatMap(({ a, category, sch }) => sch.rows.filter(r => r.month >= q.from && r.month <= q.to).map(r => ({
      assetId: a.id, inventoryNumber: a.inventoryNumber, name: a.name, category, month: r.month,
      quota: fromCents(r.quota), accumulated: fromCents(r.accumulated), netBookValue: fromCents(r.netBookValue), currency: company.currency,
    })))
  })
}

const SCHEDULE_COLUMNS = [
  ['inventory_number', 'inventoryNumber'], ['name', 'name'], ['category', 'category'], ['month', 'month'], ['quota', 'quota'],
  ['accumulated', 'accumulated'], ['net_book_value', 'netBookValue'], ['currency', 'currency'],
] as const

export const assetScheduleCsv = (rows: Awaited<ReturnType<typeof assetScheduleExport>>) =>
  toCsv(SCHEDULE_COLUMNS.map(([h]) => h), rows.map(r => SCHEDULE_COLUMNS.map(([, k]) => r[k])))

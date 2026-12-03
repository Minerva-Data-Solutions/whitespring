// Assets (accounting-assets OR-3): the API's shapes for the asset pages and a month label. Presentation only: every
// amount and every schedule comes from the server.

export const ASSET_STATUSES = ['active', 'fully_depreciated', 'disposed', 'archived'] as const
export type AssetStatus = typeof ASSET_STATUSES[number]

export interface AssetScheduleRow { month: string, quota: string, accumulated: string, netBookValue: string }
export interface AssetWarning { code: 'life_out_of_range', minYears: number | null, maxYears: number | null }

export interface Asset {
  id: string, inventoryNumber: string, name: string, status: AssetStatus, legalEntity: { id: string, name: string }, currency: string
  proration: 'daily' | 'whole_month', category: { id: string, name: string, kind: 'tangible' | 'intangible' }
  expense: { id: string, registerNumber: string | null, issueDate: string, supplierName: string | null } | null
  acquiredOn: string, inServiceOn: string, cost: string, residualValue: string, lifeMonths: number
  opening: { accumulated: string, asOf: string } | null
  currentLifeMonths: number, currentResidualValue: string, depreciable: string, monthlyQuota: string, currentMonthDepreciation: string
  accumulated: string | null, netBookValue: string | null, endMonth: string | null
  assignedUser: { id: string, name: string } | null, serialNumber: string | null, location: string | null, notes: string | null
  investmentGood: boolean, regularizationUntil: string | null
  disposal: { disposedOn: string, kind: string, proceeds: string | null, invoice: { id: string, number: string | null } | null, notes: string | null, disposedBy: string, netBookValue: string | null, result: string | null } | null
  schedule: AssetScheduleRow[]
  revisions: { id: string, effectiveMonth: string, lifeMonths: number, residualValue: string, reason: string, createdBy: string, createdAt: string }[]
  archivedAt: string | null, archivedBy: string | null, archiveReason: string | null, createdBy: string, version: number, createdAt: string, updatedAt: string
}
export interface AssetSaved extends Asset { warnings: AssetWarning[] }

export interface AssetPreview {
  legalEntityId: string, currency: string, proration: 'daily' | 'whole_month', depreciable: string, monthlyQuota: string
  endMonth: string | null, rows: AssetScheduleRow[], warnings: AssetWarning[]
}

/** `YYYY-MM` → «gen. 2026» (a schedule's rows; `formatMonth` is the long form). */
export function shortMonth(month: string, locale: string) {
  try { return new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`)) }
  catch { return month }
}

/** A life in months as whole years and the months left (48 → 4 and 0; 30 → 2 and 6). */
export function lifeParts(months: number) {
  return { years: Math.floor(months / 12), months: months % 12 }
}

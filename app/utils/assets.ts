// Assets (accounting-assets OR-3): the API's shapes for the asset pages and a month name. Presentation only: every
// amount and every schedule comes from the server.

export const ASSET_STATUSES = ['active', 'fully_depreciated', 'disposed', 'archived'] as const
export type AssetStatus = typeof ASSET_STATUSES[number]

export const ASSET_DISPOSAL_KINDS = ['sale', 'scrap', 'loss', 'donation'] as const
export type AssetDisposalKind = typeof ASSET_DISPOSAL_KINDS[number]

export interface AssetScheduleRow { month: string, quota: string, accumulated: string, netBookValue: string }
export interface AssetWarning { code: 'life_out_of_range', minYears: number | null, maxYears: number | null }

export interface Asset {
  id: string, inventoryNumber: string, name: string, status: AssetStatus, legalEntity: { id: string, name: string }, currency: string
  proration: 'daily' | 'whole_month', periodClosedUntil: string | null, category: { id: string, name: string, kind: 'tangible' | 'intangible' }
  expense: { id: string, registerNumber: string | null, issueDate: string, supplierName: string | null } | null
  acquiredOn: string, inServiceOn: string, cost: string, residualValue: string, lifeMonths: number
  opening: { accumulated: string, asOf: string } | null
  currentLifeMonths: number, currentResidualValue: string, depreciable: string, monthlyQuota: string, currentMonthDepreciation: string
  accumulated: string | null, netBookValue: string | null, endMonth: string | null
  assignedUser: { id: string, name: string } | null, serialNumber: string | null, location: string | null, notes: string | null
  investmentGood: boolean, regularizationUntil: string | null
  disposal: { disposedOn: string, kind: AssetDisposalKind, proceeds: string | null, invoice: { id: string, number: string | null } | null, notes: string | null, disposedBy: string, netBookValue: string | null, result: string | null } | null
  schedule: AssetScheduleRow[]
  revisions: { id: string, effectiveMonth: string, lifeMonths: number, residualValue: string, reason: string, createdBy: string, createdAt: string }[]
  archivedAt: string | null, archivedBy: string | null, archiveReason: string | null, createdBy: string, version: number, createdAt: string, updatedAt: string
}
export interface AssetSaved extends Asset { warnings: AssetWarning[] }

export interface AssetPreview {
  legalEntityId: string, currency: string, proration: 'daily' | 'whole_month', depreciable: string, monthlyQuota: string
  endMonth: string | null, rows: AssetScheduleRow[], warnings: AssetWarning[]
}

/** The month alone (`2026-01` → «gener»), for a schedule already grouped by year. */
export function monthName(month: string, locale: string) {
  try { return new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`)) }
  catch { return month }
}

/** A life in months as whole years and the months left (48 → 4 and 0; 30 → 2 and 6). */
export function lifeParts(months: number) {
  return { years: Math.floor(months / 12), months: months % 12 }
}

// ---- hints about what the server will refuse (accounting-assets OR-5 and OR-6). The server is the guard: these only
// keep the page from offering what would surely fail and set the fields' minimums.

/** The first day Whitespring depreciates: the start of use, or the day after the opening date. */
export const depreciationStart = (a: Pick<Asset, 'inServiceOn' | 'opening'>) => (a.opening ? addDays(a.opening.asOf, 1) : a.inServiceOn)

/** Its depreciation starts in the company's closed period: fiscal fields, archiving and restoring are locked. */
export const fiscalClosed = (a: Asset) => !!a.periodClosedUntil && depreciationStart(a) <= a.periodClosedUntil

/** The earliest month a revision can start: after the start (or opening) month, the last revision and the closed period. */
export function firstRevisionMonth(a: Asset) {
  const floors = [(a.opening?.asOf ?? a.inServiceOn).slice(0, 7), a.revisions.at(-1)?.effectiveMonth.slice(0, 7), a.periodClosedUntil?.slice(0, 7)]
  return addMonths(floors.filter((m): m is string => !!m).sort().at(-1)!, 1)
}

/** The earliest disposal day: the start of depreciation, the month of the last revision, the day after the closed period. */
export function firstDisposalDay(a: Asset) {
  const floors = [depreciationStart(a), a.revisions.at(-1)?.effectiveMonth, a.periodClosedUntil ? addDays(a.periodClosedUntil, 1) : null]
  return floors.filter((d): d is string => !!d).sort().at(-1)!
}

/**
 * The life and residual a new revision starts from: those in force in the month it applies, which is always after the
 * last revision (`firstRevisionMonth`), so the last revision's (even one still to come) or the initial ones — what the
 * server applies to a field left out (nasty judge r3). Not `currentLifeMonths`/`currentResidualValue`: those are today's.
 */
export function revisionBase(a: Pick<Asset, 'lifeMonths' | 'residualValue' | 'revisions'>) {
  const last = a.revisions.at(-1)
  return { lifeMonths: last?.lifeMonths ?? a.lifeMonths, residualValue: last?.residualValue ?? a.residualValue }
}

/** `'100.5'` → 10050n; null for anything that is not a plain amount (the server answers it). */
function cents(amount: string) {
  const m = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(amount)
  return m ? BigInt(m[1]!) * 100n + BigInt((m[2] ?? '').padEnd(2, '0')) : null
}

/**
 * The body of a revision as typed (both fields always sent, an empty residual is 0), or null when both are the ones
 * already in force that month (`revisionBase`): a revision that would change nothing.
 */
export function revisionBody(a: Pick<Asset, 'lifeMonths' | 'residualValue' | 'revisions' | 'version'>, typed: { effectiveMonth: string, lifeMonths: string, residualValue: string }) {
  const base = revisionBase(a)
  const lifeMonths = Number(typed.lifeMonths)
  const residualValue = typed.residualValue.trim().replace(',', '.') || '0'
  const sameResidual = cents(residualValue) !== null && cents(residualValue) === cents(base.residualValue)
  if (lifeMonths === base.lifeMonths && sameResidual) return null
  return { effectiveMonth: typed.effectiveMonth, lifeMonths, residualValue, version: a.version }
}

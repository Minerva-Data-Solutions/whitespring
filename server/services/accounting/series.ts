// Numbering series (accounting-invoicing OR-2, accounting 07): one per issuing company and document kind, with a pattern
// and a counter. Issuing an invoice (OR-4) and sending a quote for the first time (OR-8) lock the series row
// (`seriesOf`), store the document and move the counter on (`takeNumber`) in the same transaction, so numbers are
// consecutive and never lost; here live the pattern rules, the numbering and the configuration.
import { and, eq, sql } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type DbOrTx } from '../../database'
import { legalEntities, numberSeries, SERIES_KINDS, type SeriesKind } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound, pgCode } from '../errors'
import { civilDate } from '../projects'
import { getSettings } from '../settings'
import { requireAccounting, requireAccountingAdmin } from './access'

/**
 * Default patterns: with the next number at 400, the first invoice of 2026 is F-2026-0400. The asset inventory
 * (accounting-assets) has no year: an asset keeps its number for as long as it is in use.
 */
export const DEFAULT_PATTERNS: Record<SeriesKind, string> = { invoice: 'F-{YYYY}-{N:4}', credit_note: 'R-{YYYY}-{N:4}', quote: 'P-{YYYY}-{N:4}', expense: 'D-{YYYY}-{N:4}', asset: 'A-{N:4}' }
/** The expense register (accounting-expenses) restarts every year; the others keep counting until the admin says otherwise. */
const RESETS_YEARLY: ReadonlySet<SeriesKind> = new Set(['expense'])

const TOKEN = /\{(YYYY|YY|N(?::([1-9]))?)\}/g
/** What may surround the tokens: letters, digits, spaces and . / _ - (a number ends up in file names and on paper). */
const LITERAL = /^[A-Za-z0-9 ./_-]*$/

/** A pattern has exactly one counter (`{N}` or `{N:k}`, k = 1…9 digits), optional year tokens and plain characters. */
export function validPattern(pattern: string) {
  if (!pattern || pattern.length > 40) return false
  const counters = [...pattern.matchAll(TOKEN)].filter(m => m[1]!.startsWith('N')).length
  return counters === 1 && LITERAL.test(pattern.replace(TOKEN, ''))
}

/** Whether the pattern carries the year (needed to restart the counter yearly without repeating numbers). */
export const patternHasYear = (pattern: string) => /\{YYYY\}|\{YY\}/.test(pattern)

/** Pure: the number for counter `n` in `year`. A counter longer than its padding is never cut. */
export function formatNumber(pattern: string, n: number, year: number) {
  return pattern.replace(TOKEN, (_, token: string, width?: string) => {
    if (token === 'YYYY') return String(year).padStart(4, '0')
    if (token === 'YY') return String(year % 100).padStart(2, '0')
    return String(n).padStart(width ? Number(width) : 1, '0')
  })
}

export interface SeriesState { pattern: string, nextNumber: number, resetYearly: boolean, lastYear: number | null }

/** Pure: the counter and number the next document issued in `year` gets (a yearly series restarts at 1 in a new year). */
export function upcomingNumber(s: SeriesState, year: number) {
  const n = s.resetYearly && s.lastYear != null && year > s.lastYear ? 1 : s.nextNumber
  return { n, number: formatNumber(s.pattern, n, year) }
}

// ---- numbering a document

type Row = typeof numberSeries.$inferSelect
const yearOf = (day: string) => Number(day.slice(0, 4))

/** The company's series for `kind` (409 series_missing). `lock` holds the row `FOR UPDATE` until the transaction ends. */
export async function seriesOf(db: DbOrTx, legalEntityId: string, kind: SeriesKind, lock = false) {
  const q = db.select().from(numberSeries).where(and(eq(numberSeries.legalEntityId, legalEntityId), eq(numberSeries.kind, kind)))
  const [series] = lock ? await q.for('update') : await q
  return series ?? fail(409, 'series_missing')
}

/** The number a document dated `day` would get now (someone else can still take it first). */
export const numberOn = (s: SeriesState, day: string) => upcomingNumber(s, yearOf(day)).number

/** Take the number for a document dated `day`: the counter moves on inside the transaction that holds the row. */
export async function takeNumber(tx: DbOrTx, s: Row, day: string) {
  const year = yearOf(day)
  // A yearly counter belongs to the newest year it numbered: going back would restart it and reuse that year's numbers.
  if (s.resetYearly && s.lastYear != null && year < s.lastYear) fail(409, 'date_before_last', { lastYear: s.lastYear })
  const { n, number } = upcomingNumber(s, year)
  await tx.update(numberSeries).set({ nextNumber: n + 1, issuedCount: sql`${numberSeries.issuedCount} + 1`, lastYear: year, updatedAt: new Date() }).where(eq(numberSeries.id, s.id))
  return number
}

/** For the write that stores a numbered document: a unique violation means the number was taken (409 number_taken). */
export const numberTaken = (number: string) => (err: unknown) => (pgCode(err) === '23505' ? fail(409, 'number_taken', { number }) : Promise.reject(err))

// ---- configuration (admin person with the accounting flag changes; whoever has the flag reads)

export const SeriesPattern = z.string().trim().refine(validPattern, { message: 'invalid pattern' })
  .meta({ description: 'Up to 40 characters: letters, digits, spaces and . / _ -, plus the tokens {YYYY}, {YY} and exactly one counter {N} or {N:k} (k digits, 1–9), e.g. F-{YYYY}-{N:4}' })
export const SeriesUpdate = z.object({
  pattern: SeriesPattern,
  nextNumber: z.number().int().min(1).max(2_000_000_000).meta({ description: 'Counter of the next document. Free until the series has issued something; afterwards only upwards, with a reason' }),
  resetYearly: z.boolean().meta({ description: 'Restart the counter at 1 with each new year (the pattern must carry the year)' }),
  reason: z.string().trim().min(1).max(500).optional().meta({ description: 'Required for any change once the series has issued something (audited); not needed for a preview' }),
  preview: z.boolean().optional().meta({ description: 'Return the series as it would be, with its next number, and write nothing' }),
  version: z.number().int().positive(),
})

/** The year documents are issued in now: the installation's time zone, not UTC. */
async function currentYear(db: DbOrTx) {
  return Number(civilDate((await getSettings(db)).timezone).slice(0, 4))
}

function view(r: Row, year: number) {
  return {
    id: r.id, legalEntityId: r.legalEntityId, kind: r.kind, pattern: r.pattern, nextNumber: r.nextNumber, resetYearly: r.resetYearly,
    lastYear: r.lastYear, issuedCount: r.issuedCount, locked: r.issuedCount > 0, nextPreview: upcomingNumber(r, year).number,
    version: r.version, createdAt: r.createdAt, updatedAt: r.updatedAt,
  }
}

/** The series of a new company, with the default patterns and the counter at 1 (inside its creation). */
export async function createDefaultSeries(tx: DbOrTx, legalEntityId: string) {
  await tx.insert(numberSeries).values(SERIES_KINDS.map(kind => ({ legalEntityId, kind, pattern: DEFAULT_PATTERNS[kind], resetYearly: RESETS_YEARLY.has(kind) }))).onConflictDoNothing()
}

export async function listNumberSeries(actor: Actor, legalEntityId: string) {
  requireAccounting(actor)
  const db = getDb()
  const [entity] = await db.select({ id: legalEntities.id }).from(legalEntities).where(eq(legalEntities.id, legalEntityId))
  if (!entity) notFound()
  const rows = await db.select().from(numberSeries).where(eq(numberSeries.legalEntityId, legalEntityId))
  const year = await currentYear(db)
  return rows.sort((a, b) => SERIES_KINDS.indexOf(a.kind) - SERIES_KINDS.indexOf(b.kind)).map(r => view(r, year))
}

/**
 * Change a series' pattern, counter or yearly restart. Once it has issued something (`issued_count > 0`, kept by
 * issuing) the counter only goes up (409 `series_locked`) and every change needs a reason; all changes are audited.
 */
export async function updateNumberSeries(actor: Actor, id: string, input: z.output<typeof SeriesUpdate>) {
  requireAccountingAdmin(actor)
  const { version, reason, preview, ...set } = input
  if (set.resetYearly && !patternHasYear(set.pattern)) fail(400, 'pattern_needs_year')
  return getDb().transaction(async (tx) => {
    const [cur] = await tx.select().from(numberSeries).where(eq(numberSeries.id, id)).for('update')
    if (!cur) notFound()
    if (cur!.version !== version) fail(409, 'stale')
    const locked = cur!.issuedCount > 0
    const changed = set.pattern !== cur!.pattern || set.nextNumber !== cur!.nextNumber || set.resetYearly !== cur!.resetYearly
    if (locked && set.nextNumber < cur!.nextNumber) fail(409, 'series_locked', { nextNumber: cur!.nextNumber })
    if (locked && changed && !reason && !preview) fail(400, 'reason_required')
    const year = await currentYear(tx)
    // Nothing was written yet: a preview just answers with the would-be series.
    if (preview) return view({ ...cur!, ...set }, year)
    if (!changed) return view(cur!, year)
    const [row] = await tx.update(numberSeries).set({ ...set, version: version + 1, updatedAt: new Date() }).where(eq(numberSeries.id, id)).returning()
    await audit(tx, actor, 'series.update', 'number_series', id, {
      kind: cur!.kind, legalEntityId: cur!.legalEntityId, locked, from: cur!.nextNumber, to: set.nextNumber,
      ...(set.pattern !== cur!.pattern ? { pattern: { from: cur!.pattern, to: set.pattern } } : {}),
      ...(set.resetYearly !== cur!.resetYearly ? { resetYearly: set.resetYearly } : {}),
      ...(reason ? { reason } : {}),
    })
    return view(row!, year)
  })
}

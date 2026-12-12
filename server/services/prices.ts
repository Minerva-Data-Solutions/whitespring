// The hourly price new projects inherit (visual-redesign OR-1, decision 03): the company's and, optionally, one per
// client, each with its history. A project takes it once, when it is created (`project_hourly_rates.inherited_from`);
// changing a price never touches an existing project (invariant: no silent recalculation).
import { and, asc, desc, eq, inArray, isNull, lte, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../database'
import { clientAccounts, hourlyPrices, projects } from '../database/schema'
import { toCents } from '../../shared/utils/money'
import { toZoned } from '../../shared/utils/tz'
import type { Actor } from './access/actor'
import { projectVisible } from './access/scope'
import { audit } from './audit'
import { fail, notFound } from './errors'
import { onceByKey } from './idempotency'
import { getSettings } from './settings'

export type PriceSource = 'company' | 'client'
export interface InheritedPrice { hourlyAmount: string, source: PriceSource }

// Imported by projects.ts: no import back from projects or rates (they import projects).
const civilDate = (timeZone: string) => toZoned(new Date(), timeZone).date
function requireFinance(actor: Actor) {
  if (!actor.canViewFinance) fail(403, 'finance_forbidden')
}

const OPEN_PROJECT = ['draft', 'active', 'on_hold'] as const

/** The rows of one scope (company = null) valid on `date`, newest first. */
async function latest(db: DbOrTx, clientId: string | null, date: string) {
  const [row] = await db.select().from(hourlyPrices)
    .where(and(clientId ? eq(hourlyPrices.clientId, clientId) : isNull(hourlyPrices.clientId), lte(hourlyPrices.validFrom, date)))
    .orderBy(desc(hourlyPrices.validFrom)).limit(1)
  return row ?? null
}

/**
 * The price a project of `clientId` inherits on `date`: the client's own, else the company's, else none. Only in the
 * installation currency (a project in another currency, or a price set before the installation currency changed, gives
 * nothing: unknown, never converted).
 */
export async function inheritedPrice(db: DbOrTx, clientId: string | null, date: string, currency: string): Promise<InheritedPrice | null> {
  // Prices are the installation currency's: one set before it changed counts as none, even for a project in that old one.
  if (currency !== (await getSettings(db)).currency) return null
  const own = clientId ? await latest(db, clientId, date) : null
  if (own?.hourlyAmount != null && own.currency === currency) return { hourlyAmount: own.hourlyAmount, source: 'client' }
  const company = await latest(db, null, date)
  if (company?.hourlyAmount != null && company.currency === currency) return { hourlyAmount: company.hourlyAmount, source: 'company' }
  return null
}

/** A scope's optimistic version: the sum of its rows' versions (each write adds a row or bumps one). 0 = never set. */
const versionSum = sql<number>`coalesce(sum(${hourlyPrices.version}), 0)::int`
async function scopeVersion(db: DbOrTx, clientId: string | null) {
  const [r] = await db.select({ v: versionSum }).from(hourlyPrices).where(clientId ? eq(hourlyPrices.clientId, clientId) : isNull(hourlyPrices.clientId))
  return r?.v ?? 0
}

/**
 * Company price (in force and the one before) and every active client with its own price and open projects. A price set
 * in another currency (the installation currency changed since) counts as none: it is never converted nor relabelled.
 */
export async function getHourlyPrices(actor: Actor) {
  requireFinance(actor)
  const db = getDb()
  const { timezone, currency } = await getSettings(db)
  const today = civilDate(timezone)
  const [companyRows, clients, ownRows, counts, versions] = await Promise.all([
    db.select().from(hourlyPrices).where(and(isNull(hourlyPrices.clientId), lte(hourlyPrices.validFrom, today))).orderBy(desc(hourlyPrices.validFrom)).limit(2),
    db.select({ id: clientAccounts.id, name: clientAccounts.name }).from(clientAccounts).where(eq(clientAccounts.status, 'active')).orderBy(asc(clientAccounts.name)),
    db.selectDistinctOn([hourlyPrices.clientId]).from(hourlyPrices)
      .where(and(sql`${hourlyPrices.clientId} is not null`, lte(hourlyPrices.validFrom, today)))
      .orderBy(hourlyPrices.clientId, desc(hourlyPrices.validFrom)),
    db.select({ clientId: projects.clientId, n: sql<number>`count(*)::int` }).from(projects)
      .where(and(inArray(projects.status, [...OPEN_PROJECT]), projectVisible(actor), sql`${projects.clientId} is not null`)).groupBy(projects.clientId),
    db.select({ clientId: hourlyPrices.clientId, v: versionSum }).from(hourlyPrices).groupBy(hourlyPrices.clientId),
  ])
  const version = new Map(versions.map(r => [r.clientId ?? 'company', r.v]))
  const own = new Map(ownRows.map(r => [r.clientId!, r]))
  const open = new Map(counts.map(c => [c.clientId!, c.n]))
  const pick = (r: typeof companyRows[number] | undefined) => (r?.hourlyAmount != null && r.currency === currency ? { hourlyAmount: r.hourlyAmount, validFrom: r.validFrom } : null)
  return {
    currency,
    company: pick(companyRows[0]),
    previous: pick(companyRows[1]),
    version: version.get('company') ?? 0,
    clients: clients.map((c) => {
      const mine = pick(own.get(c.id))
      return {
        clientId: c.id, clientName: c.name, hourlyAmount: mine?.hourlyAmount ?? null, validFrom: mine?.validFrom ?? null,
        openProjects: open.get(c.id) ?? 0, version: version.get(c.id) ?? 0,
      }
    }),
  }
}

/**
 * Sets the price of one scope from today. Same as the price in force → nothing is written (`unchanged`). A change the
 * same day replaces that day's row (the history keeps one price per day). `version` is the scope's as read: anything
 * written since → 409 `stale`. Audited.
 */
async function setPrice(actor: Actor, clientId: string | null, hourlyAmount: string | null, version: number, key?: string) {
  requireFinance(actor)
  if (hourlyAmount != null && toCents(hourlyAmount) < 0n) fail(400, 'invalid_amount')
  return onceByKey(actor.userId, key, `hourly_prices.set:${clientId ?? 'company'}`, async (tx) => {
    // One writer per scope at a time, so two tabs never both decide «changed» on the same row.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`whitespring.hourly_prices:${clientId ?? 'company'}`}))`)
    if (clientId) {
      const [c] = await tx.select({ id: clientAccounts.id }).from(clientAccounts).where(eq(clientAccounts.id, clientId))
      if (!c) notFound()
    }
    const { timezone, currency } = await getSettings(tx)
    const today = civilDate(timezone)
    const before = await scopeVersion(tx, clientId)
    if (before !== version) fail(409, 'stale')
    const row = await latest(tx, clientId, today)
    // A price in another currency (the installation one changed) is no price: setting it again writes a new row.
    const current = row?.hourlyAmount != null && row.currency === currency ? row : null
    const same = (a: string | null, b: string | null) => (a == null || b == null ? a == b : toCents(a) === toCents(b))
    if (same(current?.hourlyAmount ?? null, hourlyAmount) && (current || hourlyAmount == null)) {
      return { unchanged: true, hourlyAmount: current?.hourlyAmount ?? null, validFrom: current?.validFrom ?? null, version: before }
    }
    const [saved] = await tx.insert(hourlyPrices).values({ clientId, hourlyAmount, currency, validFrom: today, createdBy: actor.userId })
      .onConflictDoUpdate({
        target: [hourlyPrices.clientId, hourlyPrices.validFrom],
        set: { hourlyAmount, currency, version: sql`${hourlyPrices.version} + 1`, createdBy: actor.userId, updatedAt: new Date() },
      })
      .returning()
    await audit(tx, actor, 'hourly_price.set', clientId ? 'client' : 'settings', clientId ?? 'hourly_price', {
      before: current?.hourlyAmount ?? null, after: hourlyAmount, validFrom: today,
    })
    return { unchanged: false, hourlyAmount: saved!.hourlyAmount, validFrom: saved!.validFrom, version: before + 1 }
  })
}

export const setCompanyPrice = (actor: Actor, input: { hourlyAmount: string, version: number }, key?: string) => setPrice(actor, null, input.hourlyAmount, input.version, key)
export const setClientPrice = (actor: Actor, clientId: string, input: { hourlyAmount: string | null, version: number }, key?: string) =>
  setPrice(actor, clientId, input.hourlyAmount, input.version, key)

// Usage and limits (agent-chat 07): per person and month, turns and tokens; cost = tokens × price, exact decimals.
// Without prices the cost is unknown (null, never 0) and the limits count tokens. Never stores or returns text.
import { and, eq, sql, sum } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../../database'
import { assistantUsage, user } from '../../database/schema'
import { toZoned } from '../../../shared/utils/tz'
import { requireAdmin, type Actor } from '../access/actor'
import { fail } from '../errors'
import { getSettings } from '../settings'
import { apiVia, priced } from './config'
import type { AssistantSettings } from './settings'

const MICRO = 1_000_000n

/** Decimal string (≤ 6 decimals) → millionths, exact. */
function toMicro(v: string): bigint {
  const [i, f = ''] = v.split('.')
  return BigInt(i!) * MICRO + BigInt((f + '000000').slice(0, 6))
}
function fromMicro(m: bigint): string {
  const neg = m < 0n
  const a = neg ? -m : m
  return `${neg ? '-' : ''}${a / MICRO}.${String(a % MICRO).padStart(6, '0')}`
}

/** Cost of one turn in the configured currency, or null without prices. Prices are per million tokens. */
export function turnCost(tokensIn: number, tokensOut: number, prices: { input: string | null, output: string | null }) {
  if (!prices.input || !prices.output) return null
  // tokens × (price per million) / 1e6, in millionths: tokens × priceMicro / 1e6, rounded half up.
  const micro = (BigInt(tokensIn) * toMicro(prices.input) + BigInt(tokensOut) * toMicro(prices.output) + MICRO / 2n) / MICRO
  return fromMicro(micro)
}

/** First day of the current month in the installation time zone. */
export async function currentMonth(db: DbOrTx = getDb()) {
  const { timezone } = await getSettings(db)
  return `${toZoned(new Date(), timezone).date.slice(0, 7)}-01`
}

/** Unit the limits are measured in: money when prices are configured, else tokens. */
const unitNow = () => (priced(apiVia()) ? 'cost' as const : 'tokens' as const)

async function totals(month: string, userId?: string) {
  const [r] = await getDb().select({
    turns: sum(assistantUsage.turns), tokens: sql<string | null>`sum(${assistantUsage.tokensIn} + ${assistantUsage.tokensOut})`,
    cost: sum(assistantUsage.cost), unpricedIn: sum(assistantUsage.unpricedTokensIn), unpricedOut: sum(assistantUsage.unpricedTokensOut),
  }).from(assistantUsage).where(and(eq(assistantUsage.month, month), userId ? eq(assistantUsage.userId, userId) : undefined))
  const unpricedIn = Number(r?.unpricedIn ?? 0)
  const unpricedOut = Number(r?.unpricedOut ?? 0)
  return { turns: Number(r?.turns ?? 0), tokens: Number(r?.tokens ?? 0), cost: r?.cost ?? '0', unpricedIn, unpricedOut, costComplete: unpricedIn + unpricedOut === 0 }
}

/**
 * What counts against a limit. Money: the known cost plus the tokens used while no prices were set, valued at today's
 * prices — a turn without prices is never free. Tokens: every token.
 */
function used(t: Awaited<ReturnType<typeof totals>>, unit: 'cost' | 'tokens') {
  if (unit === 'tokens') return BigInt(t.tokens) * MICRO
  const api = apiVia()
  const unpriced = turnCost(t.unpricedIn, t.unpricedOut, { input: api?.priceInput ?? null, output: api?.priceOutput ?? null }) ?? '0'
  return toMicro(t.cost) + toMicro(unpriced)
}

/** Before a turn: 429 assistant_limit once the installation's or the person's monthly limit is reached. */
export async function checkLimits(userId: string, s: Pick<AssistantSettings, 'monthlyLimit' | 'personLimit'>) {
  if (!s.monthlyLimit && !s.personLimit) return
  const month = await currentMonth()
  const unit = unitNow()
  if (s.monthlyLimit && used(await totals(month), unit) >= toMicro(s.monthlyLimit)) fail(429, 'assistant_limit', { scope: 'installation' })
  if (s.personLimit && used(await totals(month, userId), unit) >= toMicro(s.personLimit)) fail(429, 'assistant_limit', { scope: 'person' })
}

/** After a turn: add its tokens to the person's month; without a price they are kept apart as unpriced. */
export async function recordTurn(db: DbOrTx, userId: string, tokensIn: number, tokensOut: number, cost: string | null) {
  const month = await currentMonth(db)
  const known = cost ?? '0'
  const upIn = cost === null ? tokensIn : 0
  const upOut = cost === null ? tokensOut : 0
  await db.insert(assistantUsage).values({ userId, month, turns: 1, tokensIn, tokensOut, cost: known, unpricedTokensIn: upIn, unpricedTokensOut: upOut })
    .onConflictDoUpdate({
      target: [assistantUsage.userId, assistantUsage.month],
      set: {
        turns: sql`${assistantUsage.turns} + 1`,
        tokensIn: sql`${assistantUsage.tokensIn} + ${tokensIn}`,
        tokensOut: sql`${assistantUsage.tokensOut} + ${tokensOut}`,
        cost: sql`${assistantUsage.cost} + ${known}::numeric`,
        unpricedTokensIn: sql`${assistantUsage.unpricedTokensIn} + ${upIn}`,
        unpricedTokensOut: sql`${assistantUsage.unpricedTokensOut} + ${upOut}`,
        updatedAt: new Date(),
      },
    })
}

/** This month for one person: what they used against the limits, in the current unit. */
export async function usageStatus(userId: string, s: Pick<AssistantSettings, 'monthlyLimit' | 'personLimit'>) {
  const month = await currentMonth()
  const unit = unitNow()
  const [all, mine] = await Promise.all([totals(month), totals(month, userId)])
  const show = (t: typeof all) => (unit === 'cost' ? (t.costComplete ? fromMicro(toMicro(t.cost)) : null) : String(t.tokens))
  return {
    month: month.slice(0, 7), unit, currency: unit === 'cost' ? apiVia()!.currency : null,
    used: show(all), limit: s.monthlyLimit, personUsed: show(mine), personLimit: s.personLimit,
  }
}

/** Admin: people, turns, tokens and estimated cost of a month. Never text. */
export async function listUsage(actor: Actor, month?: string) {
  requireAdmin(actor)
  const m = month ? `${month}-01` : await currentMonth()
  const rows = await getDb().select({
    userId: assistantUsage.userId, name: user.name, turns: assistantUsage.turns, tokensIn: assistantUsage.tokensIn,
    tokensOut: assistantUsage.tokensOut, cost: assistantUsage.cost, unpriced: sql<number>`${assistantUsage.unpricedTokensIn} + ${assistantUsage.unpricedTokensOut}`,
  }).from(assistantUsage).innerJoin(user, eq(user.id, assistantUsage.userId)).where(eq(assistantUsage.month, m)).orderBy(user.name)
  const api = apiVia()
  // Unknown (some tokens had no price) is shown as unknown, never as the known part alone.
  const people = rows.map(({ unpriced, ...r }) => ({ ...r, cost: Number(unpriced) > 0 ? null : r.cost }))
  return { month: m.slice(0, 7), currency: priced(api) ? api!.currency : null, people }
}

/** Admin CSV of a month's usage (no text): person, turns, tokens in and out, cost (empty = unknown). */
export async function usageCsv(actor: Actor, month?: string) {
  const u = await listUsage(actor, month)
  const esc = (v: string) => (/[",\n;]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
  const lines = ['person,turns,tokens_in,tokens_out,cost,currency', ...u.people.map(p => [esc(p.name), p.turns, p.tokensIn, p.tokensOut, p.cost ?? '', u.currency ?? ''].join(','))]
  return { month: u.month, csv: `${lines.join('\n')}\n` }
}

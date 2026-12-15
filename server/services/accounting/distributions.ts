// Distributions to partners (v0.41.0, payroll-dividends 11–14): a dividend, an interim dividend or another
// distribution of profit, always recorded paid: the net leaves a treasury account (a bank, cash or the company's card)
// on that day. It is never an expense: not in the dashboard's expenses or result, not in any category, never a tax line
// (the dashboard reports it apart). net = gross − withholding (default 0: a dividend of an Andorran company to a
// resident carries none); never negative. Direct for agents with the accounting flag; deleting is a confirmed action.
// A distribution dated in the company's closed period is neither recorded, edited nor deleted (409 period_closed).
// Audited without amounts.
import { and, asc, desc, eq, gte, lte, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, snapshot, type DbOrTx } from '../../database'
import { bankAccounts, DISTRIBUTION_KINDS, distributions, legalEntities, partners } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { onceByKey } from '../idempotency'
import { fromCents, toCents } from '../../../shared/utils/money'
import { dateOnly, id, money, optText, positiveMoney } from '../../utils/schemas'
import { requireAccounting } from './access'
import { assertCompany } from './employees'
import { assertPeriodOpen, companyForShare } from './expenses-period'
import { usablePartner } from './partners'
import { sumOf } from './expense-exports'
import { checkNet, checkPayment } from './payroll'

/** net = gross − withholding in cents; 400 negative_net when the withholding exceeds the gross. */
export function distributionNet(gross: string, withholding?: string | null) {
  const net = toCents(gross) - toCents(withholding ?? '0')
  if (net < 0n) fail(400, 'negative_net')
  return net
}

const amounts = {
  gross: positiveMoney.meta({ description: 'Gross amount distributed, decimal string in the company\'s currency' }),
  withholding: money.nullish().meta({ description: 'Tax withheld (default 0)' }),
}
export const DistributionPreviewInput = z.object({ legalEntityId: id, ...amounts })
export const DistributionInput = z.object({
  partnerId: id.meta({ description: 'An active partner (listPartners); the distribution belongs to the partner\'s company' }),
  kind: z.enum(DISTRIBUTION_KINDS).optional().meta({ description: 'dividend (default) · interim_dividend (on account of the year) · other (another distribution to partners)' }),
  fiscalYear: z.number().int().min(1900).max(2999).nullish().meta({ description: 'The financial year whose profit it distributes' }),
  paidOn: dateOnly.meta({ description: 'The day it was paid, never in the future (400 paid_on_future)' }),
  ...amounts,
  net: money.optional().meta({ description: 'Optional check: if it is not gross − withholding, 400 net_mismatch' }),
  bankAccountId: id.meta({ description: 'The account or card it was paid from: an active one of the company in its currency (400 invalid_account)' }),
  notes: optText(5000),
})
export const DistributionPatch = DistributionInput.partial().extend({
  version: z.number().int().positive().meta({ description: 'The current `version`; 409 stale if it changed since' }),
})
export const DistributionListQuery = z.object({
  legalEntityId: id.optional(),
  partnerId: id.optional(),
  from: dateOnly.optional().meta({ description: 'First payment day, YYYY-MM-DD' }),
  to: dateOnly.optional().meta({ description: 'Last payment day, YYYY-MM-DD' }),
  limit: z.coerce.number().int().min(1).max(1000).optional().meta({ description: '1–1000 (default 200); `totals` always add up every match' }),
})

const columns = {
  id: distributions.id, legalEntityId: distributions.legalEntityId, kind: distributions.kind, fiscalYear: distributions.fiscalYear,
  paidOn: distributions.paidOn, gross: distributions.gross, withholding: distributions.withholding, net: distributions.net,
  notes: distributions.notes, createdBy: distributions.createdBy, version: distributions.version,
  createdAt: distributions.createdAt, updatedAt: distributions.updatedAt, currency: legalEntities.currency,
  partnerId: partners.id, partnerName: partners.name, accountId: bankAccounts.id, accountName: bankAccounts.name, accountKind: bankAccounts.kind,
}
const select = (db: DbOrTx) => db.select(columns).from(distributions)
  .innerJoin(legalEntities, eq(legalEntities.id, distributions.legalEntityId))
  .innerJoin(partners, eq(partners.id, distributions.partnerId))
  .innerJoin(bankAccounts, eq(bankAccounts.id, distributions.bankAccountId))
type Row = Awaited<ReturnType<typeof select>>[number]
const shape = ({ partnerId, partnerName, accountId, accountName, accountKind, ...r }: Row) => ({
  ...r, partner: { id: partnerId, name: partnerName }, bankAccount: { id: accountId, name: accountName, kind: accountKind },
})

async function load(db: DbOrTx, distributionId: string) {
  const [r] = await select(db).where(eq(distributions.id, distributionId))
  return r ? shape(r) : notFound()
}

export async function getDistribution(actor: Actor, distributionId: string) {
  requireAccounting(actor)
  return load(getDb(), distributionId)
}

/** GET /distributions: newest payment first, with the totals of every match. */
export async function listDistributions(actor: Actor, q: z.output<typeof DistributionListQuery>) {
  requireAccounting(actor)
  const where: SQL | undefined = and(
    q.legalEntityId ? eq(distributions.legalEntityId, q.legalEntityId) : undefined,
    q.partnerId ? eq(distributions.partnerId, q.partnerId) : undefined,
    q.from ? gte(distributions.paidOn, q.from) : undefined,
    q.to ? lte(distributions.paidOn, q.to) : undefined,
  )
  return snapshot(async (db) => {
    const rows = await select(db).where(where).orderBy(desc(distributions.paidOn), asc(partners.name), desc(distributions.createdAt), asc(distributions.id)).limit(q.limit ?? 200)
    const [t] = await db.select({ count: sql<number>`count(*)::int`, gross: sumOf(distributions.gross), withholding: sumOf(distributions.withholding), net: sumOf(distributions.net) })
      .from(distributions).where(where)
    return { items: rows.map(shape), totals: t! }
  })
}

/** POST /accounting/distribution-preview: the net of an unsaved distribution. */
export async function previewDistribution(actor: Actor, input: z.output<typeof DistributionPreviewInput>) {
  requireAccounting(actor)
  await assertCompany(getDb(), input.legalEntityId)
  const net = distributionNet(input.gross, input.withholding)
  return { gross: fromCents(toCents(input.gross)), withholding: fromCents(toCents(input.withholding ?? '0')), net: fromCents(net) }
}

/** POST /distributions. */
export async function createDistribution(actor: Actor, input: z.output<typeof DistributionInput>, key?: string) {
  requireAccounting(actor)
  return onceByKey(actor.userId, key, 'distributions.create', async (tx) => {
    const [owner] = await tx.select({ legalEntityId: partners.legalEntityId }).from(partners).where(eq(partners.id, input.partnerId))
    if (!owner) fail(400, 'invalid_partner')
    const company = await companyForShare(tx, owner!.legalEntityId)
    const partner = await usablePartner(tx, input.partnerId, company.id)
    assertPeriodOpen(company.expensesClosedUntil, input.paidOn)
    const net = distributionNet(input.gross, input.withholding)
    checkNet(input.net, net)
    await checkPayment(tx, company, input.paidOn, input.bankAccountId)
    const [row] = await tx.insert(distributions).values({
      legalEntityId: company.id, partnerId: partner.id, kind: input.kind ?? 'dividend', fiscalYear: input.fiscalYear ?? null, paidOn: input.paidOn,
      gross: fromCents(toCents(input.gross)), withholding: fromCents(toCents(input.withholding ?? '0')), net: fromCents(net),
      bankAccountId: input.bankAccountId, notes: input.notes ?? null, createdBy: actor.userId,
    }).returning({ id: distributions.id })
    // Never an amount.
    await audit(tx, actor, 'distribution.create', 'distribution', row!.id, { legalEntityId: company.id, partnerId: partner.id, kind: input.kind ?? 'dividend', paidOn: input.paidOn, bankAccountId: input.bankAccountId })
    return load(tx, row!.id)
  })
}

/** PATCH /distributions/{id}: any field; not when its day (before or after) is in the closed period. */
export async function updateDistribution(actor: Actor, distributionId: string, patch: z.output<typeof DistributionPatch>) {
  requireAccounting(actor)
  const { version, net: sentNet, ...set } = patch
  return getDb().transaction(async (tx) => {
    const [cur] = await tx.select().from(distributions).where(eq(distributions.id, distributionId)).for('update')
    if (!cur) notFound()
    if (cur!.version !== version) fail(409, 'stale')
    const company = await companyForShare(tx, cur!.legalEntityId)
    const paidOn = set.paidOn ?? cur!.paidOn
    assertPeriodOpen(company.expensesClosedUntil, cur!.paidOn, paidOn)
    const partnerId = set.partnerId ?? cur!.partnerId
    if (partnerId !== cur!.partnerId) await usablePartner(tx, partnerId, company.id)
    const gross = set.gross ?? cur!.gross
    const withholding = set.withholding === undefined ? cur!.withholding : set.withholding
    const net = distributionNet(gross, withholding)
    checkNet(sentNet, net)
    const bankAccountId = set.bankAccountId ?? cur!.bankAccountId
    if (paidOn !== cur!.paidOn || bankAccountId !== cur!.bankAccountId) await checkPayment(tx, company, paidOn, bankAccountId)
    await tx.update(distributions).set({
      partnerId, kind: set.kind ?? cur!.kind, fiscalYear: set.fiscalYear === undefined ? cur!.fiscalYear : set.fiscalYear, paidOn,
      gross: fromCents(toCents(gross)), withholding: fromCents(toCents(withholding ?? '0')), net: fromCents(net), bankAccountId,
      notes: set.notes === undefined ? cur!.notes : set.notes, version: version + 1, updatedAt: new Date(),
    }).where(eq(distributions.id, distributionId))
    await audit(tx, actor, 'distribution.update', 'distribution', distributionId, {
      fields: Object.keys(set).filter(k => set[k as keyof typeof set] !== undefined),
      ...(paidOn !== cur!.paidOn || bankAccountId !== cur!.bankAccountId ? { paidOn: { from: cur!.paidOn, to: paidOn }, bankAccountId: { from: cur!.bankAccountId, to: bankAccountId } } : {}),
    })
    return load(tx, distributionId)
  })
}

/** DELETE /distributions/{id}: recorded by mistake; the account gets its net back. Not in the closed period. Audited. */
export async function deleteDistribution(actor: Actor, distributionId: string) {
  requireAccounting(actor)
  return getDb().transaction(async (tx) => {
    const [cur] = await tx.select().from(distributions).where(eq(distributions.id, distributionId)).for('update')
    if (!cur) notFound()
    const company = await companyForShare(tx, cur!.legalEntityId)
    assertPeriodOpen(company.expensesClosedUntil, cur!.paidOn)
    await tx.delete(distributions).where(eq(distributions.id, distributionId))
    await audit(tx, actor, 'distribution.delete', 'distribution', distributionId, { legalEntityId: cur!.legalEntityId, partnerId: cur!.partnerId, kind: cur!.kind, paidOn: cur!.paidOn, bankAccountId: cur!.bankAccountId })
    return { ok: true as const }
  })
}

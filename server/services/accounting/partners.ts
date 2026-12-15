// Partners of an issuing company (v0.41.0, payroll-dividends 15): who a distribution is for. Managed like employees
// (anyone with the accounting flag, agents included; archived, never deleted; the audit never copies the tax id). The
// share is optional, and the active partners of a company add up to 100 % at most (400 shares_exceed_total): a write
// that changes it takes a per-company advisory lock, so two at once cannot both pass the check.
import { and, asc, eq, ne, sql } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type DbOrTx } from '../../database'
import { partners } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { onceByKey } from '../idempotency'
import { optText, text } from '../../utils/schemas'
import { requireAccounting } from './access'
import { assertCompany, assertInternalPerson } from './employees'
import { scaled } from './totals'

const SharePercent = z.string().trim().regex(/^\d{1,3}(\.\d{1,4})?$/).refine(v => scaled(v, 4) > 0n && scaled(v, 4) <= 100_0000n, { message: 'more than 0 and at most 100' })
  .meta({ description: 'Share of the company, decimal string up to 4 decimals, more than 0 and at most 100 (e.g. "50")' })

export const PartnerInput = z.object({
  name: text(200).meta({ description: 'Name of the partner (a person or a company)' }),
  taxId: optText(50).meta({ description: 'NRT or identity document' }),
  sharePercent: SharePercent.nullish().meta({ description: 'Share of the company; null = not said. The active partners add up to 100 % at most (400 shares_exceed_total)' }),
  email: z.email().nullish(),
  userId: z.string().min(1).max(100).nullish().meta({ description: 'The person of the team this partner is (an internal person; 400 invalid_user). Only a link: it gives no access' }),
  notes: optText(5000).meta({ description: 'Internal notes' }),
})
export const PartnerPatch = PartnerInput.partial().extend({
  active: z.boolean().optional().meta({ description: 'false archives it: no new distributions, the existing ones keep it, and its share stops counting' }),
  version: z.number().int().positive().meta({ description: 'The current `version`; 409 stale if it changed since' }),
})

const columns = {
  id: partners.id, legalEntityId: partners.legalEntityId, name: partners.name, taxId: partners.taxId, sharePercent: partners.sharePercent,
  email: partners.email, userId: partners.userId, notes: partners.notes, active: partners.active, version: partners.version,
  createdAt: partners.createdAt, updatedAt: partners.updatedAt,
}

/** The active partners of a company (but `exceptId`) plus `share` add up to 100 % at most; else 400 shares_exceed_total. */
async function checkShares(tx: DbOrTx, legalEntityId: string, share: string | null, exceptId?: string) {
  if (!share) return
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`partners:${legalEntityId}`}))`)
  const [r] = await tx.select({ total: sql<string>`coalesce(sum(${partners.sharePercent}), 0)::text` }).from(partners)
    .where(and(eq(partners.legalEntityId, legalEntityId), eq(partners.active, true), exceptId ? ne(partners.id, exceptId) : undefined))
  if (scaled(r!.total, 4) + scaled(share, 4) > 100_0000n) fail(400, 'shares_exceed_total', { allocated: r!.total })
}

export async function listPartners(actor: Actor, legalEntityId: string, f: { active?: boolean } = {}) {
  requireAccounting(actor)
  await assertCompany(getDb(), legalEntityId)
  return getDb().select(columns).from(partners)
    .where(and(eq(partners.legalEntityId, legalEntityId), f.active === undefined ? undefined : eq(partners.active, f.active)))
    .orderBy(asc(partners.name), asc(partners.id))
}

export async function createPartner(actor: Actor, legalEntityId: string, input: z.output<typeof PartnerInput>, key?: string) {
  requireAccounting(actor)
  return onceByKey(actor.userId, key, 'partners.create', async (tx) => {
    await assertCompany(tx, legalEntityId)
    await assertInternalPerson(tx, input.userId)
    await checkShares(tx, legalEntityId, input.sharePercent ?? null)
    const [row] = await tx.insert(partners).values({ ...input, legalEntityId }).returning(columns)
    await audit(tx, actor, 'partner.create', 'partner', row!.id, { legalEntityId, linked: !!row!.userId })
    return row!
  })
}

export async function updatePartner(actor: Actor, partnerId: string, patch: z.output<typeof PartnerPatch>) {
  requireAccounting(actor)
  const { version, ...set } = patch
  return getDb().transaction(async (tx) => {
    const [cur] = await tx.select(columns).from(partners).where(eq(partners.id, partnerId)).for('update')
    if (!cur) notFound()
    if (cur!.version !== version) fail(409, 'stale')
    if (set.userId !== undefined && set.userId !== cur!.userId) await assertInternalPerson(tx, set.userId)
    const active = set.active ?? cur!.active
    const share = set.sharePercent === undefined ? cur!.sharePercent : set.sharePercent
    // Only when it adds a share that counts: a new share, or restoring a partner with one.
    if (active && share && (set.sharePercent !== undefined || !cur!.active)) await checkShares(tx, cur!.legalEntityId, share, partnerId)
    const [row] = await tx.update(partners).set({ ...set, version: version + 1, updatedAt: new Date() }).where(eq(partners.id, partnerId)).returning(columns)
    const action = set.active === false && cur!.active ? 'archive' : set.active === true && !cur!.active ? 'restore' : 'update'
    await audit(tx, actor, `partner.${action}`, 'partner', partnerId, { fields: Object.keys(set) })
    return row!
  })
}

/** An active partner of the company, held `FOR SHARE`, else 400 invalid_partner. */
export async function usablePartner(tx: DbOrTx, partnerId: string, legalEntityId?: string) {
  const [p] = await tx.select({ id: partners.id, legalEntityId: partners.legalEntityId, name: partners.name, active: partners.active })
    .from(partners).where(eq(partners.id, partnerId)).for('share')
  if (!p || !p.active || (legalEntityId && p.legalEntityId !== legalEntityId)) fail(400, 'invalid_partner')
  return p!
}

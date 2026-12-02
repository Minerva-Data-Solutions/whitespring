// Withholding types of an issuing company (accounting-expenses OR-1): nothing is seeded, every type and percentage is
// the installation's own configuration. Whoever has the accounting flag reads them; an admin person with the flag
// changes them. Archived with `active = false`, never deleted (expenses keep a copy of the percent).
import { and, asc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type DbOrTx } from '../../database'
import { legalEntities, WITHHOLDING_KINDS, withholdingTypes } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { onceByKey } from '../idempotency'
import { text } from '../../utils/schemas'
import { requireAccounting, requireAccountingAdmin } from './access'

const Percent = z.string().trim().regex(/^\d{1,3}(\.\d{1,3})?$/).refine(v => Number(v) <= 100, { message: 'at most 100' })
  .meta({ description: 'Exact percentage as a decimal string, up to 3 decimals, 0–100 (e.g. "15")' })
export const WithholdingTypeInput = z.object({
  name: text(100).meta({ description: 'How it shows on expenses, e.g. «IRPF professionals»' }),
  kind: z.enum(WITHHOLDING_KINDS).meta({ description: 'professional · rent · non_resident · other (groups the quarterly export)' }),
  percent: Percent,
})
export const WithholdingTypePatch = WithholdingTypeInput.partial().extend({
  active: z.boolean().optional().meta({ description: 'false archives it: it is no longer offered, expenses keep their copy' }),
  version: z.number().int().positive(),
})

const columns = {
  id: withholdingTypes.id, legalEntityId: withholdingTypes.legalEntityId, name: withholdingTypes.name, kind: withholdingTypes.kind,
  percent: withholdingTypes.percent, active: withholdingTypes.active, version: withholdingTypes.version,
  createdAt: withholdingTypes.createdAt, updatedAt: withholdingTypes.updatedAt,
}

async function requireEntity(db: DbOrTx, id: string) {
  const [e] = await db.select({ id: legalEntities.id }).from(legalEntities).where(eq(legalEntities.id, id))
  return e ?? notFound()
}

export async function listWithholdingTypes(actor: Actor, legalEntityId: string, f: { active?: boolean } = {}) {
  requireAccounting(actor)
  const db = getDb()
  await requireEntity(db, legalEntityId)
  return db.select(columns).from(withholdingTypes)
    .where(and(eq(withholdingTypes.legalEntityId, legalEntityId), f.active === undefined ? undefined : eq(withholdingTypes.active, f.active)))
    .orderBy(asc(withholdingTypes.name), asc(withholdingTypes.id))
}

export async function createWithholdingType(actor: Actor, legalEntityId: string, input: z.output<typeof WithholdingTypeInput>, key?: string) {
  requireAccountingAdmin(actor)
  return onceByKey(actor.userId, key, 'withholding_types.create', async (tx) => {
    await requireEntity(tx, legalEntityId)
    const [row] = await tx.insert(withholdingTypes).values({ ...input, legalEntityId }).returning(columns)
    await audit(tx, actor, 'withholding_type.create', 'withholding_type', row!.id, { legalEntityId, kind: row!.kind, percent: row!.percent })
    return row!
  })
}

export async function updateWithholdingType(actor: Actor, id: string, patch: z.output<typeof WithholdingTypePatch>) {
  requireAccountingAdmin(actor)
  const { version, ...set } = patch
  return getDb().transaction(async (tx) => {
    const [cur] = await tx.select().from(withholdingTypes).where(eq(withholdingTypes.id, id)).for('update')
    if (!cur) notFound()
    if (cur!.version !== version) fail(409, 'stale')
    const [row] = await tx.update(withholdingTypes).set({ ...set, version: version + 1, updatedAt: new Date() }).where(eq(withholdingTypes.id, id)).returning(columns)
    const action = set.active === false && cur!.active ? 'archive' : set.active === true && !cur!.active ? 'restore' : 'update'
    await audit(tx, actor, `withholding_type.${action}`, 'withholding_type', id, {
      fields: Object.keys(set),
      ...(set.percent !== undefined && row!.percent !== cur!.percent ? { percent: { from: cur!.percent, to: row!.percent } } : {}),
    })
    return row!
  })
}

/** For a supplier's default: an active withholding type (400 `invalid_withholding_type`). */
export async function assertActiveWithholdingType(db: DbOrTx, id: string) {
  const [w] = await db.select({ id: withholdingTypes.id }).from(withholdingTypes).where(and(eq(withholdingTypes.id, id), eq(withholdingTypes.active, true)))
  if (!w) fail(400, 'invalid_withholding_type')
}

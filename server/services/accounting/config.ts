// Accounting configuration of an issuing company (accounting-invoicing OR-1): its logo and its treasury accounts (bank,
// cash or card, with an opening balance: accounting-treasury OR-2). Reading needs the accounting flag; changing needs an
// admin person with the flag (spec: «personOnly i adminOnly»).
import type { Readable } from 'node:stream'
import { and, asc, eq, ne, sql } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type DbOrTx } from '../../database'
import { bankAccounts, files, legalEntities, TREASURY_ACCOUNT_KINDS } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { discard, filePath, storeStream } from '../files'
import { onceByKey } from '../idempotency'
import { civilDate } from '../projects'
import { getSettings } from '../settings'
import { fromCents, toCents } from '../../../shared/utils/money'
import { dateOnly, signedMoney } from '../../utils/schemas'
import { requireAccounting, requireAccountingAdmin } from './access'
import { today } from './documents'
import { snapshot } from './expense-exports'
import { accountHasMovements, companyBalances } from './treasury'

/** IBAN without spaces, upper case, with a valid ISO 13616 check (mod 97). */
export const normalizeIban = (raw: string) => raw.replace(/\s+/g, '').toUpperCase()
export function validIban(raw: string) {
  const iban = normalizeIban(raw)
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false
  const digits = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, c => String(c.charCodeAt(0) - 55))
  let rest = 0
  for (const d of digits) rest = (rest * 10 + Number(d)) % 97
  return rest === 1
}

const optText = (max: number) => z.string().trim().max(max).nullish().transform(v => (v === '' ? null : v))
const Iban = z.string().refine(validIban, { message: 'invalid IBAN' }).transform(normalizeIban).meta({ description: 'IBAN; spaces are removed and the check digits verified' })
const Bic = z.string().trim().toUpperCase().regex(/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/).nullish()
export const BankAccountInput = z.object({
  name: z.string().trim().min(1).max(100).meta({ description: 'How the team calls it, e.g. «Compte principal»' }),
  kind: z.enum(TREASURY_ACCOUNT_KINDS).optional().meta({ description: 'bank (default) · cash · card. Only a bank can be printed on invoices and quotes' }),
  holder: optText(200), bankName: optText(200),
  iban: Iban.nullish().meta({ description: 'Required for a bank (400 validation_error, path iban); optional for cash and cards. Spaces are removed and the check digits verified' }),
  bic: Bic,
  currency: z.string().regex(/^[A-Z]{3}$/).optional().meta({ description: 'Omitted = the company\'s currency' }),
  openingBalance: signedMoney.optional().meta({ description: 'Balance at the opening date, in the account\'s currency, decimal string with sign (a card may start negative); default 0' }),
  openingDate: dateOnly.optional().meta({ description: 'Movements before this day do not count; default today (instance time zone)' }),
  isDefault: z.boolean().optional().meta({ description: 'The account printed on new documents; only one per company, and only a bank (400 validation_error, path isDefault)' }),
})
export const BankAccountPatch = BankAccountInput.partial().extend({
  active: z.boolean().optional().meta({ description: 'false archives it (never deleted); an archived account is no longer the default' }),
  version: z.number().int().positive(),
})

async function requireEntity(db: DbOrTx, id: string, lock = false) {
  const q = db.select().from(legalEntities).where(eq(legalEntities.id, id))
  const [e] = lock ? await q.for('update') : await q
  return e ?? notFound()
}

const columns = {
  id: bankAccounts.id, legalEntityId: bankAccounts.legalEntityId, name: bankAccounts.name, holder: bankAccounts.holder,
  bankName: bankAccounts.bankName, kind: bankAccounts.kind, iban: bankAccounts.iban, bic: bankAccounts.bic, currency: bankAccounts.currency,
  openingBalance: bankAccounts.openingBalance, openingDate: bankAccounts.openingDate, isDefault: bankAccounts.isDefault, active: bankAccounts.active, version: bankAccounts.version,
  createdAt: bankAccounts.createdAt, updatedAt: bankAccounts.updatedAt,
}

/** The accounts with their balance today (accounting-treasury OR-3), read in one snapshot. */
export async function listBankAccounts(actor: Actor, legalEntityId: string, f: { active?: boolean } = {}) {
  requireAccounting(actor)
  return snapshot(async (db) => {
    await requireEntity(db, legalEntityId)
    const rows = await db.select(columns).from(bankAccounts)
      .where(and(eq(bankAccounts.legalEntityId, legalEntityId), f.active === undefined ? undefined : eq(bankAccounts.active, f.active)))
      .orderBy(asc(bankAccounts.name), asc(bankAccounts.id))
    const balances = await companyBalances(db, legalEntityId, await today(db))
    return rows.map(r => ({ ...r, balance: balances.get(r.id)!.balance }))
  })
}

/** Making one account the default takes it away from the others of the same company, in the same transaction. */
async function clearDefault(tx: DbOrTx, legalEntityId: string, exceptId?: string) {
  // A change to another account is still a change to it: its `version` moves, so a stale edit of it gets 409 stale.
  await tx.update(bankAccounts).set({ isDefault: false, version: sql`${bankAccounts.version} + 1`, updatedAt: new Date() })
    .where(and(eq(bankAccounts.legalEntityId, legalEntityId), eq(bankAccounts.isDefault, true), exceptId ? ne(bankAccounts.id, exceptId) : undefined))
}

/** A bank needs an IBAN, and only a bank can be the default (the account printed on documents). */
function checkKind(kind: string, iban: string | null | undefined, isDefault: boolean | undefined) {
  if (kind === 'bank' && !iban) fail(400, 'validation_error', { issues: [{ path: 'iban', code: 'required' }] })
  if (isDefault && kind !== 'bank') fail(400, 'validation_error', { issues: [{ path: 'isDefault', code: 'bank_only' }] })
}

const balance = (v: string) => fromCents(toCents(v))

export async function createBankAccount(actor: Actor, legalEntityId: string, input: z.output<typeof BankAccountInput>, key?: string) {
  requireAccountingAdmin(actor)
  const kind = input.kind ?? 'bank'
  checkKind(kind, input.iban, input.isDefault)
  return onceByKey(actor.userId, key, 'bank_accounts.create', async (tx) => {
    // The company row serialises default changes: two «default» accounts at once never both pass clearDefault.
    const entity = await requireEntity(tx, legalEntityId, true)
    if (input.isDefault) await clearDefault(tx, legalEntityId)
    const [row] = await tx.insert(bankAccounts).values({
      ...input, legalEntityId, kind, iban: input.iban ?? null, currency: input.currency ?? entity.currency,
      openingBalance: balance(input.openingBalance ?? '0'), openingDate: input.openingDate ?? civilDate((await getSettings(tx)).timezone),
    }).returning(columns)
    // Field names only: never the IBAN nor the opening balance.
    await audit(tx, actor, 'bank_account.create', 'bank_account', row!.id, { legalEntityId, kind, fields: Object.keys(input) })
    return row!
  })
}

export async function updateBankAccount(actor: Actor, id: string, patch: z.output<typeof BankAccountPatch>) {
  requireAccountingAdmin(actor)
  const { version, ...set } = patch
  return getDb().transaction(async (tx) => {
    // Company first, then the account: the same order as creating one, so default changes queue up per company.
    const [owner] = await tx.select({ legalEntityId: bankAccounts.legalEntityId }).from(bankAccounts).where(eq(bankAccounts.id, id))
    if (!owner) notFound()
    await requireEntity(tx, owner!.legalEntityId, true)
    const [cur] = await tx.select().from(bankAccounts).where(eq(bankAccounts.id, id)).for('update')
    if (!cur) notFound()
    if (cur!.version !== version) fail(409, 'stale')
    // The currency is fixed once anything moves through the account (accounting-treasury OR-4).
    if (set.currency !== undefined && set.currency !== cur!.currency && await accountHasMovements(tx, id)) fail(409, 'currency_in_use')
    const kind = set.kind ?? cur!.kind
    checkKind(kind, set.iban !== undefined ? set.iban : cur!.iban, set.isDefault)
    const active = set.active ?? cur!.active
    // An archived account, or one that is no longer a bank, cannot stay (or become) the default.
    const isDefault = active && kind === 'bank' ? set.isDefault ?? cur!.isDefault : false
    if (isDefault && !cur!.isDefault) await clearDefault(tx, cur!.legalEntityId, id)
    const { openingBalance, ...rest } = set
    const [row] = await tx.update(bankAccounts).set({ ...rest, ...(openingBalance !== undefined ? { openingBalance: balance(openingBalance) } : {}), isDefault, version: version + 1, updatedAt: new Date() }).where(eq(bankAccounts.id, id)).returning(columns)
    await audit(tx, actor, set.active === false && cur!.active ? 'bank_account.archive' : 'bank_account.update', 'bank_account', id, { fields: Object.keys(set) })
    return row!
  })
}

// Logo (OR-1): PNG or JPEG, checked by content. SVG is not detected by `files.ts` (it reads as text), so it is refused.
export const LOGO_MAX_BYTES = 2 * 1024 * 1024
const LOGO_TYPES = new Set(['image/png', 'image/jpeg'])

/** Check before reading the upload: who may change the logo, and that the company exists. */
export async function assertCanSetLogo(actor: Actor, legalEntityId: string) {
  requireAccountingAdmin(actor)
  await requireEntity(getDb(), legalEntityId)
}

/** Store the upload and make it the company's logo. The previous logo file stays (history), only the pointer moves. */
export async function setLogo(actor: Actor, legalEntityId: string, stream: Readable, filename: string) {
  await assertCanSetLogo(actor, legalEntityId)
  const stored = await storeStream(stream, filename, LOGO_MAX_BYTES, { actor, policy: 'team' })
  if (!LOGO_TYPES.has(stored.mimeType)) {
    await discard(stored.storageKey)
    fail(400, 'file_type_not_allowed')
  }
  try {
    return await getDb().transaction(async (tx) => {
      await requireEntity(tx, legalEntityId)
      const [f] = await tx.insert(files).values({ ...stored, ownerType: 'legal_entity_logo', ownerId: legalEntityId, createdBy: actor.userId }).returning({ id: files.id })
      const [row] = await tx.update(legalEntities).set({ logoFileId: f!.id, updatedAt: new Date() }).where(eq(legalEntities.id, legalEntityId)).returning()
      await audit(tx, actor, 'legal_entity.logo', 'legal_entity', legalEntityId, { fileId: f!.id, type: stored.mimeType, size: stored.sizeBytes })
      return row!
    })
  }
  catch (err) {
    await discard(stored.storageKey)
    throw err
  }
}

/** The current logo, for whoever has the accounting flag. 404 when the company has none. */
export async function logoFile(actor: Actor, legalEntityId: string) {
  requireAccounting(actor)
  const db = getDb()
  const entity = await requireEntity(db, legalEntityId)
  if (!entity.logoFileId) notFound()
  const [f] = await db.select().from(files).where(and(eq(files.id, entity.logoFileId!), eq(files.ownerType, 'legal_entity_logo')))
  if (!f) notFound()
  return { path: filePath(f!.storageKey), name: f!.originalName, type: f!.mimeType, size: f!.sizeBytes }
}

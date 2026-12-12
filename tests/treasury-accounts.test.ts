// v0.29.0 accounting-treasury OR-2: treasury accounts. `bank_accounts` gets a kind (bank · cash · card), an IBAN only a
// bank needs, and an opening balance at a date; only banks are printed on (and offered to) invoices and quotes.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { eq, sql } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { authorize } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, bankAccounts, instanceSettings, internalMemberships, invoicePayments, invoices } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createBankAccount, listBankAccounts, updateBankAccount } from '../server/services/accounting/config'
import { createExpenseCategory } from '../server/services/accounting/expense-categories'
import { archiveExpense, createExpense, payExpense } from '../server/services/accounting/expenses'
import { createInvoice, updateInvoice } from '../server/services/accounting/invoices'
import { createQuote } from '../server/services/accounting/quotes'
import { createTreasuryMovement, deleteTreasuryMovement } from '../server/services/accounting/treasury'
import { createAgent, updateAgent } from '../server/services/agents'
import { saveClient } from '../server/services/clients'
import { civilDate } from '../server/services/projects'
import { saveLegalEntity } from '../server/services/settings'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

const IBAN = 'AD12 0001 2030 2003 5910 0100'

async function setFlags(userId: string, flags: Partial<typeof internalMemberships.$inferInsert>) {
  await getDb().update(internalMemberships).set(flags).where(eq(internalMemberships.userId, userId))
  return loadActor(userId)
}

async function world() {
  const admin = await makeUser('admin', 'Admin')
  const accountant = await setFlags((await makeUser('member', 'Comptable')).userId, { canManageAccounting: true })
  const finance = await setFlags((await makeUser('member', 'Economia')).userId, { canViewFinance: true })
  const minerva = await saveLegalEntity(admin, { name: 'Minerva', currency: 'EUR', country: 'AD', active: true })
  const client = await saveClient(admin, { name: 'Botiga', locale: 'ca', status: 'active', country: 'AD' })
  return { admin, accountant, finance, minerva, client }
}

async function agentWith(admin: Actor, canManageAccounting: boolean) {
  const created = await createAgent(admin, { name: 'Comptabot', scope: 'write', expiresInDays: null })
  if (canManageAccounting) await updateAgent(admin, created.agent.id, { canManageAccounting: true })
  return { ...(await loadActor(created.agent.id)), tokenId: created.id, scope: 'write' as const }
}

const create = (body: unknown) => routes.createBankAccount.body.parse(body)
const patch = (body: unknown) => routes.updateBankAccount.body.parse(body)

describe('kinds and opening balance', () => {
  it('a cash account needs no IBAN; a card keeps a signed opening balance at its date; the opening date defaults to today', async () => {
    const w = await world()
    const cash = await createBankAccount(w.admin, w.minerva.id, create({ name: 'Caixa', kind: 'cash' }))
    expect(cash).toMatchObject({ kind: 'cash', iban: null, openingBalance: '0.00', currency: 'EUR', isDefault: false })
    const tz = (await getDb().select().from(instanceSettings))[0]?.timezone ?? 'Europe/Andorra'
    expect(cash.openingDate).toBe(civilDate(tz))
    const card = await createBankAccount(w.admin, w.minerva.id, create({ name: 'Targeta', kind: 'card', openingBalance: '-120.5', openingDate: '2026-01-01' }))
    expect(card).toMatchObject({ kind: 'card', iban: null, openingBalance: '-120.50', openingDate: '2026-01-01' })
    // A card may still carry an IBAN (a card account), checked like a bank's.
    expect(routes.createBankAccount.body.safeParse({ name: 'X', kind: 'card', iban: 'AD12 0001 2030 2003 5910 0101' }).success).toBe(false)
    const bank = await createBankAccount(w.admin, w.minerva.id, create({ name: 'Banc', iban: IBAN }))
    expect(bank).toMatchObject({ kind: 'bank', iban: 'AD1200012030200359100100', openingBalance: '0.00' })
    expect((await listBankAccounts(w.accountant, w.minerva.id)).map(a => [a.name, a.kind])).toEqual([['Banc', 'bank'], ['Caixa', 'cash'], ['Targeta', 'card']])
  })
})

describe('the IBAN follows the kind', () => {
  it('a bank without IBAN is 400 validation_error on iban, also when an edit turns an account into a bank or clears it', async () => {
    const w = await world()
    await expectFail(createBankAccount(w.admin, w.minerva.id, create({ name: 'Banc' })), 400, 'validation_error')
    await expectFail(createBankAccount(w.admin, w.minerva.id, create({ name: 'Banc', kind: 'bank', iban: null })), 400, 'validation_error')
    const cash = await createBankAccount(w.admin, w.minerva.id, create({ name: 'Caixa', kind: 'cash' }))
    const err = await updateBankAccount(w.admin, cash.id, patch({ kind: 'bank', version: cash.version })).catch(e => e)
    expect(err.statusCode).toBe(400)
    expect(err.data).toMatchObject({ code: 'validation_error', issues: [{ path: 'iban', code: 'required' }] })
    const bank = await updateBankAccount(w.admin, cash.id, patch({ kind: 'bank', iban: IBAN, version: cash.version }))
    expect(bank).toMatchObject({ kind: 'bank', iban: 'AD1200012030200359100100', version: 2 })
    await expectFail(updateBankAccount(w.admin, bank.id, patch({ iban: null, version: bank.version })), 400, 'validation_error')
    // Back to cash: the IBAN may go.
    const back = await updateBankAccount(w.admin, bank.id, patch({ kind: 'cash', iban: null, version: bank.version }))
    expect(back).toMatchObject({ kind: 'cash', iban: null })
  })

  it('only a bank is the default: asking for a cash default is refused, and a default that stops being a bank loses it', async () => {
    const w = await world()
    const err = await createBankAccount(w.admin, w.minerva.id, create({ name: 'Caixa', kind: 'cash', isDefault: true })).catch(e => e)
    expect(err.data).toMatchObject({ code: 'validation_error', issues: [{ path: 'isDefault', code: 'bank_only' }] })
    const bank = await createBankAccount(w.admin, w.minerva.id, create({ name: 'Banc', iban: IBAN, isDefault: true }))
    const card = await updateBankAccount(w.admin, bank.id, patch({ kind: 'card', version: bank.version }))
    expect([card.kind, card.isDefault, card.iban]).toEqual(['card', false, 'AD1200012030200359100100'])
    await expectFail(updateBankAccount(w.admin, card.id, patch({ isDefault: true, version: card.version })), 400, 'validation_error')
  })

  it('the opening balance and date are edited like the rest; the audit names the fields, never the amount nor the IBAN', async () => {
    const w = await world()
    const card = await createBankAccount(w.admin, w.minerva.id, create({ name: 'Targeta', kind: 'card', openingBalance: '-75.25', openingDate: '2026-02-01', iban: IBAN }))
    const edited = await updateBankAccount(w.admin, card.id, patch({ openingBalance: '10', openingDate: '2026-03-01', version: card.version }))
    expect([edited.openingBalance, edited.openingDate]).toEqual(['10.00', '2026-03-01'])
    expect(routes.updateBankAccount.body.safeParse({ openingBalance: '1.234', version: 1 }).success).toBe(false)
    expect(routes.updateBankAccount.body.safeParse({ openingDate: '2026-02-30', version: 1 }).success).toBe(false)
    const events = await getDb().select().from(auditEvents).where(sql`${auditEvents.action} in ('bank_account.create', 'bank_account.update')`)
    expect(events.map(e => e.action).sort()).toEqual(['bank_account.create', 'bank_account.update'])
    const update = events.find(e => e.action === 'bank_account.update')!
    expect(update.changes).toEqual({ fields: ['openingBalance', 'openingDate'] })
    // Ids out first: a random UUID can contain «-75».
    const text = JSON.stringify(events.map(e => e.changes)).replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, '<id>')
    for (const secret of ['75.25', '-75', '10.00', 'AD12']) expect(text).not.toContain(secret)
  })
})

describe('the currency is fixed once something moves (OR-4)', () => {
  it('an account with a payment, a paid expense, a transfer or an adjustment refuses another currency (409 currency_in_use)', async () => {
    const w = await world()
    const bank = await createBankAccount(w.admin, w.minerva.id, create({ name: 'Banc', iban: IBAN }))
    const cash = await createBankAccount(w.admin, w.minerva.id, create({ name: 'Caixa', kind: 'cash' }))
    const card = await createBankAccount(w.admin, w.minerva.id, create({ name: 'Targeta', kind: 'card' }))
    const spare = await createBankAccount(w.admin, w.minerva.id, create({ name: 'Sobrer', kind: 'cash' }))
    const toUsd = async (id: string) => {
      const [a] = await getDb().select().from(bankAccounts).where(eq(bankAccounts.id, id))
      return updateBankAccount(w.admin, id, patch({ currency: 'USD', version: a!.version }))
    }
    // Nothing moved yet: the currency still changes (and back), and repeating it is no change at all.
    expect((await toUsd(spare.id)).currency).toBe('USD')
    // A transfer fixes both accounts (the one it arrives to too).
    const t = await createTreasuryMovement(w.accountant, w.minerva.id, routes.createTreasuryMovement.body.parse({ kind: 'transfer', accountId: bank.id, toAccountId: cash.id, amount: '10', movedOn: '2026-01-02' }))
    await expectFail(toUsd(bank.id), 409, 'currency_in_use')
    await expectFail(toUsd(cash.id), 409, 'currency_in_use')
    // Deleting the movement frees it again.
    await deleteTreasuryMovement(w.accountant, t.id)
    expect((await toUsd(cash.id)).currency).toBe('USD')
    // An adjustment.
    await createTreasuryMovement(w.accountant, w.minerva.id, routes.createTreasuryMovement.body.parse({ kind: 'adjustment', accountId: bank.id, amount: '-1', concept: 'Comissió', movedOn: '2026-01-02' }))
    await expectFail(toUsd(bank.id), 409, 'currency_in_use')
    // A paid expense, also once archived.
    const category = await createExpenseCategory(w.admin, { name: 'Material' })
    const e = await createExpense(w.accountant, routes.createExpense.body.parse({ legalEntityId: w.minerva.id, categoryId: category.id, documentKind: 'simplified', issueDate: '2026-01-02', lines: [{ base: '5' }] }))
    const paid = await payExpense(w.accountant, e.id, routes.payExpense.body.parse({ method: 'card', version: e.version, paidOn: '2026-01-02', bankAccountId: card.id }))
    await archiveExpense(w.accountant, e.id, { version: paid.version, reason: 'Duplicada' })
    await expectFail(toUsd(card.id), 409, 'currency_in_use')
    // Other edits of an account with movements are fine, and so is sending the same currency.
    const [b] = await getDb().select().from(bankAccounts).where(eq(bankAccounts.id, bank.id))
    expect((await updateBankAccount(w.admin, bank.id, patch({ name: 'Banc principal', currency: 'EUR', version: b!.version }))).name).toBe('Banc principal')
    expect(routes.updateBankAccount.errors).toContain('currency_in_use')
  })

  it('a payment of an invoice fixes it too', async () => {
    const w = await world()
    const bank = await createBankAccount(w.admin, w.minerva.id, create({ name: 'Banc', iban: IBAN }))
    const [inv] = await getDb().insert(invoices).values({ legalEntityId: w.minerva.id, clientId: w.client.id, currency: 'EUR', createdBy: w.admin.userId }).returning()
    await getDb().insert(invoicePayments).values({ invoiceId: inv!.id, paidOn: '2026-01-02', amount: '1.00', method: 'transfer', bankAccountId: bank.id, createdBy: w.admin.userId })
    await expectFail(updateBankAccount(w.admin, bank.id, patch({ currency: 'USD', version: bank.version })), 409, 'currency_in_use')
  })
})

describe('migration 0050 (the SQL that ships)', () => {
  it('existing accounts are banks with opening balance 0 on the day they were created (instance time zone)', async () => {
    const w = await world()
    // As before the migration: a row written without the new columns (they take their defaults).
    const [old] = await getDb().insert(bankAccounts).values({ legalEntityId: w.minerva.id, name: 'Antic', iban: 'AD1200012030200359100100', currency: 'EUR', createdAt: new Date('2025-03-04T23:30:00Z') }).returning()
    const migration = readFileSync(join(__dirname, '../server/database/migrations/0050_accounting_treasury.sql'), 'utf8')
    const stmts = migration.split('--> statement-breakpoint').map(x => x.trim()).filter(x => /UPDATE "bank_accounts"/.test(x))
    expect(stmts).toHaveLength(1)
    for (const stmt of stmts) await getDb().execute(sql.raw(stmt))
    const [row] = (await listBankAccounts(w.admin, w.minerva.id)).filter(a => a.id === old!.id)
    // 23:30 UTC on 4 March is already 5 March in Andorra.
    expect(row).toMatchObject({ kind: 'bank', openingBalance: '0.00', openingDate: '2025-03-05', iban: 'AD1200012030200359100100' })
  })

  it('the database keeps the rules too: a bank without IBAN, a cash default or an unknown kind are refused', async () => {
    const w = await world()
    const base = { legalEntityId: w.minerva.id, name: 'X', currency: 'EUR' }
    await expect(getDb().insert(bankAccounts).values({ ...base })).rejects.toThrow()
    await expect(getDb().insert(bankAccounts).values({ ...base, kind: 'cash', isDefault: true })).rejects.toThrow()
    await expect(getDb().insert(bankAccounts).values({ ...base, kind: 'safe' as 'cash' })).rejects.toThrow()
  })
})

describe('documents only offer banks', () => {
  it('an invoice or a quote refuses a cash or card account (400 invalid_bank_account); a bank is fine', async () => {
    const w = await world()
    const bank = await createBankAccount(w.admin, w.minerva.id, create({ name: 'Banc', iban: IBAN, isDefault: true }))
    const cash = await createBankAccount(w.admin, w.minerva.id, create({ name: 'Caixa', kind: 'cash' }))
    const card = await createBankAccount(w.admin, w.minerva.id, create({ name: 'Targeta', kind: 'card', iban: IBAN }))
    const inv = await createInvoice(w.accountant, routes.createInvoice.body.parse({ clientId: w.client.id }))
    expect(inv.bankAccountId).toBe(bank.id)
    await expectFail(createInvoice(w.accountant, routes.createInvoice.body.parse({ clientId: w.client.id, bankAccountId: cash.id })), 400, 'invalid_bank_account')
    await expectFail(updateInvoice(w.accountant, inv.id, { version: inv.version, bankAccountId: card.id }), 400, 'invalid_bank_account')
    await expectFail(createQuote(w.accountant, routes.createQuote.body.parse({ clientId: w.client.id, bankAccountId: cash.id })), 400, 'invalid_bank_account')
    // The default stops being a bank: new documents get no account rather than a cash one.
    await updateBankAccount(w.admin, bank.id, patch({ kind: 'cash', version: bank.version }))
    expect((await createInvoice(w.accountant, routes.createInvoice.body.parse({ clientId: w.client.id }))).bankAccountId).toBeNull()
  })
})

describe('permissions', () => {
  it('reading needs the flag; writing needs an admin person with it (members, agents and admins without it are refused)', async () => {
    const w = await world()
    const cash = await createBankAccount(w.admin, w.minerva.id, create({ name: 'Caixa', kind: 'cash' }))
    expect(await listBankAccounts(w.accountant, w.minerva.id)).toHaveLength(1)
    await expectFail(listBankAccounts(w.finance, w.minerva.id), 403, 'accounting_forbidden')
    await expectFail(createBankAccount(w.accountant, w.minerva.id, create({ name: 'Meu', kind: 'cash' })), 403, 'forbidden')
    await expectFail(updateBankAccount(w.accountant, cash.id, patch({ openingBalance: '5', version: cash.version })), 403, 'forbidden')
    const bot = await agentWith(w.admin, true)
    expect(await listBankAccounts(bot, w.minerva.id)).toHaveLength(1)
    expect(() => authorize(routes.createBankAccount, bot)).toThrow()
    expect(() => authorize(routes.updateBankAccount, bot)).toThrow()
    expect(() => authorize(routes.listBankAccounts, bot)).not.toThrow()
  })
})

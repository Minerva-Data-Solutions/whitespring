// v0.26.0 accounting-invoicing OR-1: the accounting flag (accounting 14) and the fiscal data an invoice needs — issuing
// company, logo, bank accounts and clients — plus the accountant's own client picker.
import { readFile } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { and, eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { authorize } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, internalMemberships } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { listAccountingClients } from '../server/services/accounting/clients'
import { createBankAccount, listBankAccounts, logoFile, setLogo, updateBankAccount } from '../server/services/accounting/config'
import { createAgent, listAgents, updateAgent } from '../server/services/agents'
import { createArea, setAreaMember } from '../server/services/areas'
import { getClient, saveClient } from '../server/services/clients'
import { acceptInvitation, createInvitation, listPendingInvitations } from '../server/services/invitations'
import { createProject, getProject, listProjects } from '../server/services/projects'
import { listLegalEntities, saveLegalEntity } from '../server/services/settings'
import { getMe, listUsers, updateUser } from '../server/services/users'
import { ClientBody, LegalEntityBody } from '../server/utils/schemas'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

const IBAN = 'AD12 0001 2030 2003 5910 0100' // a valid Andorran example IBAN
const IBAN2 = 'ES91 2100 0418 4502 0005 1332'
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), Buffer.from('IHDR fake image body')])

async function setFlags(userId: string, flags: Partial<typeof internalMemberships.$inferInsert>) {
  await getDb().update(internalMemberships).set(flags).where(eq(internalMemberships.userId, userId))
  return loadActor(userId)
}

/** Admin, an accountant member (flag, no areas), a finance member (no flag) and a project in an area only Mia is in. */
async function world() {
  const admin = await makeUser('admin', 'Admin')
  const mia = await makeUser('member', 'Mia')
  const accountant = await setFlags((await makeUser('member', 'Comptable')).userId, { canManageAccounting: true })
  const finance = await setFlags((await makeUser('member', 'Economia')).userId, { canViewFinance: true })
  const area = await createArea(admin, { name: 'Estudi', visibility: 'members' })
  await setAreaMember(admin, area.id, mia.userId, true)
  const acme = await saveClient(admin, { name: 'Acme', legalName: 'Acme SL', taxId: 'L-123456-A', country: 'AD', addressLine1: 'Carrer Major 1', city: 'Andorra la Vella', postalCode: 'AD500', billingEmail: 'factures@acme.test', dueDays: 15 })
  const project = await createProject(admin, { areaId: area.id, clientId: acme.id, name: 'Web secreta' })
  const minerva = await saveLegalEntity(admin, { name: 'Minerva', currency: 'EUR', country: 'AD', taxId: 'L-999999-Z' })
  return { admin, mia, accountant, finance, area, acme, project, minerva }
}

async function agentWith(admin: Actor, canManageAccounting: boolean) {
  const created = await createAgent(admin, { name: 'Comptabot', scope: 'write', expiresInDays: null })
  if (canManageAccounting) await updateAgent(admin, created.agent.id, { canManageAccounting: true })
  return { ...(await loadActor(created.agent.id)), tokenId: created.id, scope: 'write' as const }
}

const actions = async (action: string) => (await getDb().select().from(auditEvents).where(eq(auditEvents.action, action)))

describe('the accounting flag (accounting 14)', () => {
  it('admins have it by default, members do not, and /me says so', async () => {
    const admin = await makeUser('admin', 'Admin')
    const ana = await makeUser('member', 'Ana')
    expect([admin.canManageAccounting, ana.canManageAccounting]).toEqual([true, false])
    expect((await getMe(admin)).canManageAccounting).toBe(true)
    expect((await getMe(ana)).canManageAccounting).toBe(false)
  })

  it('without the flag the module answers 403 accounting_forbidden, also with the finance permission or as an admin who lost it', async () => {
    const w = await world()
    await expectFail(listAccountingClients(w.mia), 403, 'accounting_forbidden')
    await expectFail(listAccountingClients(w.finance), 403, 'accounting_forbidden')
    await expectFail(listBankAccounts(w.finance, w.minerva.id), 403, 'accounting_forbidden')
    await expectFail(logoFile(w.finance, w.minerva.id), 403, 'accounting_forbidden')
    await updateUser(w.admin, w.admin.userId, { canManageAccounting: false })
    const plainAdmin = await loadActor(w.admin.userId)
    expect(plainAdmin.canViewFinance).toBe(true)
    await expectFail(listAccountingClients(plainAdmin), 403, 'accounting_forbidden')
    // The company's fiscal and template data are accounting configuration; its name and currency stay plain admin.
    const base = { name: 'Minerva', currency: 'EUR', country: 'AD', active: true }
    await expectFail(saveLegalEntity(plainAdmin, { ...base, legalName: 'Una altra SL' }, w.minerva.id), 403, 'accounting_forbidden')
    await expectFail(saveLegalEntity(plainAdmin, { ...base, defaultDueDays: 15 }, w.minerva.id), 403, 'accounting_forbidden')
    expect((await saveLegalEntity(plainAdmin, { ...base, name: 'Minerva AD' }, w.minerva.id)).name).toBe('Minerva AD')
  })

  it('the admin grants and removes it; the change is audited, and promoting someone to admin gives it', async () => {
    const w = await world()
    await updateUser(w.admin, w.mia.userId, { canManageAccounting: true })
    expect((await loadActor(w.mia.userId)).canManageAccounting).toBe(true)
    expect((await listUsers(w.admin)).find(u => u.id === w.mia.userId)).toMatchObject({ canManageAccounting: true })
    await updateUser(w.admin, w.mia.userId, { canManageAccounting: false })
    expect((await loadActor(w.mia.userId)).canManageAccounting).toBe(false)
    await updateUser(w.admin, w.mia.userId, { canPublish: true }) // no accounting change, no accounting event
    expect((await actions('user.accounting_flag')).map(e => [e.resourceId, e.changes])).toEqual([
      [w.mia.userId, { canManageAccounting: true }], [w.mia.userId, { canManageAccounting: false }],
    ])
    await updateUser(w.admin, w.finance.userId, { role: 'admin' })
    expect((await loadActor(w.finance.userId)).canManageAccounting).toBe(true)
  })

  it('an invitation can carry it: the accountant gets it on acceptance, a plain member does not', async () => {
    const admin = await makeUser('admin', 'Admin')
    const acc = await createInvitation(admin, { email: 'comptable@example.test', role: 'member', canManageAccounting: true })
    const plain = await createInvitation(admin, { email: 'ana@example.test', role: 'member' })
    expect((await listPendingInvitations(admin)).map(i => [i.email, i.canManageAccounting]).sort()).toEqual([['ana@example.test', false], ['comptable@example.test', true]])
    const a = await acceptInvitation({ token: acc.token, name: 'Comptable', password: 'a-long-password' })
    const b = await acceptInvitation({ token: plain.token, name: 'Ana', password: 'a-long-password' })
    const [ua, ub] = await Promise.all([a, b].map(async r => (await listUsers(admin)).find(u => u.email === r.email)!))
    expect([(await loadActor(ua!.id)).canManageAccounting, (await loadActor(ub!.id)).canManageAccounting]).toEqual([true, false])
  })

  it('an agent gets it agent by agent; without it, 403; with it, it reads but never changes the configuration', async () => {
    const w = await world()
    const plain = await agentWith(w.admin, false)
    await expectFail(listAccountingClients(plain), 403, 'accounting_forbidden')
    const bot = await agentWith(w.admin, true)
    expect((await listAgents(w.admin)).find(a => a.id === bot.userId)).toMatchObject({ canManageAccounting: true })
    expect((await listAccountingClients(bot)).map(c => c.name)).toEqual(['Acme'])
    expect(await listBankAccounts(bot, w.minerva.id)).toEqual([])
    // Configuration is for an admin person: the contract refuses agents before the service runs.
    for (const route of [routes.createBankAccount, routes.updateBankAccount, routes.setLegalEntityLogo]) {
      expect(() => authorize(route, bot)).toThrow(expect.objectContaining({ data: expect.objectContaining({ code: 'agent_not_allowed' }) }))
    }
    expect(() => authorize(routes.updateLegalEntity, bot)).toThrow(expect.objectContaining({ data: expect.objectContaining({ code: 'token_not_allowed' }) }))
    await expectFail(createBankAccount(bot, w.minerva.id, { name: 'X', iban: 'AD1200012030200359100100' }), 403)
  })

  it('an accountant sees clients with their fiscal data, but not the projects of areas they are not in', async () => {
    const w = await world()
    const rows = await listAccountingClients(w.accountant)
    expect(rows).toEqual([{
      id: w.acme.id, name: 'Acme', legalName: 'Acme SL', taxId: 'L-123456-A', addressLine1: 'Carrer Major 1', addressLine2: null,
      postalCode: 'AD500', city: 'Andorra la Vella', region: null, country: 'AD', isBusiness: true, billingEmail: 'factures@acme.test', dueDays: 15, status: 'active',
    }])
    expect(await listAccountingClients(w.accountant, { q: 'L-123' })).toHaveLength(1)
    expect(await listAccountingClients(w.accountant, { q: 'nobody' })).toEqual([])
    await expectFail(getProject(w.accountant, w.project.id), 404)
    expect(await listProjects(w.accountant)).toEqual([])
    expect((await getClient(w.accountant, w.acme.id)).projects).toEqual([])
    // The issuing companies, with their fiscal data, are readable with the flag; a plain member gets 403.
    expect((await listLegalEntities(w.accountant)).map(e => e.name)).toEqual(['Minerva'])
    await expectFail(listLegalEntities(w.mia), 403, 'forbidden')
  })
})

describe('fiscal data (OR-1)', () => {
  it('the issuing company keeps its fiscal and template fields; a later edit without them keeps them; the audit lists fields, not values', async () => {
    const w = await world()
    const full = LegalEntityBody.parse({
      name: 'Minerva', currency: 'EUR', country: 'AD', taxId: 'L-999999-Z', legalName: 'Minerva Data Solutions SL', addressLine1: 'Av. Meritxell 10',
      postalCode: 'AD500', city: 'Andorra la Vella', registryText: 'Registre de Societats 12345', accentColor: '#4d5575', footerText: 'Gràcies', defaultNotes: 'Pagament per transferència', defaultDueDays: 20,
    })
    const saved = await saveLegalEntity(w.admin, full, w.minerva.id)
    expect(saved).toMatchObject({ legalName: 'Minerva Data Solutions SL', city: 'Andorra la Vella', accentColor: '#4d5575', defaultDueDays: 20, logoFileId: null })
    // The settings page sends only the base fields: nothing fiscal is lost.
    const again = await saveLegalEntity(w.admin, LegalEntityBody.parse({ name: 'Minerva SL', currency: 'EUR', country: 'AD', taxId: 'L-999999-Z' }), w.minerva.id)
    expect(again).toMatchObject({ name: 'Minerva SL', legalName: 'Minerva Data Solutions SL', registryText: 'Registre de Societats 12345', defaultDueDays: 20 })
    const [ev] = await actions('legal_entity.fiscal')
    expect(ev!.changes).toMatchObject({ fields: expect.arrayContaining(['legalName', 'addressLine1', 'defaultDueDays']) })
    expect(JSON.stringify(ev!.changes)).not.toContain('Meritxell')
    expect(LegalEntityBody.safeParse({ name: 'X', currency: 'EUR', accentColor: 'red' }).success).toBe(false)
    expect(LegalEntityBody.safeParse({ name: 'X', currency: 'EUR', defaultDueDays: 400 }).success).toBe(false)
    expect((await saveLegalEntity(w.admin, { name: 'Nova', currency: 'EUR' })).defaultDueDays).toBe(30)
    await expectFail(saveLegalEntity(w.accountant, full, w.minerva.id), 403, 'forbidden')
  })

  it('a client keeps its fiscal fields when an edit leaves them out; the contract checks country, email and days', async () => {
    const w = await world()
    const edited = await saveClient(w.mia, ClientBody.parse({ name: 'Acme', notes: 'Nota' }), w.acme.id)
    expect(edited).toMatchObject({ notes: 'Nota', country: 'AD', billingEmail: 'factures@acme.test', dueDays: 15, isBusiness: true })
    const person = await saveClient(w.mia, ClientBody.parse({ name: 'Joan', isBusiness: false, country: 'ES', dueDays: null }))
    expect(person).toMatchObject({ isBusiness: false, country: 'ES', dueDays: null })
    expect(ClientBody.safeParse({ name: 'X', country: 'ad' }).success).toBe(false)
    expect(ClientBody.safeParse({ name: 'X', billingEmail: 'no' }).success).toBe(false)
    expect(ClientBody.safeParse({ name: 'X', dueDays: -1 }).success).toBe(false)
    expect((await getClient(w.accountant, w.acme.id))).toMatchObject({ taxId: 'L-123456-A', postalCode: 'AD500' })
  })
})

describe('bank accounts (OR-1)', () => {
  it('an admin with the flag adds accounts with a checked IBAN; one default per company; archiving, never deleting', async () => {
    const w = await world()
    const body = routes.createBankAccount.body
    expect(body.safeParse({ name: 'X', iban: 'AD12 0001 2030 2003 5910 0101' }).success).toBe(false) // wrong check digits
    const main = await createBankAccount(w.admin, w.minerva.id, body.parse({ name: 'Principal', iban: IBAN, bic: 'crdaadad', isDefault: true }))
    expect(main).toMatchObject({ iban: 'AD1200012030200359100100', bic: 'CRDAADAD', currency: 'EUR', isDefault: true, active: true, version: 1 })
    const second = await createBankAccount(w.admin, w.minerva.id, body.parse({ name: 'Euros ES', iban: IBAN2, isDefault: true }))
    let list = await listBankAccounts(w.accountant, w.minerva.id)
    expect(list.map(a => [a.name, a.isDefault])).toEqual([['Euros ES', true], ['Principal', false]])
    const archived = await updateBankAccount(w.admin, second.id, routes.updateBankAccount.body.parse({ active: false, version: second.version }))
    expect(archived).toMatchObject({ active: false, isDefault: false, version: 2 })
    await expectFail(updateBankAccount(w.admin, second.id, { name: 'Tard', version: 1 }), 409, 'stale')
    list = await listBankAccounts(w.accountant, w.minerva.id, { active: true })
    expect(list.map(a => a.name)).toEqual(['Principal'])
    expect(await listBankAccounts(w.accountant, w.minerva.id)).toHaveLength(2)
    expect((await actions('bank_account.archive')).map(e => e.resourceId)).toEqual([second.id])
    await expectFail(createBankAccount(w.accountant, w.minerva.id, body.parse({ name: 'Meu', iban: IBAN })), 403, 'forbidden')
    await updateUser(w.admin, w.admin.userId, { canManageAccounting: false })
    await expectFail(createBankAccount(await loadActor(w.admin.userId), w.minerva.id, body.parse({ name: 'Meu', iban: IBAN })), 403, 'accounting_forbidden')
  })

  it('making another account the default moves the old default\'s version: a stale edit of it is refused', async () => {
    const w = await world()
    const body = routes.createBankAccount.body
    const a = await createBankAccount(w.admin, w.minerva.id, body.parse({ name: 'A', iban: IBAN, isDefault: true }))
    await createBankAccount(w.admin, w.minerva.id, body.parse({ name: 'B', iban: IBAN2, isDefault: true }))
    await expectFail(updateBankAccount(w.admin, a.id, routes.updateBankAccount.body.parse({ isDefault: true, version: a.version })), 409, 'stale')
    expect((await listBankAccounts(w.accountant, w.minerva.id)).map(x => [x.name, x.isDefault])).toEqual([['A', false], ['B', true]])
  })

  it('two default accounts created at once: both are saved and exactly one stays the default', async () => {
    const w = await world()
    const body = routes.createBankAccount.body
    const results = await Promise.allSettled([
      createBankAccount(w.admin, w.minerva.id, body.parse({ name: 'A', iban: IBAN, isDefault: true })),
      createBankAccount(w.admin, w.minerva.id, body.parse({ name: 'B', iban: IBAN2, isDefault: true })),
    ])
    expect(results.map(r => r.status)).toEqual(['fulfilled', 'fulfilled'])
    const list = await listBankAccounts(w.accountant, w.minerva.id)
    expect(list.filter(x => x.isDefault)).toHaveLength(1)
  })

  it('an Idempotency-Key replay creates the account once', async () => {
    const w = await world()
    const input = routes.createBankAccount.body.parse({ name: 'Principal', iban: IBAN })
    const a = await createBankAccount(w.admin, w.minerva.id, input, 'k-bank-1')
    const b = await createBankAccount(w.admin, w.minerva.id, input, 'k-bank-1')
    expect(b.id).toBe(a.id)
    expect(await listBankAccounts(w.admin, w.minerva.id)).toHaveLength(1)
  })
})

describe('logo (OR-1)', () => {
  it('an admin with the flag uploads a PNG; the accountant downloads it; other types are refused', async () => {
    const w = await world()
    const saved = await setLogo(w.admin, w.minerva.id, Readable.from([PNG]), 'logo.png')
    expect(saved.logoFileId).toEqual(expect.any(String))
    const f = await logoFile(w.accountant, w.minerva.id)
    expect(f).toMatchObject({ type: 'image/png', name: 'logo.png', size: PNG.length })
    expect(await readFile(f.path)).toEqual(PNG)
    await expectFail(setLogo(w.admin, w.minerva.id, Readable.from([Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')]), 'logo.svg'), 400, 'file_type_not_allowed')
    await expectFail(setLogo(w.admin, w.minerva.id, Readable.from([Buffer.from('%PDF-1.7\n%%EOF\n')]), 'logo.pdf'), 400, 'file_type_not_allowed')
    expect((await listLegalEntities(w.admin))[0]!.logoFileId).toBe(saved.logoFileId) // unchanged by the refusals
    await expectFail(setLogo(w.accountant, w.minerva.id, Readable.from([PNG]), 'logo.png'), 403, 'forbidden')
    await expectFail(logoFile(w.mia, w.minerva.id), 403, 'accounting_forbidden')
    const other = await saveLegalEntity(w.admin, { name: 'Sense logo', currency: 'EUR' })
    await expectFail(logoFile(w.accountant, other.id), 404)
    const [ev] = await getDb().select().from(auditEvents).where(and(eq(auditEvents.action, 'legal_entity.logo'), eq(auditEvents.resourceId, w.minerva.id)))
    expect(ev!.changes).toMatchObject({ type: 'image/png' })
  })
})

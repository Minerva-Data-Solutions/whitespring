// v0.26.0 accounting-invoicing OR-2: tax rates, exemption reasons, numbering series and the catalogue. Nothing fiscal is
// seeded (accounting 07): every rate, reason and pattern is the installation's own configuration.
import { describe, expect, it } from 'vitest'
import { formatNumber, upcomingNumber, validPattern } from '../server/services/accounting/series'

describe('number pattern (accounting 07)', () => {
  it('formats {YYYY}, {YY} and {N:k}', () => {
    expect(formatNumber('F-{YYYY}-{N:4}', 400, 2026)).toBe('F-2026-0400')
    expect(formatNumber('R{YY}/{N:3}', 7, 2027)).toBe('R27/007')
    expect(formatNumber('{N}', 12, 2026)).toBe('12')
    // A counter longer than its padding is never truncated.
    expect(formatNumber('P-{N:2}', 12345, 2026)).toBe('P-12345')
  })

  it('a pattern needs exactly one counter and only known tokens and plain characters', () => {
    expect(validPattern('F-{YYYY}-{N:4}')).toBe(true)
    expect(validPattern('FAC {N}')).toBe(true)
    expect(validPattern('F-{YYYY}')).toBe(false)
    expect(validPattern('{N}-{N:2}')).toBe(false)
    expect(validPattern('F-{MM}-{N}')).toBe(false)
    expect(validPattern('F-{N:0}')).toBe(false)
    expect(validPattern('F<script>{N}')).toBe(false)
    expect(validPattern('')).toBe(false)
  })

  it('the counter does not restart in a new year unless the series resets yearly', () => {
    const s = { pattern: 'F-{YYYY}-{N:4}', nextNumber: 412, resetYearly: false, lastYear: 2026 }
    expect(upcomingNumber(s, 2027)).toEqual({ n: 412, number: 'F-2027-0412' })
    expect(upcomingNumber({ ...s, resetYearly: true }, 2027)).toEqual({ n: 1, number: 'F-2027-0001' })
    expect(upcomingNumber({ ...s, resetYearly: true }, 2026)).toEqual({ n: 412, number: 'F-2026-0412' })
    expect(upcomingNumber({ ...s, resetYearly: true, lastYear: null }, 2026)).toEqual({ n: 412, number: 'F-2026-0412' })
  })
})

// ---- configuration through the services
import { eq } from 'drizzle-orm'
import { beforeEach } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents, internalMemberships, numberSeries } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { listNumberSeries, updateNumberSeries } from '../server/services/accounting/series'
import { createTaxExemption, createTaxRate, listTaxExemptions, listTaxRates, updateTaxExemption, updateTaxRate } from '../server/services/accounting/taxes'
import { createCatalogItem, listCatalogItems, updateCatalogItem } from '../server/services/accounting/catalog'
import { createAgent, updateAgent } from '../server/services/agents'
import { listLegalEntities, saveLegalEntity, updateSettings } from '../server/services/settings'
import { routes } from '../server/contracts/routes'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

const year = new Date().getUTCFullYear()

async function world() {
  const admin = await makeUser('admin', 'Admin')
  const member = await makeUser('member', 'Mia')
  await getDb().update(internalMemberships).set({ canManageAccounting: true }).where(eq(internalMemberships.userId, member.userId))
  const accountant = await loadActor(member.userId)
  const outsider = await makeUser('member', 'Pere')
  const minerva = await saveLegalEntity(admin, { name: 'Minerva', currency: 'EUR', country: 'AD' })
  return { admin, accountant, outsider, minerva }
}

async function agent(admin: Actor) {
  const created = await createAgent(admin, { name: 'Comptabot', scope: 'write', expiresInDays: null })
  await updateAgent(admin, created.agent.id, { canManageAccounting: true })
  return { ...(await loadActor(created.agent.id)), tokenId: created.id, scope: 'write' as const }
}

/** Mark the series as having issued `count` documents, as issuing (OR-4) will. */
const issued = (id: string, count = 1) => getDb().update(numberSeries).set({ issuedCount: count, lastYear: year }).where(eq(numberSeries.id, id))

describe('nothing fiscal is seeded (accounting 07)', () => {
  it('a new company has its series (expenses restart yearly; the asset inventory has no year) with the default patterns and no tax rate, reason or catalogue item', async () => {
    const w = await world()
    const series = await listNumberSeries(w.accountant, w.minerva.id)
    expect(series.map(s => [s.kind, s.pattern, s.nextNumber, s.resetYearly, s.locked])).toEqual([
      ['invoice', 'F-{YYYY}-{N:4}', 1, false, false],
      ['credit_note', 'R-{YYYY}-{N:4}', 1, false, false],
      ['quote', 'P-{YYYY}-{N:4}', 1, false, false],
      ['expense', 'D-{YYYY}-{N:4}', 1, true, false],
      ['asset', 'A-{N:4}', 1, false, false],
    ])
    expect(series[0]!.nextPreview).toBe(`F-${year}-0001`)
    expect(await listTaxRates(w.accountant, w.minerva.id)).toEqual([])
    expect(await listTaxExemptions(w.accountant, w.minerva.id)).toEqual([])
    expect(await listCatalogItems(w.accountant)).toEqual([])
    const [entity] = await listLegalEntities(w.accountant)
    expect([entity!.defaultTaxRateId, entity!.foreignExemptionId]).toEqual([null, null])
  })
})

describe('numbering series', () => {
  it('until the series issues anything, the next number moves freely: 400 gives F-YYYY-0400', async () => {
    const w = await world()
    const [inv] = await listNumberSeries(w.admin, w.minerva.id)
    const up = await updateNumberSeries(w.admin, inv!.id, { pattern: inv!.pattern, nextNumber: 400, resetYearly: false, version: inv!.version })
    expect([up.nextNumber, up.nextPreview, up.version]).toEqual([400, `F-${year}-0400`, 2])
    const down = await updateNumberSeries(w.admin, inv!.id, { pattern: 'FAC-{YY}-{N:5}', nextNumber: 12, resetYearly: false, version: up.version })
    expect(down.nextPreview).toBe(`FAC-${String(year % 100)}-00012`)
    await expectFail(updateNumberSeries(w.admin, inv!.id, { pattern: inv!.pattern, nextNumber: 13, resetYearly: false, version: up.version }), 409, 'stale')
    expect((await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'series.update'))).length).toBe(2)
  })

  it('a preview returns the series as it would be and writes nothing', async () => {
    const w = await world()
    const [inv] = await listNumberSeries(w.admin, w.minerva.id)
    const p = await updateNumberSeries(w.admin, inv!.id, { pattern: 'F/{N:3}', nextNumber: 9, resetYearly: false, version: inv!.version, preview: true })
    expect([p.nextPreview, p.version]).toEqual(['F/009', inv!.version])
    const [again] = await listNumberSeries(w.admin, w.minerva.id)
    expect([again!.pattern, again!.nextNumber]).toEqual(['F-{YYYY}-{N:4}', 1])
  })

  it('after issuing, only upwards, with a reason, audited (409 series_locked)', async () => {
    const w = await world()
    const [inv] = await listNumberSeries(w.admin, w.minerva.id)
    await updateNumberSeries(w.admin, inv!.id, { pattern: inv!.pattern, nextNumber: 400, resetYearly: false, version: inv!.version })
    await issued(inv!.id)
    const [locked] = await listNumberSeries(w.admin, w.minerva.id)
    expect(locked!.locked).toBe(true)
    const base = { pattern: locked!.pattern, resetYearly: false, version: locked!.version }
    await expectFail(updateNumberSeries(w.admin, inv!.id, { ...base, nextNumber: 399, reason: 'error' }), 409, 'series_locked')
    await expectFail(updateNumberSeries(w.admin, inv!.id, { ...base, nextNumber: 450 }), 400, 'reason_required')
    expect((await updateNumberSeries(w.admin, inv!.id, { ...base, nextNumber: 450, preview: true })).nextPreview).toBe(`F-${year}-0450`)
    await expectFail(updateNumberSeries(w.admin, inv!.id, { ...base, nextNumber: 399, preview: true }), 409, 'series_locked')
    const up = await updateNumberSeries(w.admin, inv!.id, { ...base, nextNumber: 450, reason: 'Factures fetes a mà' })
    expect(up.nextNumber).toBe(450)
    const [ev] = (await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'series.update'))).filter(e => (e.changes as { reason?: string }).reason)
    expect(ev!.changes).toMatchObject({ from: 400, to: 450, reason: 'Factures fetes a mà', locked: true })
  })

  it('restarting yearly needs the year in the pattern', async () => {
    const w = await world()
    const [inv] = await listNumberSeries(w.admin, w.minerva.id)
    await expectFail(updateNumberSeries(w.admin, inv!.id, { pattern: 'F-{N:4}', nextNumber: 1, resetYearly: true, version: inv!.version }), 400, 'pattern_needs_year')
    expect(routes.updateNumberSeries.body.safeParse({ pattern: 'F-{YYYY}', nextNumber: 1, resetYearly: false, version: 1 }).success).toBe(false)
  })

  it('only an admin person with the accounting flag changes a series; the accountant reads them', async () => {
    const w = await world()
    const [inv] = await listNumberSeries(w.accountant, w.minerva.id)
    const body = { pattern: inv!.pattern, nextNumber: 400, resetYearly: false, version: inv!.version }
    await expectFail(updateNumberSeries(w.accountant, inv!.id, body), 403)
    await expectFail(updateNumberSeries(await agent(w.admin), inv!.id, body), 403)
    await expectFail(listNumberSeries(w.outsider, w.minerva.id), 403, 'accounting_forbidden')
  })
})

describe('tax rates', () => {
  it('exact percentages with validity; 0 % is a real rate; `on` gives the rates in force that day', async () => {
    const w = await world()
    const general = await createTaxRate(w.admin, w.minerva.id, routes.createTaxRate.body.parse({ name: 'General', percent: '4.5', validFrom: '2026-01-01', isDefault: true }))
    expect([general.percent, general.isDefault]).toEqual(['4.500', true])
    const zero = await createTaxRate(w.admin, w.minerva.id, routes.createTaxRate.body.parse({ name: 'Zero', percent: '0' }))
    expect([zero.percent, zero.validFrom, zero.validTo, zero.isDefault]).toEqual(['0.000', null, null, false])
    const old = await createTaxRate(w.admin, w.minerva.id, routes.createTaxRate.body.parse({ name: 'Antic', percent: '4.000', validFrom: '2020-01-01', validTo: '2025-12-31' }))
    const names = async (on: string) => (await listTaxRates(w.accountant, w.minerva.id, { on })).map(r => r.name)
    expect(await names('2025-06-01')).toEqual(['Antic', 'Zero'])
    expect(await names('2026-06-01')).toEqual(['General', 'Zero'])
    expect((await listLegalEntities(w.accountant))[0]!.defaultTaxRateId).toBe(general.id)
    // An archived rate is not in force and stops being the default.
    const archived = await updateTaxRate(w.admin, general.id, { active: false, version: general.version })
    expect([archived.active, archived.isDefault]).toEqual([false, false])
    expect(await names('2026-06-01')).toEqual(['Zero'])
    expect((await listLegalEntities(w.accountant))[0]!.defaultTaxRateId).toBeNull()
    expect((await listTaxRates(w.accountant, w.minerva.id, { active: false })).map(r => r.id)).toEqual([general.id])
    expect(old.isDefault).toBe(false)
  })

  it('validity must not end before it starts; percentages stay within 0–100 with at most 3 decimals', async () => {
    const w = await world()
    await expectFail(createTaxRate(w.admin, w.minerva.id, { name: 'X', percent: '4.5', validFrom: '2026-02-01', validTo: '2026-01-31' }), 400, 'invalid_interval')
    const r = await createTaxRate(w.admin, w.minerva.id, { name: 'X', percent: '4.5', validFrom: '2026-02-01' })
    await expectFail(updateTaxRate(w.admin, r.id, { validTo: '2026-01-01', version: r.version }), 400, 'invalid_interval')
    for (const percent of ['100.5', '4.5555', '-1', '4,5', 'abc']) expect(routes.createTaxRate.body.safeParse({ name: 'X', percent }).success, percent).toBe(false)
    expect(routes.createTaxRate.body.safeParse({ name: 'X', percent: '100' }).success).toBe(true)
  })

  it('editing needs the current version, and the default rate set on the company must be its own and active', async () => {
    const w = await world()
    const other = await saveLegalEntity(w.admin, { name: 'Minerva ES', currency: 'EUR', country: 'ES' })
    const ad = await createTaxRate(w.admin, w.minerva.id, { name: 'General', percent: '4.5' })
    const es = await createTaxRate(w.admin, other.id, { name: 'IVA', percent: '21' })
    const edited = await updateTaxRate(w.admin, ad.id, { percent: '9.5', version: ad.version })
    expect(edited.percent).toBe('9.500')
    await expectFail(updateTaxRate(w.admin, ad.id, { percent: '1', version: ad.version }), 409, 'stale')
    const body = { name: 'Minerva', currency: 'EUR', active: true }
    await expectFail(saveLegalEntity(w.admin, { ...body, defaultTaxRateId: es.id }, w.minerva.id), 400, 'invalid_tax_rate')
    const saved = await saveLegalEntity(w.admin, { ...body, defaultTaxRateId: ad.id }, w.minerva.id)
    expect(saved.defaultTaxRateId).toBe(ad.id)
    const kept = await saveLegalEntity(w.admin, body, w.minerva.id)
    expect(kept.defaultTaxRateId).toBe(ad.id)
  })

  it('only an admin person with the flag changes rates; the accountant reads them; without the flag, 403', async () => {
    const w = await world()
    await expectFail(createTaxRate(w.accountant, w.minerva.id, { name: 'X', percent: '1' }), 403)
    await expectFail(createTaxRate(await agent(w.admin), w.minerva.id, { name: 'X', percent: '1' }), 403)
    await expectFail(listTaxRates(w.outsider, w.minerva.id), 403, 'accounting_forbidden')
    const r = await createTaxRate(w.admin, w.minerva.id, { name: 'X', percent: '1' })
    await expectFail(updateTaxRate(w.accountant, r.id, { name: 'Y', version: r.version }), 403)
    expect(await listTaxRates(w.accountant, w.minerva.id)).toHaveLength(1)
    expect([routes.createTaxRate.personOnly, routes.createTaxRate.adminOnly, routes.updateTaxRate.personOnly, routes.updateNumberSeries.personOnly]).toEqual([true, true, true, true])
  })
})

describe('«no tax» reasons', () => {
  it('code, label and legal text per company; the code is unique within it; one is proposed for foreign clients', async () => {
    const w = await world()
    const exp = await createTaxExemption(w.admin, w.minerva.id, { code: 'export', label: 'Client de fora', legalText: 'Operació no subjecta.', isForeignDefault: true })
    expect(exp.isForeignDefault).toBe(true)
    expect((await listLegalEntities(w.accountant))[0]!.foreignExemptionId).toBe(exp.id)
    await expectFail(createTaxExemption(w.admin, w.minerva.id, { code: 'export', label: 'Una altra', legalText: 'Text' }), 409, 'code_taken')
    const other = await saveLegalEntity(w.admin, { name: 'Minerva ES', currency: 'EUR', country: 'ES' })
    await createTaxExemption(w.admin, other.id, { code: 'export', label: 'Exportació', legalText: 'Exempt.' })
    const edited = await updateTaxExemption(w.admin, exp.id, { legalText: 'Operació no subjecta (text nou).', version: exp.version })
    expect([edited.legalText, edited.isForeignDefault]).toEqual(['Operació no subjecta (text nou).', true])
    const archived = await updateTaxExemption(w.admin, exp.id, { active: false, version: edited.version })
    expect(archived.isForeignDefault).toBe(false)
    expect((await listLegalEntities(w.accountant))[0]!.foreignExemptionId).toBeNull()
    expect(await listTaxExemptions(w.accountant, w.minerva.id, { active: true })).toEqual([])
    await expectFail(createTaxExemption(w.accountant, w.minerva.id, { code: 'x', label: 'x', legalText: 'x' }), 403)
  })
})

describe('catalogue', () => {
  it('anyone with the flag, agents included, creates, edits and archives items directly; a price is optional', async () => {
    const w = await world()
    await updateSettings(w.admin, { currency: 'EUR' })
    const bot = await agent(w.admin)
    const hour = await createCatalogItem(bot, routes.createCatalogItem.body.parse({ name: 'Hora de consultoria', unit: 'hour', unitPrice: '65' }))
    expect([hour.unit, hour.unitPrice, hour.currency, hour.active]).toEqual(['hour', '65.00', 'EUR', true])
    const free = await createCatalogItem(w.accountant, { name: 'Disseny a mida', unit: 'unit' })
    expect(free.unitPrice).toBeNull()
    const edited = await updateCatalogItem(w.accountant, hour.id, { unitPrice: '70.50', version: hour.version })
    expect(edited.unitPrice).toBe('70.50')
    await expectFail(updateCatalogItem(w.accountant, hour.id, { unitPrice: '1', version: hour.version }), 409, 'stale')
    await updateCatalogItem(bot, free.id, { active: false, version: free.version })
    expect((await listCatalogItems(w.accountant, { active: true })).map(i => i.name)).toEqual(['Hora de consultoria'])
    expect((await listCatalogItems(w.accountant, { q: 'disseny' })).map(i => i.active)).toEqual([false])
    await expectFail(createCatalogItem(w.outsider, { name: 'X', unit: 'day' }), 403, 'accounting_forbidden')
    expect(routes.createCatalogItem.body.safeParse({ name: 'X', unit: 'week' }).success).toBe(false)
    expect([routes.createCatalogItem.approval, routes.updateCatalogItem.confirmIf!({ active: false }), routes.updateCatalogItem.confirmIf!({ name: 'x' })]).toEqual([undefined, true, false])
  })
})

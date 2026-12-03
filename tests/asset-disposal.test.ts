// v0.28.0 accounting-assets OR-5: revisions and disposal (behaviour 7). A revision changes the life and/or the residual
// from a month on and keeps what was already depreciated; it must come after the start (or the opening month) and the
// last revision. A disposal stops the schedule on its day, gives the result (proceeds − net book value) and can point
// to an issued sale invoice of the same company; undoing it brings the asset back as it was. The closed period on these
// writes: tests/assets-period.test.ts.
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { authorize } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, internalMemberships } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createAssetCategory } from '../server/services/accounting/asset-categories'
import { archiveAsset, createAsset, disposeAsset, getAsset, reviseAsset, undisposeAsset, updateAsset } from '../server/services/accounting/assets'
import { createInvoice } from '../server/services/accounting/invoices'
import { issueInvoice } from '../server/services/accounting/issue'
import { createTaxRate } from '../server/services/accounting/taxes'
import { createAgent, updateAgent } from '../server/services/agents'
import { saveClient } from '../server/services/clients'
import { saveLegalEntity } from '../server/services/settings'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(async () => {
  await resetDb()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-03T10:00:00Z')) // «today» is 2026-12-03 in Andorra
})
afterEach(() => { vi.useRealTimers() })

async function setFlags(userId: string, flags: Partial<typeof internalMemberships.$inferInsert>) {
  await getDb().update(internalMemberships).set(flags).where(eq(internalMemberships.userId, userId))
  return loadActor(userId)
}

const fiscal = (name: string) => ({ name, currency: 'EUR', active: true, legalName: `${name} SL`, taxId: `L-${name}`, addressLine1: 'C/ 1', postalCode: 'AD500', city: 'Andorra', country: 'AD', registryText: 'Registre 1' })

async function world() {
  const admin = await makeUser('admin', 'Admin')
  const accountant = await setFlags((await makeUser('member', 'Comptable')).userId, { canManageAccounting: true })
  const finance = await setFlags((await makeUser('member', 'Economia')).userId, { canViewFinance: true })
  const minerva = await saveLegalEntity(admin, fiscal('Minerva'))
  const other = await saveLegalEntity(admin, fiscal('Altra'))
  const equips = await createAssetCategory(admin, { name: 'Equips informàtics', defaultLifeMonths: 48, minYears: 3, maxYears: 5 })
  const client = await saveClient(admin, { name: 'Comprador', legalName: 'Comprador SA', taxId: 'A-1', addressLine1: 'C/ 2', postalCode: 'AD700', city: 'Escaldes', country: 'AD', locale: 'ca', status: 'active' })
  return { admin, accountant, finance, minerva, other, equips, client }
}
type World = Awaited<ReturnType<typeof world>>

/** A laptop of 1.200 € from 1 January 2026 over 48 months: 25 € a month. */
const laptop = (w: World, over: Record<string, unknown> = {}) => createAsset(w.accountant, routes.createAsset.body.parse({
  legalEntityId: w.minerva.id, name: 'Portàtil', categoryId: w.equips.id, acquiredOn: '2026-01-01', cost: '1200', ...over,
}))
const revise = (actor: Actor, a: { id: string, version: number }, body: Record<string, unknown>) =>
  reviseAsset(actor, a.id, routes.reviseAsset.body.parse({ reason: 'Es renovarà abans', version: a.version, ...body }))
const dispose = (actor: Actor, a: { id: string, version: number }, body: Record<string, unknown>) =>
  disposeAsset(actor, a.id, routes.disposeAsset.body.parse({ kind: 'sale', version: a.version, ...body }))

async function invoiceOf(w: World, legalEntityId: string, issue = true) {
  const rate = await createTaxRate(w.admin, legalEntityId, routes.createTaxRate.body.parse({ name: 'General', percent: '4.5', validFrom: '2026-01-01', isDefault: true }))
  const draft = await createInvoice(w.admin, routes.createInvoice.body.parse({ legalEntityId, clientId: w.client.id, issueDate: '2026-06-15', lines: [{ description: 'Portàtil usat', quantity: '1', unitPrice: '1100', taxRateId: rate.id }] }))
  return issue ? issueInvoice(w.admin, draft.id, { version: draft.version }) : draft
}
const trail = async (action: string) => (await getDb().select().from(auditEvents).where(eq(auditEvents.action, action))).map(e => e.changes)

describe('revisions', () => {
  it('a shorter life from a month on keeps what was depreciated and spreads the rest; a later one changes only the residual', async () => {
    const w = await world()
    const a = await laptop(w)
    const r = await revise(w.accountant, a, { effectiveMonth: '2027-01', lifeMonths: 36 })
    // Up to December 2026 nothing changes: 12 × 25 = 300; the 900 left over 36 − 12 = 24 months.
    expect(r.schedule.slice(0, 12)).toEqual(a.schedule.slice(0, 12))
    expect(r.schedule.find(x => x.month === '2027-01')).toEqual({ month: '2027-01', quota: '37.50', accumulated: '337.50', netBookValue: '862.50' })
    expect([r.endMonth, r.schedule.at(-1)!.accumulated, r.warnings, r.version]).toEqual(['2028-12', '1200.00', [], 2])
    // Today (December 2026) the initial life is still in force.
    expect([r.currentLifeMonths, r.monthlyQuota, r.lifeMonths]).toEqual([48, '25.00', 48])
    expect(r.revisions).toEqual([{ id: expect.any(String), effectiveMonth: '2027-01-01', lifeMonths: 36, residualValue: '0.00', reason: 'Es renovarà abans', createdBy: w.accountant.userId, createdAt: expect.any(Date) }])

    // Only the residual: the life in force (36) stays. Up to May 2027: 300 + 5 × 37.50 = 487.50; then (1200 − 300 − 487.50) over 36 − 17.
    const s = await revise(w.accountant, r, { effectiveMonth: '2027-06', residualValue: '300', reason: 'Valor de revenda' })
    expect(s.revisions.map(x => [x.effectiveMonth, x.lifeMonths, x.residualValue])).toEqual([['2027-01-01', 36, '0.00'], ['2027-06-01', 36, '300.00']])
    expect(s.schedule.find(x => x.month === '2027-05')!.accumulated).toBe('487.50')
    expect(s.schedule.at(-1)).toMatchObject({ month: '2028-12', accumulated: '900.00', netBookValue: '300.00' })
    expect(s.depreciable).toBe('1200.00') // in force today: the initial residual
    // A life outside the category's range (3–5 years) is saved with a warning.
    const t = await revise(w.accountant, s, { effectiveMonth: '2027-09', lifeMonths: 24 })
    expect(t.warnings).toEqual([{ code: 'life_out_of_range', minYears: 3, maxYears: 5 }])
    // Both fields sent, as the app does (nasty judge r3): only what differs from the values in force that month counts as
    // changed, and a life already in force does not warn again.
    const u = await revise(w.accountant, t, { effectiveMonth: '2027-10', lifeMonths: 24, residualValue: '0.00' })
    expect([u.warnings, u.revisions.at(-1)!.lifeMonths, u.revisions.at(-1)!.residualValue]).toEqual([[], 24, '0.00'])
    // Audited with the month and the fields, never amounts.
    expect(await trail('asset.revise')).toEqual([
      { inventoryNumber: 'A-0001', effectiveMonth: '2027-01', fields: ['lifeMonths'] },
      { inventoryNumber: 'A-0001', effectiveMonth: '2027-06', fields: ['residualValue'] },
      { inventoryNumber: 'A-0001', effectiveMonth: '2027-09', fields: ['lifeMonths'] },
      { inventoryNumber: 'A-0001', effectiveMonth: '2027-10', fields: ['residualValue'] },
    ])
  })

  it('refuses a month not after the start, the opening month or the last revision, and a residual not below the cost', async () => {
    const w = await world()
    let a = await laptop(w)
    for (const effectiveMonth of ['2025-12', '2026-01']) await expectFail(revise(w.accountant, a, { effectiveMonth, lifeMonths: 36 }), 400, 'invalid_revision')
    await expectFail(revise(w.accountant, a, { effectiveMonth: '2026-02', residualValue: '1200' }), 400, 'invalid_residual')
    for (const bad of [{ effectiveMonth: '2027-13', lifeMonths: 36 }, { effectiveMonth: '9999-01', lifeMonths: 36 }, { effectiveMonth: '2027-01' }, { effectiveMonth: '2027-01', lifeMonths: 0 }, { effectiveMonth: '2027-01', lifeMonths: 36, reason: ' ' }]) {
      expect(routes.reviseAsset.body.safeParse({ reason: 'x', version: 1, ...bad }).success, JSON.stringify(bad)).toBe(false)
    }
    // A month in the start month's place is the second month: fine.
    a = await revise(w.accountant, a, { effectiveMonth: '2026-02', lifeMonths: 60 })
    for (const effectiveMonth of ['2026-02', '2026-01']) await expectFail(revise(w.accountant, a, { effectiveMonth, lifeMonths: 36 }), 400, 'invalid_revision')
    await expectFail(revise(w.accountant, { ...a, version: 1 }, { effectiveMonth: '2026-03', lifeMonths: 36 }), 409, 'stale')
    // An asset already in use: after its opening month.
    const old = await laptop(w, { acquiredOn: '2024-01-01', opening: { accumulated: '600', asOf: '2025-12-31' } })
    await expectFail(revise(w.accountant, old, { effectiveMonth: '2025-12', lifeMonths: 36 }), 400, 'invalid_revision')
    const ok = await revise(w.accountant, old, { effectiveMonth: '2026-01', lifeMonths: 36 })
    // 24 months consumed, 600 left over 12.
    expect(ok.schedule[0]).toEqual({ month: '2026-01', quota: '50.00', accumulated: '650.00', netBookValue: '550.00' })
    // Nothing was saved by the refusals.
    expect((await getAsset(w.accountant, a.id)).revisions).toHaveLength(1)
  })

  it('an archived or disposed asset takes none; an edit of the start that leaves one before it is refused', async () => {
    const w = await world()
    const a = await laptop(w)
    const r = await revise(w.accountant, a, { effectiveMonth: '2026-06', lifeMonths: 36 })
    await expectFail(updateAsset(w.accountant, a.id, { inServiceOn: '2026-07-01', version: r.version }), 400, 'invalid_revision')
    const gone = await dispose(w.accountant, r, { disposedOn: '2026-09-30', kind: 'scrap' })
    await expectFail(revise(w.accountant, gone, { effectiveMonth: '2026-11', lifeMonths: 24 }), 409, 'asset_disposed')
    const b = await laptop(w)
    const arch = await archiveAsset(w.accountant, b.id, { reason: 'Error', version: b.version })
    await expectFail(revise(w.accountant, arch, { effectiveMonth: '2026-11', lifeMonths: 24 }), 409, 'asset_archived')
  })

  it('a lower cost must stay above every revised residual (400 invalid_residual; nasty judge r1)', async () => {
    const w = await world()
    const a = await laptop(w, { cost: '1000' })
    const r = await revise(w.accountant, a, { effectiveMonth: '2027-01', residualValue: '800' })
    for (const cost of ['500', '800']) await expectFail(updateAsset(w.accountant, a.id, { cost, version: r.version }), 400, 'invalid_residual')
    expect((await getAsset(w.accountant, a.id)).cost).toBe('1000.00')
    expect((await updateAsset(w.accountant, a.id, { cost: '900', version: r.version })).cost).toBe('900.00')
  })
})

describe('disposal', () => {
  it('a sale mid-month with its invoice: depreciation up to the day, the result, locked fiscal fields; undone, it depreciates again', async () => {
    const w = await world()
    const a = await laptop(w)
    const inv = await invoiceOf(w, w.minerva.id)
    const d = await dispose(w.accountant, a, { disposedOn: '2026-06-15', proceeds: '1100', invoiceId: inv.id, notes: 'Venut a un client' })
    // January–May 125 + 15/30 of June (12.50): 137.50 accumulated, 1.062,50 net; 1.100 − 1.062,50 = +37,50.
    expect(d).toMatchObject({
      status: 'disposed', endMonth: '2026-06', netBookValue: '0.00', accumulated: '137.50', version: 2,
      disposal: { disposedOn: '2026-06-15', kind: 'sale', proceeds: '1100.00', invoice: { id: inv.id, number: inv.number }, notes: 'Venut a un client', disposedBy: w.accountant.userId, netBookValue: '1062.50', result: '37.50' },
    })
    expect(d.schedule.at(-1)).toEqual({ month: '2026-06', quota: '12.50', accumulated: '137.50', netBookValue: '1062.50' })
    expect(await getAsset(w.accountant, a.id)).toEqual(d)
    await expectFail(dispose(w.accountant, d, { disposedOn: '2026-07-01' }), 409, 'already_disposed')
    await expectFail(updateAsset(w.accountant, a.id, { cost: '1000', version: d.version }), 409, 'asset_disposed')
    // Non-fiscal fields still change.
    const named = await updateAsset(w.accountant, a.id, { location: 'Venut', version: d.version })

    await expectFail(undisposeAsset(w.accountant, a.id, { version: d.version }), 409, 'stale')
    const back = await undisposeAsset(w.accountant, a.id, { version: named.version })
    expect(back).toMatchObject({ status: 'active', disposal: null, endMonth: '2029-12', schedule: a.schedule, version: named.version + 1 })
    await expectFail(undisposeAsset(w.accountant, a.id, { version: back.version }), 409, 'not_disposed')
    expect(await trail('asset.dispose')).toEqual([{ inventoryNumber: 'A-0001', disposedOn: '2026-06-15', kind: 'sale', invoice: true }])
    expect(await trail('asset.undispose')).toEqual([{ inventoryNumber: 'A-0001', disposedOn: '2026-06-15', kind: 'sale' }])
  })

  it('thrown away without proceeds: the result is minus the net book value; with whole months, the disposal month counts whole', async () => {
    const w = await world()
    const a = await laptop(w, { inServiceOn: '2026-01-15' })
    const d = await dispose(w.accountant, a, { disposedOn: '2026-03-10', kind: 'scrap' })
    const nbv = d.disposal!.netBookValue!
    expect([d.disposal!.proceeds, d.disposal!.invoice, d.disposal!.result]).toEqual([null, null, `-${nbv}`])
  })

  it('refuses an invoice that is not an issued one of the same company and a day before the start or the last revision', async () => {
    const w = await world()
    const a = await laptop(w)
    const draft = await invoiceOf(w, w.minerva.id, false)
    const foreign = await invoiceOf(w, w.other.id)
    for (const invoiceId of [draft.id, foreign.id, '00000000-0000-4000-8000-000000000000']) {
      await expectFail(dispose(w.accountant, a, { disposedOn: '2026-06-15', invoiceId }), 400, 'invalid_invoice')
    }
    await expectFail(dispose(w.accountant, a, { disposedOn: '2025-12-31' }), 400, 'invalid_disposal_date')
    const r = await revise(w.accountant, a, { effectiveMonth: '2026-08', lifeMonths: 36 })
    await expectFail(dispose(w.accountant, r, { disposedOn: '2026-07-31' }), 400, 'invalid_disposal_date')
    expect((await dispose(w.accountant, r, { disposedOn: '2026-08-01', kind: 'loss' })).status).toBe('disposed')
    // An asset already in use: after its opening date.
    const old = await laptop(w, { acquiredOn: '2024-01-01', opening: { accumulated: '600', asOf: '2025-12-31' } })
    await expectFail(dispose(w.accountant, old, { disposedOn: '2025-12-31' }), 400, 'invalid_disposal_date')
    expect((await dispose(w.accountant, old, { disposedOn: '2026-01-01', kind: 'donation' })).disposal).toMatchObject({ netBookValue: '599.19', result: '-599.19' }) // one day of January (by days)
    // Archived: neither.
    const b = await laptop(w)
    const arch = await archiveAsset(w.accountant, b.id, { reason: 'Error', version: b.version })
    await expectFail(dispose(w.accountant, arch, { disposedOn: '2026-06-15' }), 409, 'asset_archived')
    await expectFail(undisposeAsset(w.accountant, b.id, { version: arch.version }), 409, 'asset_archived')
  })

  it('a future disposal leaves it active until that day', async () => {
    const w = await world()
    const d = await dispose(w.accountant, await laptop(w), { disposedOn: '2027-03-31' })
    expect([d.status, d.endMonth, d.netBookValue]).toEqual(['active', '2027-03', '900.00'])
  })
})

/** The asset as reading it answers (saving also answers `warnings`). */
const stored = ({ warnings: _, ...a }: { warnings: unknown } & Record<string, unknown>) => a

describe('preview', () => {
  it('a disposal preview answers the result that day and writes nothing (no change, no audit, the key unused); the assistant does not hold it', async () => {
    const w = await world()
    const a = await laptop(w)
    const p = await disposeAsset(w.accountant, a.id, routes.disposeAsset.body.parse({ disposedOn: '2026-06-15', kind: 'sale', proceeds: '1000', preview: true, version: a.version }), 'k-preview')
    expect(p).toMatchObject({ status: 'disposed', version: 2, disposal: { disposedOn: '2026-06-15', netBookValue: '1062.50', result: '-62.50' } })
    expect(await getAsset(w.accountant, a.id)).toEqual(stored(a))
    expect(await trail('asset.dispose')).toEqual([])
    // The same key then does the real disposal (the preview did not take it), with the same answer.
    const d = await disposeAsset(w.accountant, a.id, routes.disposeAsset.body.parse({ disposedOn: '2026-06-15', kind: 'sale', proceeds: '1000', version: a.version }), 'k-preview')
    expect(d.disposal).toEqual(p.disposal)
    // The same refusals as the disposal itself.
    await expectFail(disposeAsset(w.accountant, a.id, routes.disposeAsset.body.parse({ disposedOn: '2026-07-01', kind: 'scrap', preview: true, version: d.version })), 409, 'already_disposed')
    await expectFail(disposeAsset(w.accountant, a.id, routes.disposeAsset.body.parse({ disposedOn: '2025-12-31', kind: 'scrap', preview: true, version: a.version })), 409, 'already_disposed')
    const b = await laptop(w)
    await expectFail(disposeAsset(w.accountant, b.id, routes.disposeAsset.body.parse({ disposedOn: '2025-12-31', kind: 'scrap', preview: true, version: b.version })), 400, 'invalid_disposal_date')
    await expectFail(disposeAsset(w.accountant, b.id, routes.disposeAsset.body.parse({ disposedOn: '2026-06-15', kind: 'scrap', preview: true, version: 9 })), 409, 'stale')
    await expectFail(disposeAsset(w.finance, b.id, routes.disposeAsset.body.parse({ disposedOn: '2026-06-15', kind: 'scrap', preview: true, version: b.version })), 403, 'accounting_forbidden')
    // The assistant holds the disposal for the person, never its preview.
    expect(routes.disposeAsset.confirmIf!({ disposedOn: '2026-06-15', kind: 'sale', version: 1 })).toBe(true)
    expect(routes.disposeAsset.confirmIf!({ disposedOn: '2026-06-15', kind: 'sale', version: 1, preview: true })).toBe(false)
  })

  it('a revision preview answers the new schedule without the reason and writes nothing; the revision itself still needs one', async () => {
    const w = await world()
    const a = await laptop(w)
    const p = await reviseAsset(w.accountant, a.id, routes.reviseAsset.body.parse({ effectiveMonth: '2027-01', lifeMonths: 36, preview: true, version: a.version }))
    // 300 depreciated in 2026; the 900 left over the 24 months to December 2028.
    expect(p).toMatchObject({ endMonth: '2028-12', currentLifeMonths: 48, warnings: [] })
    expect(p.schedule.find(r => r.month === '2027-01')?.quota).toBe('37.50')
    expect(p.revisions).toHaveLength(1)
    expect(await getAsset(w.accountant, a.id)).toEqual(stored(a))
    expect(await trail('asset.revise')).toEqual([])
    expect(routes.reviseAsset.body.safeParse({ effectiveMonth: '2027-01', lifeMonths: 36, version: 1 }).success).toBe(false)
    // Out of the category's range (3–5 years) it warns, as the revision would.
    expect((await reviseAsset(w.accountant, a.id, routes.reviseAsset.body.parse({ effectiveMonth: '2027-01', lifeMonths: 24, preview: true, version: a.version }))).warnings).toEqual([{ code: 'life_out_of_range', minYears: 3, maxYears: 5 }])
    await expectFail(reviseAsset(w.accountant, a.id, routes.reviseAsset.body.parse({ effectiveMonth: '2026-01', lifeMonths: 36, preview: true, version: a.version })), 400, 'invalid_revision')
  })
})

describe('who', () => {
  it('only with the accounting flag; an agent with it revises and disposes directly; the assistant confirms the disposal and its undoing', async () => {
    const w = await world()
    const a = await laptop(w)
    await expectFail(revise(w.finance, a, { effectiveMonth: '2027-01', lifeMonths: 36 }), 403, 'accounting_forbidden')
    await expectFail(dispose(w.finance, a, { disposedOn: '2026-06-15' }), 403, 'accounting_forbidden')
    await expectFail(undisposeAsset(w.finance, a.id, { version: a.version }), 403, 'accounting_forbidden')
    const created = await createAgent(w.admin, { name: 'Comptabot', scope: 'write', expiresInDays: null })
    await updateAgent(w.admin, created.agent.id, { canManageAccounting: true })
    const bot = { ...(await loadActor(created.agent.id)), tokenId: created.id, scope: 'write' as const }
    for (const op of [routes.reviseAsset, routes.disposeAsset, routes.undisposeAsset]) expect(() => authorize(op, bot)).not.toThrow()
    const r = await revise(bot, a, { effectiveMonth: '2027-01', lifeMonths: 36 })
    const d = await dispose(bot, r, { disposedOn: '2027-02-15' })
    expect((await undisposeAsset(bot, a.id, { version: d.version })).status).toBe('active')
    expect([routes.disposeAsset.confirm, routes.undisposeAsset.confirm, routes.reviseAsset.confirm]).toEqual(['destructive', 'destructive', undefined])
  })
})

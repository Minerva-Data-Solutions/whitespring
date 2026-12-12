// visual-redesign OR-1: the company and client hourly prices new projects inherit, never applied to existing ones.
import { eq, isNull } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents, hourlyPrices, instanceSettings, projectHourlyRates } from '../server/database/schema'
import { createArea } from '../server/services/areas'
import { saveClient } from '../server/services/clients'
import { listHourlyRates } from '../server/services/hourly'
import { getHourlyPrices, setClientPrice, setCompanyPrice } from '../server/services/prices'
import { createProject } from '../server/services/projects'
import { expectFail, makeUser, priceVersion, resetDb } from './helpers'

beforeEach(resetDb)

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const area = await createArea(admin, { name: 'Studio', visibility: 'all' })
  const forn = await saveClient(admin, { name: 'Forn Sant Pere' })
  const celler = await saveClient(admin, { name: 'Celler Can Mas' })
  return { admin, area, forn, celler }
}
const rates = async (projectId: string) => getDb().select().from(projectHourlyRates).where(eq(projectHourlyRates.projectId, projectId))

describe('hourly prices (visual-redesign OR-1)', () => {
  it('a new hourly project inherits the client price, else the company price, else none (B1)', async () => {
    const { admin, area, forn, celler } = await setup()
    const none = await createProject(admin, { areaId: area.id, name: 'Sense preu', contractType: 'hourly', clientId: forn.id })
    expect(await rates(none.id)).toEqual([])
    await setCompanyPrice(admin, { hourlyAmount: '50.00', version: await priceVersion() })
    await setClientPrice(admin, forn.id, { hourlyAmount: '55.00', version: await priceVersion(forn.id) })
    const web = await createProject(admin, { areaId: area.id, name: 'Web', contractType: 'hourly', clientId: forn.id, startDate: '2026-10-19' })
    const id = await createProject(admin, { areaId: area.id, name: 'Identitat', contractType: 'hourly', clientId: celler.id })
    const fixed = await createProject(admin, { areaId: area.id, name: 'Tancat', clientId: forn.id })
    const own = await createProject(admin, { areaId: area.id, name: 'Propi', contractType: 'hourly', clientId: forn.id, hourlyAmount: '70.00' })
    expect((await rates(web.id)).map(r => [r.hourlyAmount, r.validFrom, r.inheritedFrom])).toEqual([['55.00', '2026-10-19', 'client']])
    expect((await rates(id.id)).map(r => [r.hourlyAmount, r.inheritedFrom])).toEqual([['50.00', 'company']])
    expect(await rates(fixed.id)).toEqual([])
    expect((await rates(own.id)).map(r => [r.hourlyAmount, r.inheritedFrom])).toEqual([['70.00', null]])
    // A project in another currency inherits nothing (never converted).
    const usd = await createProject(admin, { areaId: area.id, name: 'USD', contractType: 'hourly', clientId: forn.id, currency: 'USD' })
    expect(await rates(usd.id)).toEqual([])
  })

  it('changing a price never touches existing projects (B2); same price writes nothing; same day replaces', async () => {
    const { admin, area, forn } = await setup()
    await setCompanyPrice(admin, { hourlyAmount: '48.00', version: await priceVersion() })
    const p = await createProject(admin, { areaId: area.id, name: 'Web', contractType: 'hourly', clientId: forn.id })
    expect(await setCompanyPrice(admin, { hourlyAmount: '48.0', version: await priceVersion() })).toMatchObject({ unchanged: true, hourlyAmount: '48.00' })
    expect(await setCompanyPrice(admin, { hourlyAmount: '50', version: await priceVersion() })).toMatchObject({ unchanged: false, hourlyAmount: '50.00' })
    expect((await listHourlyRates(admin, p.id)).map(r => r.hourlyAmount)).toEqual(['48.00'])
    // Same day: one row for the company.
    expect(await getDb().select().from(hourlyPrices)).toHaveLength(1)
    const audits = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'hourly_price.set'))
    expect(audits).toHaveLength(2)
  })

  it('lists the company price, the one before and each active client; a client can go back to the company one', async () => {
    const { admin, area, forn, celler } = await setup()
    await getDb().insert(hourlyPrices).values({ clientId: null, hourlyAmount: '48.00', currency: 'EUR', validFrom: '2026-01-01', createdBy: admin.userId })
    await setCompanyPrice(admin, { hourlyAmount: '50.00', version: await priceVersion() })
    await setClientPrice(admin, forn.id, { hourlyAmount: '55.00', version: await priceVersion(forn.id) })
    await createProject(admin, { areaId: area.id, name: 'Web', clientId: forn.id })
    const list = await getHourlyPrices(admin)
    expect(list.company?.hourlyAmount).toBe('50.00')
    expect(list.previous).toEqual({ hourlyAmount: '48.00', validFrom: '2026-01-01' })
    expect(list.clients.map(c => [c.clientName, c.hourlyAmount, c.openProjects])).toEqual([['Celler Can Mas', null, 0], ['Forn Sant Pere', '55.00', 1]])
    await setClientPrice(admin, forn.id, { hourlyAmount: null, version: await priceVersion(forn.id) })
    expect((await getHourlyPrices(admin)).clients.find(c => c.clientId === forn.id)?.hourlyAmount).toBeNull()
    expect(celler).toBeTruthy()
  })

  it('a stale version is refused (409 stale), the scope version moves with every write', async () => {
    const { admin, forn } = await setup()
    const read = await getHourlyPrices(admin)
    expect(read.version).toBe(0)
    expect(await setCompanyPrice(admin, { hourlyAmount: '55.00', version: read.version })).toMatchObject({ unchanged: false, version: 1 })
    // Another tab still on the old reading.
    await expectFail(setCompanyPrice(admin, { hourlyAmount: '50.00', version: read.version }), 409, 'stale')
    // The same day's replacement bumps it too; the unchanged answer keeps it.
    expect(await setCompanyPrice(admin, { hourlyAmount: '50.00', version: 1 })).toMatchObject({ version: 2 })
    expect(await setCompanyPrice(admin, { hourlyAmount: '50', version: 2 })).toMatchObject({ unchanged: true, version: 2 })
    const client = (await getHourlyPrices(admin)).clients.find(c => c.clientId === forn.id)!
    expect(client.version).toBe(0)
    await setClientPrice(admin, forn.id, { hourlyAmount: '60.00', version: 0 })
    await expectFail(setClientPrice(admin, forn.id, { hourlyAmount: null, version: 0 }), 409, 'stale')
  })

  it('a price set in another currency counts as none once the installation currency changes (never relabelled)', async () => {
    const { admin, area, forn } = await setup()
    await setCompanyPrice(admin, { hourlyAmount: '50.00', version: await priceVersion() })
    await setClientPrice(admin, forn.id, { hourlyAmount: '55.00', version: await priceVersion(forn.id) })
    await getDb().update(instanceSettings).set({ currency: 'USD' })
    const list = await getHourlyPrices(admin)
    expect(list).toMatchObject({ currency: 'USD', company: null })
    expect(list.clients.find(c => c.clientId === forn.id)?.hourlyAmount).toBeNull()
    // Setting the same figure again is a new price in USD, not «unchanged».
    expect(await setCompanyPrice(admin, { hourlyAmount: '50.00', version: list.version })).toMatchObject({ unchanged: false, hourlyAmount: '50.00' })
    expect((await getDb().select().from(hourlyPrices).where(isNull(hourlyPrices.clientId))).map(r => r.currency)).toEqual(['USD'])
    const p = await createProject(admin, { areaId: area.id, name: 'Web', contractType: 'hourly', clientId: forn.id, currency: 'USD' })
    expect((await rates(p.id)).map(r => [r.hourlyAmount, r.inheritedFrom])).toEqual([['50.00', 'company']])
    // A project still in the old currency inherits the old prices neither (they count as none).
    const eur = await createProject(admin, { areaId: area.id, name: 'Web EUR', contractType: 'hourly', clientId: forn.id, currency: 'EUR' })
    expect(await rates(eur.id)).toEqual([])
  })

  it('needs the finance permission', async () => {
    const { forn } = await setup()
    const member = await makeUser('member', 'Ana')
    await expectFail(getHourlyPrices(member), 403, 'finance_forbidden')
    await expectFail(setCompanyPrice(member, { hourlyAmount: '50.00', version: 0 }), 403, 'finance_forbidden')
    await expectFail(setClientPrice(member, forn.id, { hourlyAmount: '50.00', version: 0 }), 403, 'finance_forbidden')
  })
})

describe('typed amounts (visual-redesign 03)', () => {
  it('takes a comma or a point and refuses an ambiguous thousands point', async () => {
    const { parseAmount } = await import('../app/utils/format')
    expect(['48,50', '48.50', '2400', ' 55 ', '2.400', '1.234,56', '-3', 'abc', ''].map(parseAmount)).toEqual(['48.50', '48.50', '2400', '55', null, null, null, null, null])
  })
})

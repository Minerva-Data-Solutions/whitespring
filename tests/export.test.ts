// v0.3.0 OR-9: portable JSON export (P21) and stable, translated errors.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { files } from '../server/database/schema'
import { createArea, setAreaMember } from '../server/services/areas'
import { saveClient, saveContact } from '../server/services/clients'
import { createComment } from '../server/services/comments'
import { addVersion, createDeliverable, publishVersion } from '../server/services/deliverables'
import { dataExport } from '../server/services/export-data'
import { createProject } from '../server/services/projects'
import { addDirectCost, createRate } from '../server/services/rates'
import { createTask } from '../server/services/tasks'
import { createEntry } from '../server/services/time'
import { createUpdate } from '../server/services/updates'
import { createOwnToken } from '../server/services/access/tokens'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

const PDF = Buffer.from('%PDF-1.7\n%%EOF\n')

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  await setAreaMember(admin, area.id, ana.userId, true)
  const hidden = await createArea(admin, { name: 'Hidden', visibility: 'members' })
  const acme = await saveClient(admin, { name: 'Acme', locale: 'ca', status: 'active' })
  await saveContact(admin, acme.id, { name: 'Carla', email: 'carla@acme.test' })
  const web = await createProject(admin, { areaId: area.id, name: 'Acme web', clientId: acme.id, agreedAmount: '1000.00', budgetMinutes: 600 })
  const secret = await createProject(admin, { areaId: hidden.id, name: 'SECRET-PROJECT' })
  const task = await createTask(ana, web.id, { title: 'Build' })
  await createTask(admin, secret.id, { title: 'SECRET-TASK' })
  const start = new Date(Date.now() - 5 * 3600_000)
  await createEntry(ana, { taskId: task.id, startedAt: start, endedAt: new Date(start.getTime() + 3600_000), note: 'worked' })
  await createRate(admin, { userId: null, hourlyAmount: '30.00', currency: 'EUR', validFrom: '2026-01-01', reason: 'initial' })
  await addDirectCost(admin, web.id, { description: 'Fonts', amount: '40.00', currency: 'EUR', incurredOn: '2026-10-01' })
  await createUpdate(ana, web.id, { body: 'Draft update' })
  const d = await createDeliverable(ana, web.id, { title: 'Brand book' })
  const v = await addVersion(ana, d.id, { note: 'v1', file: { data: PDF, name: 'brand.pdf' } })
  await publishVersion(admin, v.id)
  await createComment(ana, d.id, { audience: 'internal', body: 'Looks good' })
  await createOwnToken(ana, { name: 'cli', scope: 'read', expiresInDays: 30 })
  return { admin, ana, web, secret }
}

describe('P21 portable data export', () => {
  it('contains what the actor can see, with file references, and reads as plain JSON', async () => {
    const { ana, web } = await setup()
    const out = await dataExport(ana)
    const doc = JSON.parse(JSON.stringify(out)) // survives a plain JSON round trip
    expect(doc).toMatchObject({ format: 'whitespring-export', formatVersion: 1, exportedBy: { name: 'Ana' } })
    expect(typeof doc.about).toBe('string')
    expect(doc.projects.map((p: { name: string }) => p.name)).toEqual(['Acme web'])
    expect(doc.tasks.map((t: { title: string }) => t.title)).toEqual(['Build'])
    expect(doc.timeEntries).toHaveLength(1)
    expect(doc.clients[0]).toMatchObject({ name: 'Acme', contacts: [expect.objectContaining({ name: 'Carla' })] })
    expect(doc.updates).toHaveLength(1)
    expect(doc.deliverables[0]).toMatchObject({ title: 'Brand book', projectId: web.id, versions: [expect.objectContaining({ number: 1, status: 'published' })] })
    expect(doc.comments).toEqual([expect.objectContaining({ audience: 'internal', body: 'Looks good' })])
    const [f] = await getDb().select().from(files)
    expect(doc.files).toEqual([{ id: f!.id, name: 'brand.pdf', type: 'application/pdf', size: PDF.length, sha256: createHash('sha256').update(PDF).digest('hex'), storagePath: `${f!.storageKey.slice(0, 2)}/${f!.storageKey}`, versionId: expect.any(String) }])
    const text = JSON.stringify(doc)
    for (const leak of ['SECRET-PROJECT', 'SECRET-TASK', 'tokenHash', 'token_hash', 'password', 'agreedAmount', 'hourlyAmount', '1000.00', 'Fonts'])
      expect(text, leak).not.toContain(leak)
  })

  it('finance data is included only with the finance permission', async () => {
    const { admin, ana } = await setup()
    const withFinance = await dataExport(admin)
    expect(withFinance.costRates).toEqual([expect.objectContaining({ hourlyAmount: '30.00', userId: null })])
    expect(withFinance.directCosts).toEqual([expect.objectContaining({ amount: '40.00' })])
    expect(withFinance.budgetRevisions[0]).toMatchObject({ agreedAmount: '1000.00' })
    const without = await dataExport(ana)
    expect(without.costRates).toBeUndefined()
    expect(without.directCosts).toBeUndefined()
    expect(without.budgetRevisions[0]).not.toHaveProperty('agreedAmount')
  })

  it('a client user cannot export', async () => {
    const { ana } = await setup()
    await expectFail(dataExport({ ...ana, role: 'client' }), 403, 'forbidden')
    expect(routes.exportData.auth).toBe('any')
    expect((routes.exportData as { audience?: string }).audience ?? 'internal').toBe('internal')
  })
})

describe('stable, translated errors', () => {
  it('every error code the server can return has a Catalan message for the UI', () => {
    const root = join(__dirname, '../server')
    const walk = (d: string): string[] => readdirSync(d).flatMap(f => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]))
    const codes = new Set<string>()
    for (const f of walk(root).filter(f => f.endsWith('.ts'))) {
      for (const m of readFileSync(f, 'utf8').matchAll(/fail\(\d{3}, '([a-z_]+)'/g)) codes.add(m[1]!)
    }
    codes.add('validation_error')
    const ca = JSON.parse(readFileSync(join(__dirname, '../i18n/locales/ca.json'), 'utf8')) as { errors: Record<string, string> }
    // Server-only codes that the UI never shows (CLI / bootstrap).
    const cliOnly = new Set(['bootstrap_pending'])
    const missing = [...codes].filter(c => !ca.errors[c] && !cliOnly.has(c)).sort()
    expect(missing).toEqual([])
  })

  it('contract error lists only use codes that exist', () => {
    const ca = JSON.parse(readFileSync(join(__dirname, '../i18n/locales/ca.json'), 'utf8')) as { errors: Record<string, string> }
    const unknown = Object.entries(routes).flatMap(([n, c]) => ((c as { errors?: string[] }).errors ?? []).filter(e => !ca.errors[e]).map(e => `${n}:${e}`))
    expect(unknown).toEqual([])
  })
})
void eq

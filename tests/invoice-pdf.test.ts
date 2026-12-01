// v0.24.0 accounting-invoicing OR-5: the PDF of an invoice (behaviours 3 and 14). The server runs the Typst CLI on the
// repository template with every text in a JSON file (never in Typst source), inside a throwaway root, with only the
// repository fonts and a time limit. A draft's PDF is made on demand and never stored; an issued invoice's PDF is made
// once while issuing, stored with its hash and downloaded as is. Without Typst, 503 and nothing is issued.
// A stand-in binary (tests/fixtures/fake-typst.mjs) records the calls; with TYPST_REAL_BIN set, a real one renders.
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { files, internalMemberships, invoices, numberSeries } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
import { createBankAccount, setLogo } from '../server/services/accounting/config'
import { createInvoice, getInvoice } from '../server/services/accounting/invoices'
import { afterIssue, createCreditNote, issueInvoice } from '../server/services/accounting/issue'
import { formatDecimal, formatMoney, invoicePdf, typstVersion } from '../server/services/accounting/pdf'
import { listNumberSeries, updateNumberSeries } from '../server/services/accounting/series'
import { createTaxExemption, createTaxRate } from '../server/services/accounting/taxes'
import { saveClient } from '../server/services/clients'
import { saveLegalEntity } from '../server/services/settings'
import { expectFail, makeUser, resetDb } from './helpers'

const FAKE = process.env.TYPST_BIN!
const TEMPLATE = readFileSync(join(process.cwd(), 'server', 'pdf', 'invoice.typ'), 'utf8')
// A valid 1×1 PNG.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

beforeEach(resetDb)
afterEach(() => {
  process.env.TYPST_BIN = FAKE
  delete process.env.PDF_TIMEOUT_MS
})

/** A wrapper around the stand-in that records each call (arguments, and a copy of the root it was given). */
function recordingBinary(behaviour: 'ok' | 'fail' | 'hang' = 'ok') {
  const dir = mkdtempSync(join(tmpdir(), 'whitespring-typst-'))
  const bin = join(dir, 'typst')
  writeFileSync(bin, `#!/usr/bin/env node
const fs = require('node:fs'), path = require('node:path')
const args = process.argv.slice(2)
const n = fs.readdirSync(${JSON.stringify(dir)}).filter(f => f.startsWith('call-')).length
const rec = path.join(${JSON.stringify(dir)}, 'call-' + n)
fs.mkdirSync(rec)
fs.writeFileSync(path.join(rec, 'args.json'), JSON.stringify(args))
const root = args[args.indexOf('--root') + 1]
if (root) fs.cpSync(root, path.join(rec, 'root'), { recursive: true })
if (${JSON.stringify(behaviour)} === 'hang') setInterval(() => {}, 1000)
else if (${JSON.stringify(behaviour)} === 'fail') process.exit(1)
else require('node:child_process').execFileSync(${JSON.stringify(FAKE)}, args, { stdio: 'inherit' })
`, { mode: 0o755 })
  process.env.TYPST_BIN = bin
  const calls = () => readdirSync(dir).filter(f => f.startsWith('call-')).sort().map(c => ({
    args: JSON.parse(readFileSync(join(dir, c, 'args.json'), 'utf8')) as string[],
    file: (name: string) => readFileSync(join(dir, c, 'root', name)),
    has: (name: string) => existsSync(join(dir, c, 'root', name)),
  }))
  return { calls }
}

const fiscal = { legalName: 'Exemple Serveis SL', taxId: 'L-123456-A', addressLine1: 'Av. Meritxell 1', postalCode: 'AD500', city: 'Andorra la Vella', registryText: 'Registre de Societats 1234' }

async function world() {
  const admin = await makeUser('admin', 'Admin')
  const u = await makeUser('member', 'Mia')
  await getDb().update(internalMemberships).set({ canManageAccounting: true }).where(eq(internalMemberships.userId, u.userId))
  const accountant = await loadActor(u.userId)
  const minerva = await saveLegalEntity(admin, { name: 'Minerva', currency: 'EUR', country: 'AD', active: true, ...fiscal, accentColor: '#4D5575', footerText: 'Gràcies per la confiança.' })
  const igi = await createTaxRate(admin, minerva.id, { name: 'IGI general', percent: '4.5', isDefault: true })
  const zero = await createTaxRate(admin, minerva.id, { name: 'IGI zero', percent: '0' })
  const exempt = await createTaxExemption(admin, minerva.id, { code: 'export', label: 'Client de fora', legalText: 'Operació no subjecta a l\'IGI.' })
  const bank = await createBankAccount(admin, minerva.id, routes.createBankAccount.body.parse({ name: 'Principal', holder: 'Exemple Serveis SL', bankName: 'Andbank', iban: 'AD12 0001 2030 2003 5910 0100', bic: 'BACAADADXXX', isDefault: true }))
  const client = await saveClient(admin, { name: 'Botiga', legalName: 'Botiga Central SA', taxId: 'A-700000-B', addressLine1: 'Carrer Major 3', postalCode: 'AD700', city: 'Escaldes', country: 'AD', locale: 'ca', status: 'active' })
  const series = (await listNumberSeries(admin, minerva.id)).find(s => s.kind === 'invoice')!
  await updateNumberSeries(admin, series.id, { pattern: series.pattern, nextNumber: 400, resetYearly: false, version: series.version })
  return { admin, accountant, minerva, igi, zero, exempt, bank, client }
}
type World = Awaited<ReturnType<typeof world>>

const draft = (w: World, extra: Record<string, unknown> = {}) => createInvoice(w.accountant, routes.createInvoice.body.parse({
  clientId: w.client.id, issueDate: '2026-11-20', secondLocale: 'es', notes: 'Projecte «Nova web».',
  lines: [
    { description: 'Disseny #set text(red) #sys.exit() $x$ <b>', quantity: '10', unitPrice: '1234.5' },
    { description: 'Allotjament', quantity: '1', unitPrice: '100', taxRateId: w.zero.id },
    { description: 'Servei a l\'estranger', quantity: '1.5', unitPrice: '200', taxExemptionId: w.exempt.id },
  ],
  ...extra,
}))
const pdfFiles = () => getDb().select().from(files).where(eq(files.ownerType, 'invoice_pdf'))
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex')

describe('rendering', () => {
  it('runs Typst on the unchanged repository template, with every text only in data.json', async () => {
    const w = await world()
    const rec = recordingBinary()
    const inv = await draft(w)
    const pdf = await invoicePdf(w.accountant, inv.id)
    expect(pdf.stored).toBe(false)

    const [call] = rec.calls()
    const args = call!.args
    const root = args[args.indexOf('--root') + 1]!
    expect(args[0]).toBe('compile')
    expect(args).toContain('--ignore-system-fonts')
    expect(args).toContain('--ignore-embedded-fonts')
    expect(args[args.indexOf('--font-path') + 1]).toBe(join(process.cwd(), 'server', 'pdf', 'fonts'))
    expect(args).toContain('--creation-timestamp')
    expect(args.slice(-2)).toEqual([join(root, 'invoice.typ'), join(root, 'out.pdf')])
    // The template is the repository file, byte for byte; the user's text (with Typst markup in it) is only data.
    expect(call!.file('invoice.typ').toString()).toBe(TEMPLATE)
    expect(TEMPLATE).not.toContain('#sys.exit()')
    const data = JSON.parse(call!.file('data.json').toString())
    expect(data.lines[0].description).toBe('Disseny #set text(red) #sys.exit() $x$ <b>')
    // The throwaway root is gone once the PDF is back.
    expect(existsSync(root)).toBe(false)
  })

  it('a draft gets the watermark, is never stored, and prints labels in Catalan with the second language beside', async () => {
    const w = await world()
    const rec = recordingBinary()
    const inv = await draft(w)
    await invoicePdf(w.accountant, inv.id)
    const data = JSON.parse(rec.calls()[0]!.file('data.json').toString())
    expect(data.watermark).toBe('ESBORRANY')
    expect(data.number).toBe('Esborrany / Borrador')
    expect(data.title).toEqual({ t: 'Factura', alt: null })
    expect(data.meta[0]).toEqual({ label: { t: 'Data d\'emissió', alt: 'Fecha de emisión' }, value: '20/11/2026' })
    expect(await pdfFiles()).toHaveLength(0)
    expect((await getInvoice(w.accountant, inv.id)).pdfSha256).toBeNull()
  })

  it('prints the frozen parties, the lines, «0 %» apart from «no tax» with its legal text, the bank account and the logo', async () => {
    const w = await world()
    await setLogo(w.admin, w.minerva.id, Readable.from([PNG]), 'logo.png')
    const rec = recordingBinary()
    const inv = await draft(w)
    const issued = await issueInvoice(w.accountant, inv.id, { version: inv.version })
    const call = rec.calls()[0]!
    expect(call.has('logo.png')).toBe(true)
    const data = JSON.parse(call.file('data.json').toString())
    expect(data.number).toBe(issued.number)
    expect(data.watermark).toBeNull()
    expect(data.logo).toBe('logo.png')
    expect(data.accent).toBe('#4D5575')
    expect(data.issuer).toEqual({ name: 'Exemple Serveis SL', lines: ['Id. fiscal L-123456-A', 'Av. Meritxell 1', 'AD500 Andorra la Vella', 'Andorra'] })
    expect(data.client.name).toBe('Botiga Central SA')
    expect(data.registry).toBe('Registre de Societats 1234')
    expect(data.footer).toBe('Gràcies per la confiança.')
    expect(data.lines.map((l: { quantity: string, price: string, tax: string, taxRef: number | null, amount: string }) => [l.quantity, l.price, l.tax, l.taxRef, l.amount])).toEqual([
      ['10', '1.234,50 €', '4,5 %', null, '12.345,00 €'],
      ['1', '100,00 €', '0 %', null, '100,00 €'],
      ['1,5', '200,00 €', 'Sense impost', 1, '300,00 €'],
    ])
    expect(data.taxGroups.map((g: { name: string, ref: number | null, amount: string }) => [g.name, g.ref, g.amount])).toEqual([
      ['IGI general 4,5 %', null, '555,53 €'], ['IGI zero 0 %', null, '0,00 €'], ['Sense impost', 1, '—'],
    ])
    expect(data.exemptions).toEqual([{ ref: 1, label: 'Client de fora', legalText: 'Operació no subjecta a l\'IGI.' }])
    expect(data.totals.at(-1)).toEqual({ label: { t: 'Total', alt: null }, value: '13.300,53 €', strong: true })
    expect(data.bank.map((r: { value: string }) => r.value)).toEqual(['Exemple Serveis SL', 'Andbank', 'AD12 0001 2030 2003 5910 0100', 'BACAADADXXX'])
    expect(data.notes).toBe('Projecte «Nova web».')
  })

  it('a credit note says which invoice it corrects and why', async () => {
    const w = await world()
    const inv = await draft(w)
    const issued = await issueInvoice(w.accountant, inv.id, { version: inv.version })
    const cn = await createCreditNote(w.accountant, issued.id, { reason: 'Preu equivocat', full: true })
    const rec = recordingBinary()
    await invoicePdf(w.accountant, cn.id)
    const data = JSON.parse(rec.calls()[0]!.file('data.json').toString())
    expect(data.title).toEqual({ t: 'Factura rectificativa', alt: null })
    expect(data.rectifies).toMatchObject({ value: `${issued.number} · 20/11/2026`, reason: 'Preu equivocat' })
  })

  it('formats amounts in Catalan style from the decimal string', () => {
    expect(formatMoney('1234567.5', 'EUR')).toBe('1.234.567,50 €')
    expect(formatMoney('-0.05', 'USD')).toBe('−0,05 $')
    expect(formatMoney('12', 'CHF')).toBe('12,00 CHF')
    expect(formatDecimal('1.500')).toBe('1,5')
    expect(formatDecimal('1000.000')).toBe('1.000')
  })
})

describe('issued PDF', () => {
  it('is generated once while issuing, stored with its hash, and every download returns those bytes', async () => {
    const w = await world()
    const rec = recordingBinary()
    const inv = await draft(w)
    const issued = await issueInvoice(w.accountant, inv.id, { version: inv.version })
    const stored = await pdfFiles()
    expect(stored).toHaveLength(1)
    expect(stored[0]!.ownerId).toBe(issued.id)
    expect(issued.pdfSha256).toBe(stored[0]!.sha256)

    const first = await invoicePdf(w.accountant, issued.id)
    const second = await invoicePdf(w.accountant, issued.id)
    if (!first.stored || !second.stored) throw new Error('expected the stored file')
    expect(first.name).toBe(`${issued.number}.pdf`)
    expect(sha(readFileSync(first.path))).toBe(issued.pdfSha256)
    expect(second.path).toBe(first.path)
    // Downloading never renders again.
    expect(rec.calls()).toHaveLength(1)
  })

  it('without the binary, issuing fails with 503 and leaves the draft and the series untouched', async () => {
    const w = await world()
    const inv = await draft(w)
    process.env.TYPST_BIN = join(tmpdir(), 'no-such-typst')
    await expectFail(invoicePdf(w.accountant, inv.id), 503, 'pdf_unavailable')
    await expectFail(issueInvoice(w.accountant, inv.id, { version: inv.version }), 503, 'pdf_unavailable')
    const [row] = await getDb().select().from(invoices).where(eq(invoices.id, inv.id))
    expect(row).toMatchObject({ status: 'draft', number: null, pdfFileId: null })
    const [series] = await getDb().select().from(numberSeries).where(eq(numberSeries.kind, 'invoice'))
    expect(series).toMatchObject({ nextNumber: 400, issuedCount: 0 })
    expect(await pdfFiles()).toHaveLength(0)

    // With the binary back, the same draft takes the number nobody used.
    process.env.TYPST_BIN = FAKE
    expect((await issueInvoice(w.accountant, inv.id, { version: inv.version })).number).toMatch(/0400$/)
  })

  it('if a later step of the issue fails, nothing is issued and the PDF\'s bytes are removed from disk', async () => {
    const w = await world()
    const inv = await draft(w)
    const before = walk(process.env.FILES_DIR!).length
    afterIssue.push(async () => { throw new Error('later step failed') })
    try {
      await expect(issueInvoice(w.accountant, inv.id, { version: inv.version })).rejects.toThrow('later step failed')
    }
    finally { afterIssue.length = 0 }
    expect(walk(process.env.FILES_DIR!)).toHaveLength(before)
    expect(await pdfFiles()).toHaveLength(0)
    expect((await getInvoice(w.accountant, inv.id)).status).toBe('draft')
  })
})

describe('the binary', () => {
  it('is killed at the time limit and the throwaway root is removed', async () => {
    const w = await world()
    const inv = await draft(w)
    const rec = recordingBinary('hang')
    process.env.PDF_TIMEOUT_MS = '2000'
    const started = Date.now()
    await expectFail(invoicePdf(w.accountant, inv.id), 500, 'pdf_failed')
    expect(Date.now() - started).toBeLessThan(8_000)
    const [call] = rec.calls()
    expect(existsSync(call!.args[call!.args.indexOf('--root') + 1]!)).toBe(false)
  })

  it('tries PDF/A + PDF/UA first and, if Typst refuses, plain tagged PDF; failing both is 500 pdf_failed', async () => {
    const w = await world()
    const inv = await draft(w)
    const rec = recordingBinary('fail')
    await expectFail(invoicePdf(w.accountant, inv.id), 500, 'pdf_failed')
    const calls = rec.calls()
    expect(calls).toHaveLength(2)
    expect(calls[0]!.args[calls[0]!.args.indexOf('--pdf-standard') + 1]).toBe('a-3a,ua-1')
    expect(calls[1]!.args).not.toContain('--pdf-standard')
  })

  it('GET /integrations reports whether Typst is there, with its version', async () => {
    expect(await typstVersion()).toBe('0.15.1')
    process.env.TYPST_BIN = join(tmpdir(), 'no-such-typst')
    expect(await typstVersion()).toBeNull()
  })

  it('only someone with the accounting flag gets the PDF', async () => {
    const w = await world()
    const inv = await draft(w)
    const finance = await makeUser('member', 'Fina')
    await expectFail(invoicePdf(finance, inv.id), 403, 'accounting_forbidden')
  })
})

describe.runIf(process.env.TYPST_REAL_BIN)('with the real Typst', () => {
  it('renders a multi-page issued invoice with the logo, PDF/A metadata and the number', async () => {
    process.env.TYPST_BIN = process.env.TYPST_REAL_BIN
    const w = await world()
    await setLogo(w.admin, w.minerva.id, Readable.from([PNG]), 'logo.png')
    const lines = Array.from({ length: 45 }, (_, i) => ({ description: `Línia ${i + 1}: anàlisi, disseny i € amb accents`, quantity: '1', unitPrice: '10', ...(i % 5 === 4 ? { taxExemptionId: w.exempt.id } : {}) }))
    const inv = await draft(w, { lines, discount: { kind: 'percent', value: '5' } })
    const issued = await issueInvoice(w.accountant, inv.id, { version: inv.version })
    const pdf = await invoicePdf(w.accountant, issued.id)
    if (!pdf.stored) throw new Error('expected the stored file')
    const bytes = readFileSync(pdf.path)
    expect(bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-')
    const text = bytes.toString('latin1')
    expect(text).toContain(issued.number!)
    expect(text).toMatch(/pdfaid:part/)
    expect((text.match(/\/Type\s*\/Page\b/g) ?? []).length).toBeGreaterThan(1)
  }, 60_000)

  it('still renders, as plain tagged PDF, when a character is not in the font', async () => {
    process.env.TYPST_BIN = process.env.TYPST_REAL_BIN
    const w = await world()
    const inv = await draft(w, { lines: [{ description: 'Festa 🎉 漢字', quantity: '1', unitPrice: '10' }] })
    const pdf = await invoicePdf(w.accountant, inv.id)
    if (pdf.stored) throw new Error('expected a draft')
    expect(pdf.bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-')
  }, 60_000)
})

function walk(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]))
}

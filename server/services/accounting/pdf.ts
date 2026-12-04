// PDF of invoices and credit notes (accounting-invoicing OR-5, accounting 09; quotes reuse it in OR-8). The server
// builds a JSON with everything already decided — translated labels (`pdf.*`, Catalan plus the optional second
// language), amounts and dates formatted in Catalan style — and runs the Typst CLI (`TYPST_BIN`, default `typst`) on
// the repository template in a throwaway directory: `--root` there, only the repository fonts, a fixed creation date,
// a time limit. No user text ever becomes Typst source: the template reads it from `data.json` as strings.
//
// A draft's PDF is generated on demand with a «draft» watermark and never stored. An issued document's PDF is generated
// once, inside the issuing transaction (`issue.ts`), and stored in `files` with its SHA-256: it is the legal copy, so
// downloading it again always returns the same bytes. Without the binary, 503 `pdf_unavailable` (issuing fails too and
// the number is not used).
import { spawn } from 'node:child_process'
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { and, eq, inArray } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../../database'
import { bankAccounts, clientAccounts, files, invoices, legalEntities, taxExemptions, type PartySnapshot } from '../../database/schema'
import ca from '../../../i18n/locales/ca.json'
import es from '../../pdf/i18n/es.json'
import en from '../../pdf/i18n/en.json'
import type { Actor } from '../access/actor'
import { fail, notFound } from '../errors'
import { discard, filePath, storeFile } from '../files'
import { requireAccounting } from './access'
import { customerOf, discountOf, documentView, issuerOf, resolvedOf, totalsOf, type ResolvedLine } from './documents'
import { findInvoice, linesOf } from './invoices'

// ---- the binary

export const typstBin = () => process.env.TYPST_BIN || 'typst'
/** Template and fonts: the repository's `server/pdf` (copied to the image; `PDF_ASSETS_DIR` points elsewhere). */
export const pdfAssetsDir = () => process.env.PDF_ASSETS_DIR || join(process.cwd(), 'server', 'pdf')
const timeoutMs = () => Number(process.env.PDF_TIMEOUT_MS) || 20_000
/** PDF/A-3a (archival, accessible; allows attaching an e-invoice XML later) and PDF/UA-1, enforced by Typst. */
const PDF_STANDARD = 'a-3a,ua-1'
const MAX_PARALLEL = 2

// Typst sees only what we pass: no inherited TYPST_* variables (root, font paths, package paths).
const childEnv = () => ({ PATH: process.env.PATH ?? '/usr/local/bin:/usr/bin:/bin' })

const unavailable = (): never => fail(503, 'pdf_unavailable')
const missingBinary = (err: unknown) => ['ENOENT', 'EACCES', 'ENOTDIR'].includes((err as { code?: string }).code ?? '')

/** The Typst version on this installation (`0.15.1`), or null when the binary is not there. For GET /integrations. */
export async function typstVersion(): Promise<string | null> {
  return new Promise((resolve) => {
    let out = ''
    const child = spawn(typstBin(), ['--version'], { env: childEnv(), stdio: ['ignore', 'pipe', 'ignore'] })
    const timer = setTimeout(() => child.kill('SIGKILL'), 5_000)
    child.stdout.on('data', (c: Buffer) => { out += c.toString() })
    child.on('error', () => { clearTimeout(timer); resolve(null) })
    child.on('close', (code) => {
      clearTimeout(timer)
      resolve(code === 0 ? /typst\s+(\S+)/.exec(out)?.[1] ?? null : null)
    })
  })
}

// At most MAX_PARALLEL compilations at once; a finishing one hands its slot straight to the next in line.
let running = 0
const waiting: (() => void)[] = []
async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= MAX_PARALLEL) await new Promise<void>(r => waiting.push(r))
  else running++
  try { return await fn() }
  finally {
    const next = waiting.shift()
    if (next) next()
    else running--
  }
}

interface Exit { code: number | null, signal: string | null, timedOut: boolean }

function run(root: string, createdAt: Date, standard: string | null, deadline: number): Promise<Exit> {
  const args = [
    'compile', '--root', root, '--font-path', join(pdfAssetsDir(), 'fonts'), '--ignore-system-fonts', '--ignore-embedded-fonts',
    '--creation-timestamp', String(Math.floor(createdAt.getTime() / 1000)), ...(standard ? ['--pdf-standard', standard] : []),
    '--diagnostic-format', 'short', join(root, 'invoice.typ'), join(root, 'out.pdf'),
  ]
  return new Promise<Exit>((resolve, reject) => {
    const child = spawn(typstBin(), args, { cwd: root, env: childEnv(), stdio: ['ignore', 'ignore', 'pipe'] })
    let timedOut = false
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL') }, Math.max(0, deadline - Date.now()))
    child.stderr.resume()
    child.on('error', (err) => { clearTimeout(timer); reject(err) })
    child.on('close', (code, signal) => { clearTimeout(timer); resolve({ code, signal, timedOut }) })
  }).catch((err: unknown) => (missingBinary(err) ? unavailable() : Promise.reject(err)))
}

/**
 * `typst compile` on `root/invoice.typ` → `root/out.pdf`, killed when the time limit (for both attempts) runs out.
 * First with PDF/A-3a + PDF/UA-1; Typst refuses those when a character is not in the font (an emoji, CJK…), and then
 * the document is compiled again as plain tagged PDF rather than not issued. Diagnostics quote document text, so only
 * the exit status is logged.
 */
async function compile(root: string, createdAt: Date): Promise<Buffer> {
  const deadline = Date.now() + timeoutMs()
  let exit = await run(root, createdAt, PDF_STANDARD, deadline)
  if (exit.code !== 0 && !exit.timedOut) exit = await run(root, createdAt, null, deadline)
  if (exit.code !== 0) {
    console.error(`[pdf] typst failed: ${exit.timedOut ? 'timeout' : `exit ${exit.code ?? exit.signal}`}`)
    fail(500, 'pdf_failed')
  }
  const pdf = await readFile(join(root, 'out.pdf')).catch(() => fail(500, 'pdf_failed'))
  if (pdf.subarray(0, 5).toString('latin1') !== '%PDF-') fail(500, 'pdf_failed')
  return pdf
}

/** Render the template with `data` (and the logo, if any) in a fresh directory that is always removed. */
export async function renderPdf(data: PdfData, logo: { path: string, ext: 'png' | 'jpg' } | null, createdAt: Date): Promise<Buffer> {
  return slot(async () => {
    const root = await mkdtemp(join(tmpdir(), 'whitespring-pdf-'))
    try {
      await copyFile(join(pdfAssetsDir(), 'invoice.typ'), join(root, 'invoice.typ'))
      const logoName = logo ? `logo.${logo.ext}` : null
      if (logo) await copyFile(logo.path, join(root, logoName!))
      await writeFile(join(root, 'data.json'), JSON.stringify({ ...data, logo: logoName }))
      return await compile(root, createdAt)
    }
    finally {
      await rm(root, { recursive: true, force: true })
    }
  })
}

// ---- labels and formatting (Catalan, with the optional second language beside)

type Locale = 'ca' | 'es' | 'en'
type Dict = typeof ca.pdf
const dicts: Record<Locale, Dict> = { ca: ca.pdf, es: es.pdf, en: en.pdf }
type Key = Exclude<keyof Dict, 'units'>
export interface Label { t: string, alt: string | null }

const NBSP = ' '
const SYMBOLS: Record<string, string> = { EUR: '€', USD: '$', GBP: '£' }

function group(int: string) {
  return int.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

/** `'-1234.5'` → `'-1.234,50 €'`: from the decimal string, never through a float. */
export function formatMoney(amount: string, currency: string) {
  const m = /^(-)?(\d+)(?:\.(\d+))?$/.exec(amount)
  if (!m) return amount
  return `${m[1] ? '−' : ''}${group(m[2]!)},${(m[3] ?? '').padEnd(2, '0').slice(0, 2)}${NBSP}${SYMBOLS[currency] ?? currency}`
}

/** `'1.500'` → `'1,5'`; `'10.000'` → `'10'`. */
export function formatDecimal(value: string) {
  const m = /^(-)?(\d+)(?:\.(\d+))?$/.exec(value)
  if (!m) return value
  const frac = (m[3] ?? '').replace(/0+$/, '')
  return `${m[1] ? '−' : ''}${group(m[2]!)}${frac ? `,${frac}` : ''}`
}

const formatPercent = (value: string) => `${formatDecimal(value)}${NBSP}%`
/** `2026-11-20` → `20/11/2026`. */
export const formatDate = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`
const formatIban = (iban: string) => iban.replace(/(.{4})(?=.)/g, `$1${NBSP}`)
const countryName = (code: string | null) => {
  if (!code) return null
  try { return new Intl.DisplayNames(['ca'], { type: 'region' }).of(code) ?? code }
  catch { return code }
}

// ---- the data the template reads

export interface PdfRow { label: Label, value: string }
export interface PdfData {
  kind: DocumentKind
  lang: 'ca'
  documentTitle: string
  title: Label
  number: string
  watermark: string | null
  accent: string
  logo?: string | null
  logoAlt: string
  issuer: { name: string, lines: string[] }
  client: { name: string, lines: string[] }
  meta: PdfRow[]
  rectifies: { label: Label, value: string, reasonLabel: Label, reason: string } | null
  labels: Record<'client' | 'description' | 'quantity' | 'unit' | 'price' | 'discount' | 'tax' | 'amount' | 'taxSummary' | 'taxName' | 'base' | 'taxAmount' | 'bank' | 'notes', Label>
  showDiscount: boolean
  /** `unit`: what the price is for («hora»), printed under it; null for a plain unit. */
  lines: { description: string, quantity: string, unit: string | null, price: string, discount: string, tax: string, taxRef: number | null, amount: string }[]
  taxGroups: { name: string, ref: number | null, base: string, amount: string }[]
  exemptions: { ref: number, label: string, legalText: string }[]
  totals: (PdfRow & { strong: boolean })[]
  bank: PdfRow[] | null
  notes: string | null
  footer: string | null
  registry: string | null
  pageOf: Label
}

export type DocumentKind = 'invoice' | 'credit_note' | 'quote'
type View = Awaited<ReturnType<typeof documentView>>

/** Everything a document's PDF shows, already resolved by the caller (invoice here; quotes in OR-8). */
export interface PdfSource {
  kind: DocumentKind
  draft: boolean
  number: string | null
  secondLocale: 'es' | 'en' | null
  currency: string
  issuer: PartySnapshot
  customer: PartySnapshot
  entity: { accentColor: string | null, footerText: string | null }
  dates: { issueDate: string | null, operationDate: string | null, dueDate: string | null, validUntil?: string | null }
  rectifies: { number: string | null, issueDate: string | null, reason: string } | null
  discount: { kind: 'percent' | 'amount', value: string } | null
  view: View
  exemptions: Map<string, { label: string, legalText: string }>
  bank: { holder: string | null, bankName: string | null, iban: string, bic: string | null } | null
  notes: string | null
}

const DEFAULT_ACCENT = '#342f2b'

export function buildPdfData(src: PdfSource): PdfData {
  const second = src.secondLocale
  const word = (key: Key, l: Locale = 'ca') => dicts[l][key]
  const label = (key: Key): Label => ({ t: word(key), alt: second && dicts[second][key] !== word(key) ? dicts[second][key] : null })
  const both = (key: Key) => (second && dicts[second][key] !== word(key) ? `${word(key)} / ${dicts[second][key]}` : word(key))
  // Under the price, in the main language only: the column's label already carries the second one.
  const unit = (u: ResolvedLine['unit']) => (u === 'unit' ? null : dicts.ca.units[u])
  const money = (v: string | null) => (v === null ? '—' : formatMoney(v, src.currency))

  const partyOf = (p: PartySnapshot) => ({
    name: p.legalName ?? p.name,
    lines: [
      p.taxId ? `${word('taxId')} ${p.taxId}` : null,
      p.addressLine1, p.addressLine2,
      [p.postalCode, p.city].filter(Boolean).join(' ') || null,
      p.region, countryName(p.country),
    ].filter((v): v is string => !!v),
  })

  // «No tax» groups get a reference number, printed next to the line's tax and before the legal text.
  const refs = new Map<string, number>()
  for (const g of src.view.taxGroups) if (g.kind === 'exempt') refs.set(g.taxExemptionId!, refs.size + 1)

  const meta: PdfRow[] = []
  if (src.dates.issueDate) meta.push({ label: label('issueDate'), value: formatDate(src.dates.issueDate) })
  if (src.dates.operationDate && src.dates.operationDate !== src.dates.issueDate) meta.push({ label: label('operationDate'), value: formatDate(src.dates.operationDate) })
  if (src.dates.dueDate) meta.push({ label: label('dueDate'), value: formatDate(src.dates.dueDate) })
  if (src.dates.validUntil) meta.push({ label: label('validUntil'), value: formatDate(src.dates.validUntil) })

  const v = src.view
  const rateName = (g: View['taxGroups'][number]) => [g.name, g.percent !== null ? formatPercent(g.percent) : null].filter(Boolean).join(' ')
  const totals: PdfData['totals'] = []
  if (v.discountAmount !== '0.00') {
    totals.push({ label: label('subtotal'), value: money(v.subtotal), strong: false })
    const pct = src.discount?.kind === 'percent' ? ` (${formatPercent(src.discount.value)})` : ''
    const disc = label('globalDiscount')
    totals.push({ label: { t: disc.t + pct, alt: disc.alt && disc.alt + pct }, value: money(negate(v.discountAmount)), strong: false })
  }
  totals.push({ label: label('net'), value: money(v.netTotal), strong: false })
  // One row for the taxes: the summary beside the totals already gives each rate's base and amount.
  if (v.taxGroups.some(g => g.kind === 'rate')) totals.push({ label: label('taxes'), value: money(v.taxTotal), strong: false })
  totals.push({ label: label('total'), value: money(v.total), strong: true })

  const title = label(src.kind)
  const number = src.number ?? both('draft')
  const issuer = partyOf(src.issuer)
  return {
    kind: src.kind,
    lang: 'ca',
    documentTitle: `${title.t} ${number}`,
    title,
    number,
    watermark: src.draft ? word('watermark') : null,
    accent: src.entity.accentColor && /^#[0-9a-fA-F]{6}$/.test(src.entity.accentColor) ? src.entity.accentColor : DEFAULT_ACCENT,
    logoAlt: word('logoAlt').replace('{name}', issuer.name),
    issuer,
    client: partyOf(src.customer),
    meta,
    rectifies: src.rectifies && {
      label: label('rectifies'),
      value: [src.rectifies.number, src.rectifies.issueDate ? formatDate(src.rectifies.issueDate) : null].filter(Boolean).join(' · '),
      reasonLabel: label('reason'),
      reason: src.rectifies.reason,
    },
    labels: {
      client: label('client'), description: label('description'), quantity: label('quantity'), unit: label('unit'), price: label('price'),
      discount: label('discount'), tax: label('tax'), amount: label('amount'), taxSummary: label('taxSummary'), taxName: label('taxName'),
      base: label('base'), taxAmount: label('taxAmount'), bank: label('bank'), notes: label('notes'),
    },
    showDiscount: v.lines.some(l => l.discountPercent !== null),
    lines: v.lines.map(l => ({
      description: l.description,
      quantity: formatDecimal(l.quantity),
      unit: unit(l.unit),
      price: money(l.unitPrice),
      discount: l.discountPercent ? formatPercent(l.discountPercent) : '',
      tax: l.taxRateId ? formatPercent(l.taxPercent!) : l.taxExemptionId ? word('noTax') : '—',
      taxRef: l.taxExemptionId ? refs.get(l.taxExemptionId) ?? null : null,
      amount: money(l.net),
    })),
    taxGroups: v.taxGroups.map(g => ({
      name: g.kind === 'rate' ? rateName(g) : g.kind === 'exempt' ? word('noTax') : word('missingTax'),
      ref: g.kind === 'exempt' ? refs.get(g.taxExemptionId!) ?? null : null,
      base: money(g.base),
      amount: g.kind === 'rate' ? money(g.tax) : '—',
    })),
    exemptions: [...refs].map(([exemptionId, ref]) => ({ ref, label: src.exemptions.get(exemptionId)?.label ?? '', legalText: src.exemptions.get(exemptionId)?.legalText ?? '' })),
    totals,
    bank: src.bank && [
      ...(src.bank.holder ? [{ label: label('holder'), value: src.bank.holder }] : []),
      ...(src.bank.bankName ? [{ label: label('bankName'), value: src.bank.bankName }] : []),
      { label: label('iban'), value: formatIban(src.bank.iban) },
      ...(src.bank.bic ? [{ label: label('bic'), value: src.bank.bic }] : []),
    ],
    notes: src.notes?.trim() || null,
    footer: src.entity.footerText?.trim() || null,
    registry: src.issuer.registryText?.trim() || null,
    pageOf: label('pageOf'),
  }
}

const negate = (amount: string) => (amount.startsWith('-') ? amount.slice(1) : `-${amount}`)

// ---- documents: rendering, the stored copy and its download

type Invoice = typeof invoices.$inferSelect
type DocumentRow = Pick<Invoice, 'legalEntityId' | 'clientId' | 'currency' | 'issueDate' | 'secondLocale' | 'bankAccountId' | 'notes' | 'discountKind' | 'discountValue'> & { status: string }

/** The company's logo file for the template (PNG or JPEG), or null. */
async function logoFor(db: DbOrTx, entity: { logoFileId: string | null }): Promise<{ path: string, ext: 'png' | 'jpg' } | null> {
  if (!entity.logoFileId) return null
  const [f] = await db.select().from(files).where(and(eq(files.id, entity.logoFileId), eq(files.ownerType, 'legal_entity_logo')))
  return f && (f.mimeType === 'image/png' || f.mimeType === 'image/jpeg') ? { path: filePath(f.storageKey), ext: f.mimeType === 'image/png' ? 'png' : 'jpg' } : null
}

/** The «no tax» reasons the lines use, with the legal text the PDF prints. */
async function exemptionsOf(db: DbOrTx, lines: { taxExemptionId: string | null }[]) {
  const ids = [...new Set(lines.map(l => l.taxExemptionId).filter((x): x is string => !!x))]
  const rows = ids.length ? await db.select().from(taxExemptions).where(inArray(taxExemptions.id, ids)) : []
  return new Map(rows.map(e => [e.id, { label: e.label, legalText: e.legalText }]))
}

/** The bank account printed on a document, or null (also when it is no longer a bank: a draft's account turned into cash). */
async function bankFor(db: DbOrTx, bankAccountId: string | null) {
  const [bank] = bankAccountId ? await db.select().from(bankAccounts).where(eq(bankAccounts.id, bankAccountId)) : []
  return bank?.kind === 'bank' && bank.iban ? { holder: bank.holder, bankName: bank.bankName, iban: bank.iban, bic: bank.bic } : null
}

/**
 * Render an invoice, credit note or quote as it is now. The parties are the frozen ones when given (an issued invoice),
 * else the live data of its company and client (drafts, and quotes, which are never frozen).
 */
export async function renderDocument(
  db: DbOrTx, doc: DocumentRow, lines: ResolvedLine[],
  src: Pick<PdfSource, 'kind' | 'number' | 'dates' | 'rectifies'> & { issuer?: PartySnapshot | null, customer?: PartySnapshot | null },
) {
  const [entity] = await db.select().from(legalEntities).where(eq(legalEntities.id, doc.legalEntityId))
  const [client] = await db.select().from(clientAccounts).where(eq(clientAccounts.id, doc.clientId))
  const discount = discountOf(doc.discountKind, doc.discountValue)
  const draft = doc.status === 'draft'
  const data = buildPdfData({
    ...src, draft, secondLocale: doc.secondLocale, currency: doc.currency,
    issuer: src.issuer ?? issuerOf(entity!), customer: src.customer ?? customerOf(client!),
    entity: { accentColor: entity!.accentColor, footerText: entity!.footerText },
    discount, view: await documentView(db, lines, totalsOf(lines, discount)),
    exemptions: await exemptionsOf(db, lines), bank: await bankFor(db, doc.bankAccountId), notes: doc.notes,
  })
  // Out of draft: the document date (UTC midnight) as creation date, so the file says when the document is from.
  const createdAt = !draft && doc.issueDate ? new Date(`${doc.issueDate}T00:00:00Z`) : new Date()
  return renderPdf(data, await logoFor(db, entity!), createdAt)
}

export type DocumentPdf = { stored: true, path: string, name: string, type: string, size: number } | { stored: false, bytes: Buffer, name: string }

/**
 * The PDF of one kind of document. A draft's is rendered on demand (with the watermark) and never stored. Out of draft,
 * the copy stored in `files` (with its SHA-256) is the one downloaded, attached and opened by signed links: always the
 * same bytes. A document out of draft without one (it predates PDFs) gets it stored on first use.
 */
export function documentPdfs<D extends { id: string, status: string, pdfFileId: string | null }>(kind: {
  ownerType: 'invoice_pdf' | 'quote_pdf'
  find: (db: DbOrTx, id: string, lock?: boolean) => Promise<D | undefined>
  render: (db: DbOrTx, doc: D) => Promise<Buffer>
  fileName: (doc: D) => string
  /** Point the document to its stored PDF. */
  attach: (tx: DbOrTx, id: string, fileId: string) => Promise<unknown>
}) {
  const load = async (db: DbOrTx, id: string, lock = false) => (await kind.find(db, id, lock)) ?? notFound()

  /** Render and store the PDF inside the caller's transaction; returns the storage key, for the caller to remove on rollback. */
  async function store(tx: DbOrTx, actor: Actor, id: string): Promise<string> {
    const doc = await load(tx, id)
    const bytes = await kind.render(tx, doc)
    // Our own output: no antivirus round trip (issuing must not depend on clamd).
    const stored = await storeFile(bytes, kind.fileName(doc), { scan: false })
    try {
      const [f] = await tx.insert(files).values({ ...stored, ownerType: kind.ownerType, ownerId: doc.id, createdBy: actor.userId }).returning({ id: files.id })
      await kind.attach(tx, doc.id, f!.id)
    }
    catch (err) {
      await discard(stored.storageKey)
      throw err
    }
    return stored.storageKey
  }

  /** GET …/pdf: a draft rendered now; otherwise the stored copy. */
  async function get(actor: Actor, id: string): Promise<DocumentPdf> {
    requireAccounting(actor)
    const db = getDb()
    let doc = await load(db, id)
    if (doc.status === 'draft') return { stored: false, bytes: await kind.render(db, doc), name: kind.fileName(doc) }
    if (!doc.pdfFileId) {
      const created: string[] = []
      try {
        await db.transaction(async (tx) => {
          const cur = await load(tx, id, true)
          if (!cur.pdfFileId) created.push(await store(tx, actor, id))
        })
      }
      catch (err) {
        await Promise.all(created.map(discard))
        throw err
      }
      doc = await load(db, id)
    }
    const f = await storedFile(db, doc.pdfFileId!)
    if (!f) notFound()
    return { stored: true, path: filePath(f!.storageKey), name: kind.fileName(doc), type: f!.mimeType, size: f!.sizeBytes }
  }

  /** The stored PDF a signed link opens; null for a draft or a document without one. */
  async function shared(db: DbOrTx, id: string) {
    const doc = await kind.find(db, id)
    const f = doc && doc.status !== 'draft' && doc.pdfFileId ? await storedFile(db, doc.pdfFileId) : undefined
    return f ? { path: filePath(f.storageKey), name: kind.fileName(doc!) } : null
  }

  const storedFile = async (db: DbOrTx, fileId: string) =>
    (await db.select().from(files).where(and(eq(files.id, fileId), eq(files.ownerType, kind.ownerType))))[0]

  return { load, store, get, shared }
}

// ---- invoices and credit notes

/** `F-2026-0400.pdf`, or `esborrany-<id>.pdf` for a draft: the download, the attachment and the signed link use it. */
export const pdfFileName = (inv: Invoice) => (inv.number ? `${inv.number.replace(/[^\w.-]+/g, '_')}.pdf` : `esborrany-${inv.id.slice(0, 8)}.pdf`)

/** An issued invoice prints its frozen parties; a draft, the live ones. */
async function renderInvoice(db: DbOrTx, inv: Invoice) {
  let rectifies: PdfSource['rectifies'] = null
  if (inv.rectifiesInvoiceId) {
    const [o] = await db.select({ number: invoices.number, issueDate: invoices.issueDate }).from(invoices).where(eq(invoices.id, inv.rectifiesInvoiceId))
    rectifies = { number: o?.number ?? null, issueDate: o?.issueDate ?? null, reason: inv.rectifyReason ?? '' }
  }
  return renderDocument(db, inv, (await linesOf(db, inv.id)).map(resolvedOf), {
    kind: inv.kind, number: inv.number, issuer: inv.issuerSnapshot, customer: inv.clientSnapshot, rectifies,
    dates: { issueDate: inv.issueDate, operationDate: inv.operationDate, dueDate: inv.kind === 'invoice' ? inv.dueDate : null },
  })
}

export const invoicePdfs = documentPdfs<Invoice>({
  ownerType: 'invoice_pdf',
  find: findInvoice,
  render: renderInvoice,
  fileName: pdfFileName,
  attach: (tx, id, fileId) => tx.update(invoices).set({ pdfFileId: fileId }).where(eq(invoices.id, id)),
})

/**
 * The legal copy of an issued invoice, stored inside the issuing transaction (or on the first download of an invoice
 * issued before PDFs existed), pointed to by `invoices.pdf_file_id`.
 */
export const storeInvoicePdf = invoicePdfs.store
/** GET /invoices/{id}/pdf. Issued or cancelled: the stored legal copy. Draft: generated now, with the watermark. */
export const invoicePdf = invoicePdfs.get

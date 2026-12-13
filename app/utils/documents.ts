// Invoice and quote documents in the UI (accounting-invoicing OR-3): the shapes the API returns and the editor's local
// lines. Nothing here computes an amount: totals always come from the server (POST /accounting/calculate).

export const DOCUMENT_UNITS = ['hour', 'day', 'month', 'unit'] as const
export type DocumentUnit = typeof DOCUMENT_UNITS[number]

export interface DocumentLine {
  id: string | null, catalogItemId: string | null, description: string, quantity: string, unit: DocumentUnit, unitPrice: string,
  discountPercent: string | null, taxRateId: string | null, taxPercent: string | null, taxExemptionId: string | null,
  amount: string, net: string, base: string, tax: string | null
}
export interface TaxGroup { kind: 'rate' | 'exempt' | 'missing', taxRateId: string | null, taxExemptionId: string | null, name: string | null, percent: string | null, base: string, tax: string | null }
export interface DocumentTotals {
  lines: DocumentLine[], taxGroups: TaxGroup[], subtotal: string, discountAmount: string, netTotal: string, taxTotal: string | null, total: string | null, complete: boolean
}
/** What the editor (`DocumentEditor`) needs of a saved invoice or quote. */
export interface EditableDocument extends DocumentTotals {
  id: string, version: number, legalEntity: { id: string, name: string }, client: { id: string, name: string },
  currency: string, issueDate: string | null, operationDate?: string | null, dueDate?: string | null, validUntil?: string | null,
  discount: { kind: 'percent' | 'amount', value: string } | null, notes: string | null, secondLocale: 'es' | 'en' | null, bankAccountId: string | null
}
export interface InvoiceDocument extends DocumentTotals {
  id: string, kind: 'invoice' | 'credit_note', status: 'draft' | 'issued' | 'cancelled', version: number,
  legalEntity: { id: string, name: string }, client: { id: string, name: string, legalName: string | null, taxId: string | null, country: string | null },
  currency: string, issueDate: string | null, operationDate: string | null, dueDate: string | null,
  discount: { kind: 'percent' | 'amount', value: string } | null, notes: string | null, secondLocale: 'es' | 'en' | null, bankAccountId: string | null
  // Issuing and credit notes (OR-4)
  number: string | null, issuedAt: string | null, issuedBy: string | null, issuer: PartySnapshot | null, customer: PartySnapshot | null,
  rectifies: InvoiceRef | null, rectifyReason: string | null, creditNotes: InvoiceRef[], creditedTotal: string | null, remainingTotal: string | null,
  warnings: 'original_older_than_3_years'[]
  /** Only in a credit note's issue preview: what it leaves of the invoice it corrects (computed by the server). */
  rectifiesAfter?: { remainingBefore: string, remainingAfter: string, cancels: boolean } | null
  // Payments (OR-6), derived by the server when reading
  paidTotal: string | null, pendingTotal: string | null, paymentStatus: PaymentStatus | null, overdue: boolean
  // Sending (OR-7): the last time it was mailed or marked as sent
  sentAt: string | null, sentTo: string[] | null, sentVia: 'email' | 'manual' | null
  // The PDF stored when it was issued (OR-5): downloadable without Typst
  pdfSha256: string | null
  // Made from a quote (OR-8)
  quote: { id: string, number: string | null, milestoneId: string | null } | null
  recurringInvoiceId: string | null
  monthClose: { id: string, month: string } | null
}
export type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'rejected'
export interface QuoteMilestone {
  id: string, position: number, label: string, percent: string | null, amount: string | null, expectedOn: string | null, net: string | null,
  invoice: { id: string, number: string | null, status: 'draft' | 'issued' | 'cancelled' } | null
}
/** A quote (OR-8): an invoice-like document with revisions, the client's answer and a billing plan. */
export interface QuoteDocument extends EditableDocument {
  status: QuoteStatus, expired: boolean, number: string | null, revision: number, previousRevisions: number,
  client: { id: string, name: string, legalName: string | null, taxId: string | null, country: string | null },
  plannedProject: { id: string, name: string, withService: boolean } | null, project: { id: string, name: string } | null, validUntil: string | null,
  pdfSha256: string | null, sentAt: string | null, sentTo: string[] | null, sentVia: 'email' | 'manual' | null, decidedAt: string | null, rejectReason: string | null,
  billingPlan: { kind: 'percent' | 'amount' | null, matches: boolean, milestones: QuoteMilestone[] },
  invoices: { id: string, number: string | null, status: 'draft' | 'issued' | 'cancelled', issueDate: string | null, netTotal: string, total: string | null, milestoneId: string | null }[]
  invoiced: string, pending: string, createdAt: string
}
export interface QuoteRevision {
  revision: number, revisedAt: string, number: string | null, issueDate: string | null, validUntil: string | null, currency: string,
  netTotal: string, taxTotal: string | null, total: string | null, sentAt: string | null, sentVia: 'email' | 'manual' | null,
  lines: { description: string, quantity: string, unit: DocumentUnit, unitPrice: string, base: string }[]
}
export type PaymentStatus = 'unpaid' | 'partial' | 'paid'
export interface InvoicePayment {
  id: string, invoiceId: string, paidOn: string, amount: string, method: 'transfer' | 'card' | 'cash' | 'direct_debit' | 'other',
  bankAccount: { id: string, name: string } | null, note: string | null, createdBy: string, createdAt: string
}
/** Fiscal data frozen when the document was issued. */
export interface PartySnapshot {
  name: string, legalName: string | null, taxId: string | null, addressLine1: string | null, addressLine2: string | null,
  postalCode: string | null, city: string | null, region: string | null, country: string | null, isBusiness?: boolean, registryText?: string | null
}
export interface InvoiceRef { id: string, number: string | null, status?: 'draft' | 'issued' | 'cancelled', issueDate: string | null, total: string | null }

/**
 * A line being edited. `tax` is `rate:<id>`, `exempt:<id>`, `''` (none chosen) or undefined: a new line that asks the
 * server for the proposed tax (the editor adopts what the calculation returns, so saving sends it explicitly).
 */
export interface EditLine {
  key: string, id: string | null, catalogItemId: string | null, description: string, quantity: string, unit: DocumentUnit, unitPrice: string,
  discountPercent: string, tax: string | undefined
}

/** Decimal string without trailing zeros, for an input: "2.500" → "2.5", "1.000" → "1". Text only. */
export const plainDecimal = (v: string | null | undefined) => (v ? v.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '') : '')

export const taxValue = (l: { taxRateId: string | null, taxExemptionId: string | null }) => (l.taxRateId ? `rate:${l.taxRateId}` : l.taxExemptionId ? `exempt:${l.taxExemptionId}` : '')

/** The API's tax fields for an edit line: omitted (proposal), none, a rate or a reason. */
export function taxFields(tax: string | undefined) {
  if (tax === undefined) return {}
  if (tax.startsWith('rate:')) return { taxRateId: tax.slice(5), taxExemptionId: null }
  if (tax.startsWith('exempt:')) return { taxRateId: null, taxExemptionId: tax.slice(7) }
  return { taxRateId: null, taxExemptionId: null }
}

export const QUANTITY_PATTERN = String.raw`-?\d{1,9}([.,]\d{1,3})?`
export const PERCENT_PATTERN = String.raw`\d{1,3}([.,]\d{1,3})?`

/** A bank account in a select: its name and the last digits of the IBAN («Compte principal · …0100»), which tell accounts apart. */
export const bankOption = (b: { name: string, iban: string | null }) => (b.iban ? `${b.name} · …${b.iban.replace(/\s/g, '').slice(-4)}` : b.name)
/** An IBAN in groups of four, as it is printed and read aloud. Text only. */
export const groupedIban = (iban: string) => iban.replace(/\s/g, '').replace(/(.{4})(?=.)/g, '$1 ')

// Response schemas of /api/v1 (v0.4.0, OR-2): the JSON exactly as it travels — instants as ISO strings, civil dates
// `YYYY-MM-DD`, money as decimal strings. tests/contracts.test.ts checks every service result against these, including
// that nothing undocumented is returned. Fields that depend on permissions are optional (e.g. amounts).
import { z } from 'zod'
import { CLIENT_SOURCES, CLIENT_STAGES, CLIENT_STATUSES, CONTRACT_TYPES, DESCRIPTION_FORMATS, LOST_REASONS, PROJECT_STATUSES, TASK_PRIORITIES, TASK_STATUSES } from '../database/schema/work'
import { NOTIFICATION_KINDS } from '../database/schema/core'
import { HEALTH_LEVELS, HEALTH_SIGNALS } from '../database/schema/health'
import { ASK_KINDS, PORTAL_KINDS } from '../database/schema/portal'
import { THEME_BASES, THEME_COLOR_KEYS } from '../database/schema/themes'
import { PWA_WORKER_MODES } from '../../shared/utils/pwa-worker'
import { TREE_SPECIES } from '../../shared/utils/work-tree'
import { PROPOSAL_STATUSES, THREAD_RESOURCE_TYPES } from '../database/schema/agents'
import { AUTOMATION_RUN_STATUSES, AUTOMATION_STATUSES } from '../database/schema/automations'
import { HealthThresholdsSchema as HealthThresholds } from '../services/health/thresholds'
import { Action as AutomationActionSchema, Condition as AutomationConditionSchema, DueParams, LevelParams, ScheduleParams, ThresholdParams, Trigger as AutomationTriggerSchema } from '../services/automations/schemas'

import { PAYMENT_MOMENTS, PHASE_TONES, UNSCHEDULED_REASONS } from '../../shared/utils/offer'
import { CARD_PLACES, KEY_ITERATIONS } from '../../shared/utils/well-done'
const dt = z.iso.datetime()
const date = z.iso.date()
const money = z.string().regex(/^-?\d+\.\d{2}$/)
const uid = z.string() // user ids are text (Better Auth); resource ids are UUIDs
const id = z.uuid()
const n = <T extends z.ZodType>(t: T) => t.nullable()
const stamps = { createdAt: dt, updatedAt: dt }

export const ExternalRef = z.object({ id, resourceType: z.enum(['project', 'client']), resourceId: id, provider: z.enum(['notion', 'akaunting', 'other']), label: n(z.string()), url: z.string(), ...stamps }).meta({ id: 'ExternalRef' })
export const Area = z.object({ id, name: z.string(), kind: z.enum(['business', 'personal']), ownerUserId: n(uid), visibility: z.enum(['members', 'all_internal']), archivedAt: n(dt), ...stamps }).meta({ id: 'Area' })
export const AreaListItem = z.object({ id, name: z.string(), kind: z.enum(['business', 'personal']), visibility: z.enum(['members', 'all_internal']), archivedAt: n(dt), isMember: z.boolean(), members: z.array(z.object({ userId: uid, name: z.string() })) }).meta({ id: 'AreaListItem' })

export const ClientStage = z.enum(CLIENT_STAGES).meta({ description: 'prospect · talking · proposal_sent · active · on_hold · lost' })
export const LostReason = z.enum(LOST_REASONS)
export const ClientSource = z.enum(CLIENT_SOURCES)
/** Postal address (accounting-invoicing OR-1). */
const address = { addressLine1: n(z.string()), addressLine2: n(z.string()), postalCode: n(z.string()), city: n(z.string()), region: n(z.string()) }
export const Client = z.object({ id, name: z.string(), legalName: n(z.string()), taxId: n(z.string()), email: n(z.string()), phone: n(z.string()), locale: z.string(), status: z.enum(['active', 'inactive']), notes: n(z.string()), fileQuotaBytes: n(z.number().int()).meta({ description: 'Own file quota (bytes); null = installation default' }),
  stage: ClientStage, stageChangedAt: dt, lostReason: n(LostReason), lostNote: n(z.string()),
  salesOwnerId: n(uid).meta({ description: 'Sales owner (a person of the team)' }), source: n(ClientSource), website: n(z.string()), version: z.number().int(),
  ...address, country: n(z.string()).meta({ description: 'ISO 3166-1 alpha-2' }), isBusiness: z.boolean().meta({ description: 'A company (true) or a private person (false)' }),
  billingEmail: n(z.string()).meta({ description: 'Where invoices go' }), dueDays: n(z.number().int()).meta({ description: 'Days to pay; null = the issuing company\'s default' }),
  ...stamps }).meta({ id: 'Client' })
export const ClientListItem = z.object({ id, name: z.string(), status: z.enum(['active', 'inactive']), email: n(z.string()) }).meta({ id: 'ClientListItem' })
export const Contact = z.object({ id, clientId: id, name: z.string(), email: n(z.string()), phone: n(z.string()), role: n(z.string()), ...stamps }).meta({ id: 'Contact' })
export const ClientDetail = Client.extend({ contacts: z.array(Contact), projects: z.array(z.object({ id, name: z.string(), status: z.enum(PROJECT_STATUSES) })), externalRefs: z.array(ExternalRef) }).meta({ id: 'ClientDetail' })

const AssetProration = z.enum(['daily', 'whole_month']).meta({ description: 'How the first month and the disposal month of an asset depreciate: daily (by days) or whole_month (whole)' })
export const LegalEntity = z.object({
  id, name: z.string(), taxId: n(z.string()), country: n(z.string()), currency: z.string(), active: z.boolean(),
  legalName: n(z.string()), ...address, registryText: n(z.string()).meta({ description: 'Registry line printed on documents' }),
  logoFileId: n(id).meta({ description: 'Current logo; download it with GET /legal-entities/{id}/logo' }), accentColor: n(z.string()).meta({ description: '#RRGGBB' }),
  footerText: n(z.string()), defaultNotes: n(z.string()), defaultDueDays: z.number().int().meta({ description: 'Days to pay when the client has none' }),
  defaultTaxRateId: n(id).meta({ description: 'Tax rate proposed for clients of the company\'s country; null = none proposed' }),
  foreignExemptionId: n(id).meta({ description: '«No tax» reason proposed for clients of other countries; null = none proposed' }),
  expensesClosedUntil: n(date).meta({ description: 'Expenses dated on or before this day have their fiscal fields locked; null = open' }),
  assetProration: AssetProration, assetSuggestThreshold: n(money).meta({ description: 'Expense cost (company currency) from which converting it into an asset is suggested; null = never' }),
  payrollWorkerCassPercent: z.string().meta({ description: 'Worker\'s CASS percent new payrolls propose (payroll settings)' }),
  payrollEmployerCassPercent: z.string().meta({ description: 'Company\'s CASS percent new payrolls propose (payroll settings)' }),
  ...stamps,
}).meta({ id: 'LegalEntity' })
/** Accounting (v0.26.0, accounting-invoicing OR-1; kinds and opening balance: v0.29.0, accounting-treasury OR-2). */
export const BankAccount = z.object({
  id, legalEntityId: id, name: z.string(),
  kind: z.enum(['bank', 'cash', 'card']).meta({ description: 'Treasury account kind; only a bank is offered to invoices and quotes' }),
  holder: n(z.string()), bankName: n(z.string()), iban: n(z.string()).meta({ description: 'Always set for a bank; optional for cash and cards' }), bic: n(z.string()),
  currency: z.string(), openingBalance: money.meta({ description: 'Balance at the opening date, with sign, in the account\'s currency' }),
  openingDate: date.meta({ description: 'Movements before this day do not count' }),
  isDefault: z.boolean(), active: z.boolean(), version: z.number().int(), ...stamps,
}).meta({ id: 'BankAccount' })
/** Accounting treasury OR-3: balances and movements of a treasury account. */
const accountBalance = money.meta({ description: 'Opening balance + the movements from the opening date to today, in the account\'s currency (nothing converted)' })
export const TreasuryAccount = BankAccount.extend({ balance: accountBalance }).meta({ id: 'TreasuryAccount' })
const notCounted = {
  beforeOpening: z.number().int().meta({ description: 'Movements dated before the opening date: they do not count' }),
  currencyMismatch: z.number().int().meta({ description: 'Movements not in the account\'s currency (a payment of an invoice in another currency; a paid expense when the account is not in the company\'s currency or its amount is unknown): they do not count, nothing is converted' }),
}
export const BankAccountDetail = TreasuryAccount.extend(notCounted).meta({ id: 'BankAccountDetail' })
export const AccountMovement = z.object({
  type: z.enum(['payment', 'expense', 'transfer_out', 'transfer_in', 'adjustment', 'payroll', 'distribution']).meta({ description: 'payment: an invoice payment received in it · expense: a recorded expense paid from it · transfer_out / transfer_in: a transfer leaving or arriving · adjustment: fees, contributions, corrections · payroll: the net of a payroll paid from it · distribution: the net of a dividend or distribution to a partner paid from it' }),
  id: id.meta({ description: 'The payment, the expense, the payroll, the distribution or the manual movement (transfers and adjustments are deleted with DELETE /treasury-movements/{id})' }),
  date: date, amount: money.meta({ description: 'Signed: + in, − out, in the account\'s currency' }),
  balance: money.meta({ description: 'Balance after it' }),
  concept: n(z.string()).meta({ description: 'Payment: the client; expense: the supplier, else its concept or category; payroll: the employee; distribution: the partner; transfer and adjustment: the concept typed' }),
  document: n(z.object({ kind: z.enum(['invoice', 'expense', 'payroll', 'distribution']), id, number: n(z.string()).meta({ description: 'Invoice or expense number; a payroll\'s month (YYYY-MM); null for a distribution' }) })).meta({ description: 'The invoice paid, the expense, the payroll or the distribution' }),
  counterAccount: n(z.object({ id, name: z.string() })).meta({ description: 'Transfer: the other account' }),
  createdAt: dt,
}).meta({ id: 'AccountMovement' })
export const AccountMovements = z.object({
  account: z.object({ id, legalEntityId: id, name: z.string(), kind: z.enum(['bank', 'cash', 'card']), currency: z.string(), active: z.boolean() }),
  openingBalance: money, openingDate: date, from: date, to: date,
  balanceBefore: money.meta({ description: 'Balance at the end of the day before `from`' }), balanceAfter: money.meta({ description: 'Balance at the end of `to`' }),
  ...notCounted,
  movements: z.array(AccountMovement).meta({ description: 'The movements that count in the range, oldest first (day, then when they were entered)' }),
}).meta({ id: 'AccountMovements' })
export const TreasuryMovement = z.object({
  id, legalEntityId: id, kind: z.enum(['transfer', 'adjustment']),
  accountId: id.meta({ description: 'Adjustment: the account; transfer: the account it leaves' }), toAccountId: n(id).meta({ description: 'Transfer: the account it arrives to' }),
  movedOn: date, amount: money.meta({ description: 'Transfer: > 0; adjustment: with sign' }), concept: n(z.string()), createdBy: uid, createdAt: dt,
}).meta({ id: 'TreasuryMovement' })
/** Accounting treasury OR-4: the accounting dashboard (GET /accounting/dashboard). */
const AgingBucket = z.object({
  fromDays: z.number().int(), toDays: n(z.number().int()).meta({ description: 'null = no upper limit (more than 90 days)' }),
  amount: money, count: z.number().int(),
})
const Outstanding = {
  total: money.meta({ description: 'open + overdue' }), count: z.number().int(),
  open: money.meta({ description: 'Pending and not past its due date (or without one)' }), openCount: z.number().int(),
  overdue: money.meta({ description: 'Pending and past its due date: what the list shows with its overdue filter' }), overdueCount: z.number().int(),
  aging: z.array(AgingBucket).meta({ description: 'The overdue part by days past the due date: 1–30, 31–60, 61–90, more than 90' }),
}
const DashboardBasis = z.enum(['accrual', 'cash'])
export const AccountingDashboard = z.object({
  legalEntity: z.object({ id, name: z.string(), currency: z.string() }),
  from: z.string().meta({ description: 'First month, YYYY-MM' }), to: z.string().meta({ description: 'Last month, YYYY-MM' }),
  basis: DashboardBasis, currency: z.string().meta({ description: 'Every amount except `payables` and `accounts` is in this currency (nothing converted)' }),
  today: date.meta({ description: 'The day receivables, payables and balances are taken (installation time zone)' }),
  expensesApply: z.boolean().meta({ description: 'false when `currency` is not the company\'s: expenses only exist in the company\'s currency, so expense figures are 0 because they do not apply (say so; do not read it as «no expenses»)' }),
  figures: z.object({
    income: money.meta({ description: 'accrual: base of issued invoices − credit notes by invoice date · cash: payments received + positive account adjustments' }),
    expenses: money.meta({ description: 'accrual: cost of recorded expenses by document date without the part turned into assets, + payrolls\' personnel cost by month (gross + employer CASS), + depreciation · cash: expenses paid (what the bank charged, else what was payable) + payrolls\' net paid + negative account adjustments. Never distributions to partners' }),
    result: money.meta({ description: 'income − expenses' }),
    depreciation: n(money).meta({ description: 'accrual: depreciation of the company\'s assets in the period (part of `expenses`); null in cash' }),
    investments: n(money).meta({ description: 'accrual: the part of the period\'s expenses turned into assets (not in `expenses`, informative); null in cash' }),
    adjustmentsIn: n(money).meta({ description: 'cash: positive account adjustments (part of `income`); null in accrual' }),
    adjustmentsOut: n(money).meta({ description: 'cash: negative account adjustments as a positive amount (part of `expenses`); null in accrual' }),
    recordedExpenses: n(money).meta({ description: 'The records\' part of `expenses` (expenses and payrolls), the sum of `expensesByCategory` (accrual: `expenses` − `depreciation`; cash: `expenses` − `adjustmentsOut`); null when expenses do not apply' }),
    personnel: n(money).meta({ description: 'The payrolls\' part of `expenses` (accrual: gross + employer CASS of the months; cash: the net paid); null when expenses do not apply' }),
    distributions: n(money).meta({ description: 'Distributions to partners (dividends) of the period (accrual: gross; cash: the net paid), never in `expenses` nor `result`; null when `currency` is not the company\'s' }),
  }),
  cashTotals: z.object({
    in: money.meta({ description: 'Payments received + positive account adjustments in the period (the sum of `months[].cashIn`)' }),
    out: money.meta({ description: 'Expenses paid + negative account adjustments in the period (the sum of `months[].cashOut`)' }),
    net: money.meta({ description: 'in − out' }),
  }).meta({ description: 'Always cash, whatever `basis`: the cash-flow chart\'s totals' }),
  hasActivity: z.boolean().meta({ description: 'Whether the period has any record of the currency by either basis (invoices, credit notes, expenses, payments, adjustments, incomplete ones) or depreciation, counted as records: an invoice and a credit note that cancel out are activity; false: a quiet period, every figure 0' }),
  firstSteps: z.boolean().meta({ description: 'The company has never recorded anything: no invoice (drafts too), expense, payment or treasury movement in any currency, and no account with an opening balance (whatever the period or currency asked)' }),
  incompleteExpenses: z.number().int().meta({ description: 'Expenses of the period without an amount in the company\'s currency yet (no exchange rate): not in any figure' }),
  unknownDepreciation: z.number().int().meta({ description: 'accrual: assets whose depreciation in the period is unknown (history before Whitespring): not in `depreciation`' }),
  months: z.array(z.object({
    month: z.string().meta({ description: 'YYYY-MM; every month of the period, zeros included' }),
    income: money, expenses: money, result: money.meta({ description: 'Of the chosen basis' }),
    cashIn: money, cashOut: money, net: money.meta({ description: 'Always cash: the cash-flow chart' }),
    accrualCount: z.number().int().meta({ description: 'Records of the month by accrual (invoices, credit notes, expenses); depreciation is not a record' }),
    cashCount: z.number().int().meta({ description: 'Records of the month by cash (payments, paid expenses, account adjustments)' }),
  })),
  receivables: z.object({ currency: z.string(), ...Outstanding }).meta({ description: 'Today: what issued invoices of `currency` still owe' }),
  payables: z.object({ currency: z.string().meta({ description: 'The company\'s currency' }), ...Outstanding, incompleteCount: z.number().int().meta({ description: 'Unpaid expenses whose amount is not known yet: not added' }) })
    .meta({ description: 'Today: what the recorded, unpaid expenses still owe (payable amount)' }),
  expensesByCategory: z.array(z.object({
    kind: z.enum(['category', 'personnel']).meta({ description: 'category: expenses of one expense category · personnel: the payrolls (no category)' }),
    category: n(z.object({ id, name: z.string() })).meta({ description: 'null for the personnel row' }), amount: money,
  })).meta({ description: 'Expense records of the period per category, and the payrolls as one personnel row (basis\'s amount), largest first; depreciation, adjustments and distributions are not in it' }),
  incomeByClient: z.array(z.object({ clientId: n(id).meta({ description: 'null: every other client together' }), name: n(z.string()), amount: money }))
    .meta({ description: 'Income of the period per client (basis\'s amount): the first five and the rest as one row' }),
  accounts: z.array(z.object({ id, name: z.string(), kind: z.enum(['bank', 'cash', 'card']), currency: z.string(), balance: accountBalance }))
    .meta({ description: 'Every active account of the company, any currency, with today\'s balance in its own currency; the default account first, then those below zero, then those of `currency` and then the others, by the size of their balance' }),
  unassigned: z.object({ payments: z.number().int(), expenses: z.number().int(), currencies: z.array(z.string()).meta({ description: 'Currencies of those payments (the invoice\'s) and expenses (the document\'s), sorted; empty when there are none' }) }).meta({ description: 'Payments and paid expenses of the period with no account: they move no balance' }),
  latest: z.object({
    invoices: z.array(z.object({
      id, kind: z.enum(['invoice', 'credit_note']), number: z.string(), date, name: n(z.string()), amount: money.meta({ description: 'Total' }),
      pending: n(money).meta({ description: 'What is still to collect, as the invoice list computes it (0 when paid or cancelled); null for a credit note' }),
      state: z.enum(['unpaid', 'partial', 'paid', 'overdue', 'cancelled', 'issued']).meta({ description: 'Invoice: its payment state (or cancelled) · credit note: issued' }),
    })),
    expenses: z.array(z.object({ id, number: z.string(), date, name: z.string(), amount: n(money).meta({ description: 'Total in the company\'s currency; null while incomplete' }), state: z.enum(['pending', 'paid', 'overdue']) })),
    payments: z.array(z.object({ id, invoiceId: id, number: z.string(), date, name: n(z.string()), amount: money, method: z.string() })),
  }).meta({ description: 'The last five issued invoices and credit notes, recorded expenses (company currency, empty when it does not apply) and payments' }),
  currencies: z.array(z.string()).meta({ description: 'Currencies it can be read in: those of the company\'s issued invoices and active accounts, and its own' }),
}).meta({ id: 'AccountingDashboard' })
const percent = z.string().regex(/^\d{1,3}\.\d{3}$/).meta({ description: 'Exact percentage, decimal string with 3 decimals (e.g. "4.500"); "0.000" is a real 0 % rate' })
export const TaxRate = z.object({
  id, legalEntityId: id, name: z.string(), percent, validFrom: n(date).meta({ description: 'First day it applies; null = always' }),
  validTo: n(date).meta({ description: 'Last day it applies; null = open' }), active: z.boolean(), isDefault: z.boolean().meta({ description: 'The company\'s default rate (proposed for clients of its country)' }),
  version: z.number().int(), ...stamps,
}).meta({ id: 'TaxRate' })
export const TaxExemption = z.object({
  id, legalEntityId: id, code: z.string(), label: z.string(), legalText: z.string().meta({ description: 'Printed on the document' }), active: z.boolean(),
  isForeignDefault: z.boolean().meta({ description: 'The reason proposed for clients of other countries' }), version: z.number().int(), ...stamps,
}).meta({ id: 'TaxExemption', description: 'A reason for «no tax» on a line' })
export const NumberSeries = z.object({
  id, legalEntityId: id, kind: z.enum(['invoice', 'credit_note', 'quote', 'expense', 'asset']).meta({ description: 'expense: the register number of recorded expenses; asset: the inventory number of assets' }), pattern: z.string(), nextNumber: z.number().int(), resetYearly: z.boolean(),
  lastYear: n(z.number().int()).meta({ description: 'Year of the last number issued' }), issuedCount: z.number().int().meta({ description: 'Documents issued with this series' }),
  locked: z.boolean().meta({ description: 'It has issued something: the next number only goes up, with a reason' }),
  nextPreview: z.string().meta({ description: 'The number the next document issued today would get' }), version: z.number().int(), ...stamps,
}).meta({ id: 'NumberSeries' })
export const CatalogItem = z.object({
  id, name: z.string(), description: n(z.string()), unit: z.enum(['hour', 'day', 'month', 'unit']),
  unitPrice: n(money).meta({ description: 'Net price per unit; null = no known price (never 0 by default)' }), currency: z.string(), active: z.boolean(),
  version: z.number().int(), ...stamps,
}).meta({ id: 'CatalogItem' })
/** Accounting expenses (v0.27.0, accounting-expenses OR-1): categories, suppliers and withholding types. */
export const ExpenseCategory = z.object({
  id, name: z.string(), taxDeductiblePercent: z.string().regex(/^\d{1,3}\.\d{2}$/).meta({ description: 'Share of the tax paid that is deductible by default for this category, 2 decimals (e.g. "100.00")' }),
  kind: z.enum(['general', 'entertainment']).meta({ description: 'entertainment: client attentions (yearly total apart)' }), position: z.number().int(),
  active: z.boolean(), version: z.number().int(), ...stamps,
}).meta({ id: 'ExpenseCategory' })
export const Supplier = z.object({
  id, name: z.string(), legalName: n(z.string()), taxId: n(z.string()), country: n(z.string()).meta({ description: 'ISO 3166-1 alpha-2' }), ...address,
  email: n(z.string()), phone: n(z.string()), defaultCategoryId: n(id).meta({ description: 'Category proposed for its new expenses' }),
  defaultWithholdingTypeId: n(id).meta({ description: 'Withholding proposed for its new expenses' }), notes: n(z.string()),
  active: z.boolean(), version: z.number().int(), ...stamps,
}).meta({ id: 'Supplier' })
export const SupplierWarning = z.object({ code: z.literal('supplier_tax_id_exists'), supplierId: id.meta({ description: 'An active supplier with the same tax id' }) }).meta({ id: 'SupplierWarning' })
export const SupplierSaved = Supplier.extend({
  warnings: z.array(SupplierWarning).meta({ description: 'Saved anyway; e.g. another active supplier already has this tax id' }),
}).meta({ id: 'SupplierSaved' })
export const WithholdingType = z.object({
  id, legalEntityId: id, name: z.string(), kind: z.enum(['professional', 'rent', 'non_resident', 'other']), percent,
  active: z.boolean(), version: z.number().int(), ...stamps,
}).meta({ id: 'WithholdingType' })
export const AccountingClient = z.object({
  id, name: z.string(), legalName: n(z.string()), taxId: n(z.string()), ...address, country: n(z.string()), isBusiness: z.boolean(),
  billingEmail: n(z.string()), dueDays: n(z.number().int()), status: z.enum(['active', 'inactive']),
}).meta({ id: 'AccountingClient', description: 'A client as the accounting module sees it: name and fiscal data, nothing else' })
export const AccountingProject = z.object({
  id, name: z.string(), client: n(z.object({ id, name: z.string() })), currency: z.string(), status: z.enum(['draft', 'active', 'on_hold', 'completed', 'archived']),
}).meta({ id: 'AccountingProject', description: 'A project as the accounting module sees it, to charge an expense to: no content, budget, hours or costs' })
/** Accounting OR-3: lines, tax groups and totals as the server computes them (decimal strings, never floats). */
export const DocumentLine = z.object({
  id: n(id).meta({ description: 'Saved line id; null on a line that is not saved yet' }), catalogItemId: n(id), description: z.string(),
  quantity: z.string().regex(/^-?\d+\.\d{3}$/).meta({ description: 'Decimal string with 3 decimals' }), unit: z.enum(['hour', 'day', 'month', 'unit']),
  unitPrice: money, discountPercent: n(percent).meta({ description: 'Line discount; null = none' }),
  taxRateId: n(id), taxPercent: n(percent).meta({ description: 'Copy of the rate\'s percentage when the line got it (a later change of the rate does not change it)' }),
  taxExemptionId: n(id).meta({ description: '«No tax» reason. A line with neither a rate nor a reason leaves the document incomplete' }),
  amount: money.meta({ description: 'Quantity × unit price, rounded to the cent' }), net: money.meta({ description: 'After the line discount' }),
  base: money.meta({ description: 'After its share of the global discount: the taxable base' }), tax: n(money).meta({ description: 'Its share of its rate\'s tax; null without a rate' }),
}).meta({ id: 'DocumentLine' })
export const TaxGroup = z.object({
  kind: z.enum(['rate', 'exempt', 'missing']).meta({ description: 'rate: taxed (0 % included) · exempt: «no tax» with a reason · missing: lines without either' }),
  taxRateId: n(id), taxExemptionId: n(id), name: n(z.string()).meta({ description: 'Rate name or reason label' }), percent: n(percent),
  base: money, tax: n(money).meta({ description: 'round(sum of bases × percentage); null for «no tax» and missing' }),
}).meta({ id: 'TaxGroup' })
const documentTotals = {
  lines: z.array(DocumentLine), taxGroups: z.array(TaxGroup),
  subtotal: money.meta({ description: 'Sum of the lines after their own discounts' }), discountAmount: money.meta({ description: 'Global discount' }),
  netTotal: money.meta({ description: 'Sum of the bases' }), taxTotal: n(money).meta({ description: 'null while the document is incomplete (unknown, never 0)' }),
  total: n(money).meta({ description: 'Bases + taxes; null while the document is incomplete' }),
  complete: z.boolean().meta({ description: 'Every line has a tax rate or a «no tax» reason (needed to issue)' }),
}
export const DocumentCalculation = z.object({ legalEntityId: id, currency: z.string(), ...documentTotals }).meta({ id: 'DocumentCalculation' })
const DocumentDiscount = z.object({ kind: z.enum(['percent', 'amount']), value: z.string().meta({ description: 'Percentage with 3 decimals or amount with 2' }) }).meta({ id: 'DocumentDiscount' })
const InvoiceKind = z.enum(['invoice', 'credit_note'])
const InvoiceStatus = z.enum(['draft', 'issued', 'cancelled'])
const Named = z.object({ id, name: z.string() })
const PartySnapshot = z.object({
  name: z.string(), legalName: n(z.string()), taxId: n(z.string()), ...address, country: n(z.string()),
  isBusiness: z.boolean().optional().meta({ description: 'Client only' }), registryText: n(z.string()).optional().meta({ description: 'Issuer only' }),
}).meta({ id: 'PartySnapshot', description: 'Fiscal data frozen when the document was issued' })
/** Accounting OR-6: derived when reading, never stored. */
const paymentState = {
  paidTotal: n(money).meta({ description: 'Issued or cancelled invoice: sum of its payments; null on drafts and credit notes' }),
  pendingTotal: n(money).meta({ description: 'Issued invoice: total − issued credit notes − payments, never below 0; 0 once cancelled; null on drafts and credit notes' }),
  paymentStatus: n(z.enum(['unpaid', 'partial', 'paid'])).meta({ description: 'Issued invoice only: nothing paid, part paid, nothing pending. null on drafts, cancelled invoices and credit notes' }),
  overdue: z.boolean().meta({ description: 'Issued invoice with something pending and its due date before today (installation time zone)' }),
}
const InvoiceRef = z.object({ id, number: n(z.string()), status: InvoiceStatus.optional(), issueDate: n(date), total: n(money) })
export const Invoice = z.object({
  id, kind: InvoiceKind, status: InvoiceStatus, number: n(z.string()).meta({ description: 'From its series when issued; null on a draft' }), legalEntity: Named,
  client: z.object({ id, name: z.string(), legalName: n(z.string()), taxId: n(z.string()), country: n(z.string()) }).meta({ description: 'Projection of the client: name and fiscal identity' }),
  currency: z.string(), issueDate: n(date), operationDate: n(date), dueDate: n(date), discount: n(DocumentDiscount), notes: n(z.string()),
  secondLocale: n(z.enum(['es', 'en'])), bankAccountId: n(id), ...documentTotals,
  issuedAt: n(dt), issuedBy: n(uid), issuer: n(PartySnapshot).meta({ description: 'The issuing company as it was when issued (null on a draft)' }),
  customer: n(PartySnapshot).meta({ description: 'The client as it was when issued (null on a draft)' }),
  rectifies: n(InvoiceRef).meta({ description: 'Credit note: the invoice it corrects' }), rectifyReason: n(z.string()),
  pdfSha256: n(z.string()).meta({ description: 'SHA-256 of the PDF stored when it was issued (GET /invoices/{id}/pdf returns exactly those bytes); null on a draft' }),
  sentAt: n(dt).meta({ description: 'Last time it was sent (POST /invoices/{id}/send); null if never' }),
  sentTo: n(z.array(z.string())).meta({ description: 'Addresses it was last sent to (may be empty when marked as sent by hand)' }),
  sentVia: n(z.enum(['email', 'manual'])).meta({ description: '`email`: queued with the PDF attached; `manual`: marked as sent by hand, no mail' }),
  quote: n(z.object({ id, number: n(z.string()), milestoneId: n(id).meta({ description: 'The milestone of its billing plan it invoices; null for the whole quote or what was left' }) }))
    .meta({ description: 'The quote it was made from (POST /quotes/{id}/invoices)' }),
  recurringInvoiceId: n(id).meta({ description: 'Recurring contract that generated this invoice' }),
  monthClose: n(z.object({ id, month: z.string().meta({ description: 'YYYY-MM' }) })).meta({ description: 'The closed month it was made from (POST /month-closes/{id}/invoice); issuing it marks that month «sent»' }),
  creditNotes: z.array(InvoiceRef).meta({ description: 'Issued invoice: its credit notes, drafts included' }),
  creditedTotal: n(money).meta({ description: 'Issued invoice: what its issued credit notes took off (positive); null otherwise' }),
  remainingTotal: n(money).meta({ description: 'Issued invoice: total minus credited (payments are not deducted here); null otherwise' }),
  warnings: z.array(z.enum(['original_older_than_3_years'])).meta({ description: 'Credit note: the invoice it corrects was issued more than 3 years before' }),
  rectifiesAfter: n(z.object({
    remainingBefore: money.meta({ description: 'What was left of the invoice (total minus issued credit notes) before this one' }),
    remainingAfter: money.meta({ description: 'What will be left of it once this credit note is issued' }),
    cancels: z.boolean().meta({ description: 'This credit note leaves nothing of the invoice: issuing it cancels the invoice' }),
  })).optional().meta({ description: 'Only in an issue preview (`preview: true`) of a credit note: its effect on the invoice it corrects; null for an invoice' }),
  ...paymentState,
  createdBy: uid, version: z.number().int(), ...stamps,
}).meta({ id: 'Invoice' })
export const CreditNotePreview = z.object({
  invoiceId: id.meta({ description: 'The invoice it would correct' }), currency: z.string(), ...documentTotals,
  reduction: money.meta({ description: 'What it takes off the invoice, taxes included (positive): minus its total' }),
  remainingBefore: money.meta({ description: 'What is left of the invoice now (total minus issued credit notes)' }),
  remainingAfter: money.meta({ description: 'What will be left of it once this credit note is issued' }),
  cancels: z.boolean().meta({ description: 'It leaves nothing of the invoice: issuing it cancels the invoice' }),
}).meta({ id: 'CreditNotePreview', description: 'A partial credit note as it would be created: nothing is saved' })
/** What tells documents of the same client apart in a list before they have a number. */
const listSummary = {
  firstLine: n(z.string()).meta({ description: 'The first line\'s concept, whitespace collapsed and cut to 100 characters (ending in «…»); null without lines' }),
  lineCount: z.number().int(),
}
export const InvoiceListItem = z.object({
  id, kind: InvoiceKind, status: InvoiceStatus, number: n(z.string()), rectifiesInvoiceId: n(id), legalEntity: Named, client: Named, currency: z.string(), issueDate: n(date), operationDate: n(date), dueDate: n(date),
  netTotal: money, taxTotal: n(money), total: n(money), complete: z.boolean(), ...paymentState, ...listSummary,
  quote: n(z.object({ id, number: n(z.string()), milestone: n(z.string()).meta({ description: 'Label of the billing-plan milestone it invoices; null for the whole quote or what was left' }) }))
    .meta({ description: 'The quote it was made from' }),
  recurringInvoiceId: n(id).meta({ description: 'Recurring contract that generated this invoice' }),
  monthClose: n(z.object({ id, month: z.string().meta({ description: 'YYYY-MM' }) })).meta({ description: 'The closed month it was made from' }),
  rectifies: n(z.object({ id, number: n(z.string()) })).meta({ description: 'Credit note: the invoice it corrects' }),
  version: z.number().int(), ...stamps,
}).meta({ id: 'InvoiceListItem' })
export const InvoicePayment = z.object({
  id, invoiceId: id, paidOn: date, amount: money.meta({ description: 'In the invoice\'s currency' }), method: z.enum(['transfer', 'card', 'cash', 'direct_debit', 'other']),
  bankAccount: n(Named).meta({ description: 'Account it arrived to' }), note: n(z.string()), createdBy: uid, createdAt: dt,
}).meta({ id: 'InvoicePayment' })
export const InvoicePaymentList = z.object({ invoiceId: id, currency: z.string(), items: z.array(InvoicePayment), ...paymentState }).meta({ id: 'InvoicePaymentList' })
/** Accounting treasury OR-6: the register of issued invoices (one row per tax group) and of payments received. */
const taxGroupOf = {
  taxKind: z.enum(['rate', 'exempt']).meta({ description: 'rate: a tax rate and its percentage; exempt: a «no tax» reason' }),
  taxName: n(z.string()).meta({ description: 'The rate\'s name or the reason\'s label' }), taxPercent: n(percent), exemptionCode: n(z.string()),
}
export const InvoiceRegisterRow = z.object({
  invoiceId: id, number: z.string(), kind: InvoiceKind, status: z.enum(['issued', 'cancelled']),
  cancelled: z.boolean().meta({ description: 'An invoice cancelled by its credit notes (they are in the register too, on their own date)' }),
  issueDate: date, operationDate: n(date), dueDate: n(date), rectifiesNumber: n(z.string()).meta({ description: 'Credit note: the number of the invoice it corrects' }),
  clientName: z.string(), clientLegalName: n(z.string()), clientTaxId: n(z.string()), clientCountry: n(z.string()).meta({ description: 'As frozen when it was issued' }),
  currency: z.string().meta({ description: 'The document\'s currency: every amount of the row is in it (nothing converted)' }),
  line: z.number().int().meta({ description: 'Tax group of the document, from 1' }), ...taxGroupOf,
  base: money.meta({ description: 'Taxable base of the group (after discounts); negative on a credit note' }), tax: n(money).meta({ description: 'null for a «no tax» reason' }),
  total: n(money).meta({ description: 'The document\'s total, on its first row only (so a column adds up)' }),
  paidTotal: n(money).meta({ description: 'Invoice: paid today, on its first row only; null on credit notes' }),
  pendingTotal: n(money).meta({ description: 'Invoice: pending today (total − issued credit notes − payments, 0 once cancelled), on its first row only; null on credit notes' }),
  paymentStatus: paymentState.paymentStatus, overdue: paymentState.overdue,
}).meta({ id: 'InvoiceRegisterRow' })
export const InvoiceRegister = z.object({
  legalEntityId: id, from: date, to: date, rows: z.array(InvoiceRegisterRow),
  totals: z.array(z.object({
    currency: z.string(), documents: z.number().int().meta({ description: 'Invoices and credit notes' }),
    base: money, tax: money, total: money, paid: money, pending: money,
    taxGroups: z.array(z.object({ ...taxGroupOf, base: money, tax: n(money) })).meta({ description: 'Bases and taxes of each rate or reason across the documents' }),
  })).meta({ description: 'The rows added up per currency (credit notes subtract)' }),
}).meta({ id: 'InvoiceRegister' })
export const PaymentRegisterRow = z.object({
  paymentId: id, paidOn: date, invoiceId: id, invoiceNumber: z.string(), clientName: z.string(), clientTaxId: n(z.string()),
  amount: money, currency: z.string().meta({ description: 'The invoice\'s currency' }), method: z.enum(['transfer', 'card', 'cash', 'direct_debit', 'other']),
  bankAccountId: n(id), bankAccountName: n(z.string()).meta({ description: 'Account it arrived to; null when not said' }),
}).meta({ id: 'PaymentRegisterRow' })
export const PaymentRegister = z.object({
  legalEntityId: id, from: date, to: date, rows: z.array(PaymentRegisterRow),
  totals: z.array(z.object({ currency: z.string(), count: z.number().int(), amount: money })).meta({ description: 'Payments added up per currency' }),
}).meta({ id: 'PaymentRegister' })
/** Accounting OR-7. */
export const DocumentMailDraft = z.object({
  to: z.array(z.string()).meta({ description: 'Default recipients: the client\'s billing email, else its email; empty when it has neither' }),
  cc: z.array(z.string()), subject: z.string(), message: z.string().meta({ description: 'Mail text; the installation\'s brand line is added when sending' }),
  attachmentName: z.string().meta({ description: 'File name of the attached PDF' }),
  mailAvailable: z.boolean().meta({ description: 'Whether SMTP is configured; without it only «mark as sent» (sentManually) works' }),
}).meta({ id: 'DocumentMailDraft' })
export const ShareLink = z.object({
  id, resourceType: z.enum(['invoice', 'quote']), resourceId: id, status: z.enum(['active', 'expired', 'revoked']),
  expiresAt: dt, revokedAt: n(dt), revokedBy: n(uid), createdBy: uid, createdAt: dt, lastUsedAt: n(dt), uses: z.number().int().meta({ description: 'Times the PDF was opened with it' }),
}).meta({ id: 'ShareLink' })
export const ShareLinkCreated = ShareLink.extend({ url: z.string().meta({ description: 'APP_URL/d/<token>: shown only in this response, never stored' }) }).meta({ id: 'ShareLinkCreated' })
export const InvoiceList = z.object({ items: z.array(InvoiceListItem), nextCursor: n(z.string()).meta({ description: 'Pass as `cursor` for the next page; null on the last one' }) }).meta({ id: 'InvoiceList' })
/** Accounting expenses OR-2: an expense, its tax lines and totals as the server computes them (decimal strings). */
const rate8 = z.string().regex(/^\d+\.\d{8}$/)
const percent2 = z.string().regex(/^\d{1,3}\.\d{2}$/)
export const ExpenseTaxLine = z.object({
  position: z.number().int(), base: money.meta({ description: 'Document currency' }),
  regime: z.enum(['normal', 'reverse_charge', 'exempt', 'not_subject']).meta({ description: 'reverse_charge: self-assessed, not paid to the supplier, deductible' }),
  taxRateId: n(id).meta({ description: 'Company tax rate it took its percentage from' }), percent: n(percent).meta({ description: 'Percentage applied; null on a normal line without one (its tax is as printed)' }),
  tax: money.meta({ description: 'Document currency: as printed (within 0.02 of the computation) or computed' }),
  deductiblePercent: percent2.meta({ description: 'Share of the tax that is deductible (default the category\'s)' }),
  deductibleTax: money.meta({ description: 'Document currency' }), nonDeductibleTax: money.meta({ description: 'Document currency' }),
  deductibleReason: n(z.literal('document_kind')).meta({ description: '`document_kind`: none of its tax is deductible because the document is a ticket, a plain simplified invoice or none' }),
}).meta({ id: 'ExpenseTaxLine' })
const expenseTotals = {
  lines: z.array(ExpenseTaxLine),
  withholding: n(z.object({
    typeId: id, percent, base: money.meta({ description: 'Document currency (default the sum of the bases)' }), amount: money.meta({ description: 'Document currency' }),
  })).meta({ description: 'The withholding: lowers what is payable, not the cost' }),
  documentTotal: money.meta({ description: 'Document currency: bases + tax paid to the supplier, as on the document' }),
  complete: z.boolean().meta({ description: 'false: another currency without a rate; no amounts in the company\'s currency and outside the totals (unknown, never 0)' }),
  baseTotal: n(money).meta({ description: 'Company currency (all the amounts below too); null while incomplete' }),
  taxTotal: n(money).meta({ description: 'Tax paid to the supplier' }), selfAssessedTax: n(money).meta({ description: 'Reverse-charge tax (not paid to the supplier)' }),
  deductibleTax: n(money), nonDeductibleTax: n(money), withholdingAmount: n(money),
  total: n(money).meta({ description: 'Base + tax paid' }), payable: n(money).meta({ description: 'Total − withholding' }), cost: n(money).meta({ description: 'Base + non-deductible tax' }),
}
export const ExpenseCalculation = z.object({
  legalEntityId: id, companyCurrency: z.string(), currency: z.string(), categoryId: id.meta({ description: 'The category applied (the supplier\'s default when none was sent)' }), ...expenseTotals,
}).meta({ id: 'ExpenseCalculation', description: 'An expense as it would be computed: nothing is saved' })
const ExpenseStatus = z.enum(['to_confirm', 'recorded']).meta({ description: 'recorded: in the register, with a number · to_confirm: made by a recurring expense, waiting for the real amounts' })
const ExpenseDocumentKind = z.enum(['full', 'simplified_qualified', 'simplified', 'ticket', 'none'])
const ExpensePaymentStatus = z.enum(['pending', 'paid', 'overdue']).meta({ description: 'Derived: paid (it has `paidOn`) · overdue (not paid and its due date before today, installation time zone) · pending' })
const expenseProject = {
  project: n(z.object({ id, name: n(z.string()).meta({ description: 'null when the project is in a members-only area you are not a member of' }) })).meta({ description: 'Project it is charged to (id and name only)' }),
  rebillable: z.boolean().meta({ description: 'Its direct cost is passed on to the client in the month close' }),
}
const expensePaymentListed = { dueDate: n(date), paidOn: n(date).meta({ description: 'Day it was paid; null while unpaid' }), paymentStatus: ExpensePaymentStatus }
export const Expense = z.object({
  id, registerNumber: n(z.string()).meta({ description: 'Correlative per company (register of received invoices); null while to confirm' }), status: ExpenseStatus,
  legalEntity: Named, companyCurrency: z.string(), supplier: n(z.object({ id, name: z.string(), taxId: n(z.string()) })),
  category: z.object({ id, name: z.string(), kind: z.enum(['general', 'entertainment']) }), description: n(z.string()),
  documentKind: ExpenseDocumentKind, documentNumber: n(z.string()), issueDate: date, operationDate: n(date), dueDate: n(date).meta({ description: 'When it has to be paid' }), notes: n(z.string()),
  currency: z.string().meta({ description: 'Currency of the document' }), exchangeRate: n(rate8).meta({ description: '1 unit of the document currency in the company\'s; null in the company\'s currency or while unknown' }),
  rateSource: n(z.enum(['ecb', 'central_bank', 'customs', 'bank', 'manual'])), rateDate: n(date), ...expenseTotals,
  paymentStatus: ExpensePaymentStatus, paidOn: n(date).meta({ description: 'Day it was paid; null while unpaid' }),
  paymentMethod: n(z.enum(['transfer', 'card', 'cash', 'direct_debit', 'other'])), bankAccount: n(Named).meta({ description: 'Account it was paid from' }),
  chargedAmount: n(money).meta({ description: 'What the bank charged, in the company\'s currency (informative)' }),
  hasReceipt: z.boolean().meta({ description: 'It has at least one receipt that was not withdrawn (GET /expenses/{id}/files)' }),
  ...expenseProject,
  directCostId: n(id).meta({ description: 'The project\'s direct cost this expense keeps in step (recorded, active and complete, with a project); null otherwise' }),
  needsReview: z.boolean().meta({ description: 'Registered by an agent and not reviewed yet' }), reviewedBy: n(uid), reviewedAt: n(dt),
  archivedAt: n(dt), archivedBy: n(uid), archiveReason: n(z.string()),
  periodClosedUntil: n(date).meta({ description: 'Set when the expense is dated in its company\'s closed period (the last closed day): its fiscal fields, archiving and restoring answer 409 period_closed; payment, notes, review and receipts still change. null otherwise' }),
  assets: z.array(z.object({ id, inventoryNumber: z.string(), name: z.string() })).meta({ description: 'The assets made from it that are not archived (GET /assets/{id})' }),
  capitalizedCost: money.meta({ description: 'Part of its cost turned into assets (their costs, archived ones left out); company currency. It is an investment, not a cost, in the expense summary' }),
  assetSuggested: z.boolean().meta({ description: 'Its cost reaches the company\'s asset threshold and it is recorded, complete and active, without a project nor assets: probably an investment (POST /expenses/{id}/assets)' }),
  createdBy: uid, version: z.number().int(), ...stamps,
}).meta({ id: 'Expense' })
export const ExpenseSaved = Expense.extend({
  warnings: z.array(z.object({ code: z.literal('possible_duplicate'), expenseId: id.meta({ description: 'An active expense with the same supplier (or none), date and total, without a document number' }) }))
    .meta({ description: 'Saved anyway: check it is not entered twice' }),
}).meta({ id: 'ExpenseSaved' })
export const ExpenseListItem = z.object({
  id, registerNumber: n(z.string()), status: ExpenseStatus, legalEntity: Named, supplier: n(Named), category: Named, description: n(z.string()),
  documentKind: ExpenseDocumentKind, documentNumber: n(z.string()), issueDate: date, currency: z.string(), companyCurrency: z.string(),
  documentTotal: money.meta({ description: 'Document currency' }), total: n(money).meta({ description: 'Company currency; null while incomplete' }),
  payable: n(money), cost: n(money), deductibleTax: n(money), complete: z.boolean(), ...expensePaymentListed,
  hasReceipt: z.boolean().meta({ description: 'It has at least one receipt that was not withdrawn' }), ...expenseProject, needsReview: z.boolean(), archivedAt: n(dt),
  version: z.number().int(), ...stamps,
}).meta({ id: 'ExpenseListItem' })
export const ExpenseList = z.object({
  items: z.array(ExpenseListItem), nextCursor: n(z.string()).meta({ description: 'Pass as `cursor` for the next page; null on the last one' }),
  summary: z.object({
    totals: z.array(z.object({
      currency: z.string().meta({ description: 'The company\'s currency' }), count: z.number().int(), baseTotal: money, taxTotal: money, selfAssessedTax: money,
      deductibleTax: money, nonDeductibleTax: money, withholdingAmount: money, total: money, payable: money, cost: money,
    })).meta({ description: 'Recorded, active and complete expenses matching the filters (all pages), by the company\'s currency' }),
    incompleteCount: z.number().int().meta({ description: 'Recorded, active expenses matching the filters left out of the totals for lack of an exchange rate' }),
  }),
}).meta({ id: 'ExpenseList' })
/** Accounting expenses OR-6: a recurring expense, its template and schedule. */
export const RecurringExpense = z.object({
  id, legalEntity: Named, supplier: n(Named), category: Named, description: n(z.string()), documentKind: ExpenseDocumentKind,
  currency: z.string().meta({ description: 'Currency of the documents' }),
  lines: z.array(z.object({
    base: money.meta({ description: 'Estimated base, document currency' }), regime: z.enum(['normal', 'reverse_charge', 'exempt', 'not_subject']),
    taxRateId: n(id), percent: n(percent),
  })).meta({ description: 'The estimated tax lines each expense starts with' }),
  withholdingTypeId: n(id), estimatedTotal: money.meta({ description: 'The template computed when it was saved: bases + tax paid, document currency' }),
  periodUnit: z.enum(['month', 'quarter', 'year']), every: z.number().int().meta({ description: 'Every N periods' }),
  nextOn: date.meta({ description: 'Date of the next expense; the scheduler makes it that day (from 08:00, installation time zone)' }),
  noticeDays: z.number().int().meta({ description: 'Days before `nextOn` the accounting people are told (0 = only when it is made)' }),
  ...expenseProject, active: z.boolean(), createdBy: uid, version: z.number().int(), ...stamps,
}).meta({ id: 'RecurringExpense' })
/** Accounting expenses OR-7: the closed period of a company's expenses. */
export const ExpensesPeriod = z.object({
  legalEntityId: id,
  closedUntil: n(date).meta({ description: 'Expenses dated on or before this day are closed (fiscal fields locked); null = open' }),
  lastChange: n(z.object({
    at: dt, by: n(Named.extend({ id: uid })).meta({ description: 'Who moved it' }), reason: z.string(),
  })).meta({ description: 'The last time it was moved (from the audit trail); null if never' }),
}).meta({ id: 'ExpensesPeriod' })
/** Accounting assets (v0.28.0, accounting-assets OR-1): asset categories and each company's depreciation settings. */
export const AssetCategory = z.object({
  id, name: z.string(), kind: z.enum(['tangible', 'intangible']),
  defaultLifeMonths: z.number().int().meta({ description: 'Useful life proposed for new assets, in months' }),
  minYears: n(z.number().int()).meta({ description: 'Shortest accepted life in years; null = no lower bound' }),
  maxYears: n(z.number().int()).meta({ description: 'Longest accepted life in years; null = no upper bound' }),
  position: z.number().int(), active: z.boolean(), version: z.number().int(), ...stamps,
}).meta({ id: 'AssetCategory' })
export const AssetSettings = z.object({
  legalEntityId: id, currency: z.string().meta({ description: 'The company\'s currency: its assets and the threshold are in it' }),
  proration: AssetProration, suggestThreshold: n(money).meta({ description: 'Expense cost from which converting it into an asset is suggested; null = never' }),
}).meta({ id: 'AssetSettings' })
/** Payroll and dividends (v0.41.0, payroll-dividends). */
const cassPercent = z.string().regex(/^\d{1,3}\.\d{3}$/).meta({ description: 'Exact percentage with 3 decimals, e.g. "6.500"' })
const accountRef = z.object({ id, name: z.string(), kind: z.enum(['bank', 'cash', 'card']) })
export const Employee = z.object({
  id, legalEntityId: id, name: z.string(), nia: n(z.string()), idDocument: n(z.string()), cassNumber: n(z.string()), iban: n(z.string()),
  email: n(z.string()), startedOn: n(date), endedOn: n(date), userId: n(uid).meta({ description: 'The person of the team this employee is (a link only)' }),
  notes: n(z.string()), active: z.boolean(), version: z.number().int(), ...stamps,
}).meta({ id: 'Employee' })
export const Partner = z.object({
  id, legalEntityId: id, name: z.string(), taxId: n(z.string()), sharePercent: n(z.string()).meta({ description: 'Share of the company; null = not said' }),
  email: n(z.string()), userId: n(uid).meta({ description: 'The person of the team this partner is (a link only)' }),
  notes: n(z.string()), active: z.boolean(), version: z.number().int(), ...stamps,
}).meta({ id: 'Partner' })
export const PayrollSettings = z.object({
  legalEntityId: id, currency: z.string(), workerCassPercent: cassPercent, employerCassPercent: cassPercent,
}).meta({ id: 'PayrollSettings' })
const payrollAmounts = {
  gross: money, cassBase: money, workerCassPercent: cassPercent, workerCass: money, employerCassPercent: cassPercent, employerCass: money,
  irpfWithholding: money, otherDeductions: money,
  net: money.meta({ description: 'gross − workerCass − irpfWithholding − otherDeductions: what the employee is paid' }),
  employerCost: money.meta({ description: 'gross + employerCass: the cost for the company (personnel expense)' }),
}
export const PayrollCalculation = z.object({ legalEntityId: id, currency: z.string(), ...payrollAmounts }).meta({ id: 'PayrollCalculation' })
export const Payroll = z.object({
  id, legalEntityId: id, currency: z.string().meta({ description: 'The company\'s' }), employee: z.object({ id, name: z.string() }),
  period: z.string().meta({ description: 'The month it accrues in, YYYY-MM' }), kind: z.enum(['ordinary', 'extra', 'settlement']),
  ...payrollAmounts, otherDeductionsConcept: n(z.string()),
  paidOn: n(date).meta({ description: 'null = not paid yet' }), bankAccount: n(accountRef).meta({ description: 'The account the net was paid from' }),
  notes: n(z.string()), createdBy: uid, version: z.number().int(), ...stamps,
}).meta({ id: 'Payroll' })
export const PayrollList = z.object({
  items: z.array(Payroll),
  totals: z.object({
    count: z.number().int(), gross: money, workerCass: money, employerCass: money, irpfWithholding: money, otherDeductions: money,
    net: money, employerCost: money, unpaidCount: z.number().int().meta({ description: 'Not paid yet' }),
  }).meta({ description: 'Every payroll that matches the filters (not only the ones listed)' }),
}).meta({ id: 'PayrollList' })
export const DistributionCalculation = z.object({ gross: money, withholding: money, net: money.meta({ description: 'gross − withholding' }) }).meta({ id: 'DistributionCalculation' })
export const Distribution = z.object({
  id, legalEntityId: id, currency: z.string().meta({ description: 'The company\'s' }), partner: z.object({ id, name: z.string() }),
  kind: z.enum(['dividend', 'interim_dividend', 'other']), fiscalYear: n(z.number().int()), paidOn: date,
  gross: money, withholding: money, net: money.meta({ description: 'gross − withholding: what left the account' }),
  bankAccount: accountRef.meta({ description: 'The account or card it was paid from' }),
  notes: n(z.string()), createdBy: uid, version: z.number().int(), ...stamps,
}).meta({ id: 'Distribution' })
export const DistributionList = z.object({
  items: z.array(Distribution),
  totals: z.object({ count: z.number().int(), gross: money, withholding: money, net: money }).meta({ description: 'Every distribution that matches the filters' }),
}).meta({ id: 'DistributionList' })
/** Accounting assets OR-2: a depreciation schedule (never stored: computed on every read). */
const month = z.string().regex(/^\d{4}-\d{2}$/).meta({ description: 'A civil month, YYYY-MM' })
export const AssetScheduleRow = z.object({
  month, quota: money.meta({ description: 'Depreciation of the month' }), accumulated: money.meta({ description: 'Accumulated at the end of the month (what was depreciated before Whitespring included)' }),
  netBookValue: money.meta({ description: 'Cost − accumulated at the end of the month' }),
}).meta({ id: 'AssetScheduleRow' })
export const AssetWarning = z.object({
  code: z.literal('life_out_of_range'), minYears: n(z.number().int()), maxYears: n(z.number().int()),
}).meta({ id: 'AssetWarning', description: 'Saved anyway: the life in years is outside the category\'s range' })
export const AssetPreview = z.object({
  legalEntityId: id, currency: z.string(), proration: AssetProration, depreciable: money.meta({ description: 'Cost − residual: what the quotas add up to' }),
  monthlyQuota: money.meta({ description: 'The quota of a whole month, (cost − residual) ÷ life rounded to the cent; the rows may differ by a cent and the first and last months by days' }),
  endMonth: n(month).meta({ description: 'The last month with a row' }), rows: z.array(AssetScheduleRow), warnings: z.array(AssetWarning),
}).meta({ id: 'AssetPreview' })
/** Accounting assets OR-3: an asset, its schedule and what is derived from it on every read. */
const AssetStatus = z.enum(['active', 'fully_depreciated', 'disposed', 'archived'])
  .meta({ description: 'Derived: archived > disposed (its disposal date is today or earlier) > fully_depreciated (accumulated = cost − residual in force) > active' })
const assetToday = {
  accumulated: n(money).meta({ description: 'Accumulated depreciation today (installation time zone), what was depreciated before Whitespring included; null = unknown (an asset already in use whose opening date is still ahead)' }),
  netBookValue: n(money).meta({ description: 'Cost − accumulated today; 0 once disposed; null = unknown' }),
  currentMonthDepreciation: money.meta({ description: 'The quota of the current month (0 outside the schedule)' }),
  endMonth: n(month).meta({ description: 'The last month of the schedule (the end of the life, or the disposal)' }),
}
export const AssetRevision = z.object({
  id, effectiveMonth: date.meta({ description: 'First day of the month it applies from' }), lifeMonths: z.number().int().meta({ description: 'New total life, counted from the start of use' }),
  residualValue: money, reason: z.string(), createdBy: uid, createdAt: dt,
}).meta({ id: 'AssetRevision' })
export const Asset = z.object({
  id, inventoryNumber: z.string().meta({ description: 'From the company\'s asset series (e.g. A-0001); never given again' }), name: z.string(), status: AssetStatus,
  legalEntity: Named, currency: z.string().meta({ description: 'The company\'s currency: every amount of the asset is in it' }), proration: AssetProration,
  periodClosedUntil: n(date).meta({ description: 'The company\'s closed period (its last closed day); null = open. With depreciation starting on or before it, fiscal edits, archiving and restoring answer 409 period_closed; a revision needs a month after it, and a disposal (or undoing it) a day after it' }),
  category: z.object({ id, name: z.string(), kind: z.enum(['tangible', 'intangible']) }),
  expense: n(z.object({ id, registerNumber: n(z.string()), issueDate: date, supplierName: n(z.string()) })).meta({ description: 'The expense it was made from (its receipts are there)' }),
  acquiredOn: date, inServiceOn: date.meta({ description: 'Start of use: depreciation starts that day' }),
  cost: money, residualValue: money.meta({ description: 'Initial residual value (revisions may change it from a month on: `currentResidualValue`)' }),
  lifeMonths: z.number().int().meta({ description: 'Initial useful life in months (`currentLifeMonths` is the one in force)' }),
  opening: n(z.object({ accumulated: money, asOf: date })).meta({ description: 'An asset already in use: what was depreciated before Whitespring, up to `asOf` (the schedule starts the month after)' }),
  currentLifeMonths: z.number().int(), currentResidualValue: money, depreciable: money.meta({ description: 'Cost − residual in force: what the quotas add up to' }),
  monthlyQuota: money.meta({ description: 'The quota of a whole month at the start, (cost − residual) ÷ life; the first and last months go by days and revisions change it' }),
  ...assetToday,
  assignedUser: n(z.object({ id: uid, name: z.string() })).meta({ description: 'The person who has it' }),
  serialNumber: n(z.string()), location: n(z.string()), notes: n(z.string()),
  investmentGood: z.boolean().meta({ description: 'Investment good for the VAT/IGI regularisation (informative)' }), regularizationUntil: n(date),
  disposal: n(z.object({
    disposedOn: date, kind: z.enum(['sale', 'scrap', 'loss', 'donation']), proceeds: n(money), invoice: n(z.object({ id, number: n(z.string()) })).meta({ description: 'The sale invoice' }),
    notes: n(z.string()), disposedBy: uid, netBookValue: n(money).meta({ description: 'Net book value on the disposal day' }),
    result: n(money).meta({ description: 'Proceeds (or 0) − net book value on the disposal day: a gain if positive, a loss if negative' }),
  })).meta({ description: 'The disposal; null while it is still owned' }),
  schedule: z.array(AssetScheduleRow).meta({ description: 'One row per month, computed now (never stored)' }),
  revisions: z.array(AssetRevision).meta({ description: 'Changes of life or residual from a month on, oldest first' }),
  archivedAt: n(dt), archivedBy: n(uid), archiveReason: n(z.string()), createdBy: uid, version: z.number().int(), ...stamps,
}).meta({ id: 'Asset' })
export const AssetSaved = Asset.extend({ warnings: z.array(AssetWarning) }).meta({ id: 'AssetSaved' })
export const AssetListItem = z.object({
  id, inventoryNumber: z.string(), name: z.string(), status: AssetStatus, legalEntity: Named, currency: z.string(), category: Named,
  assignedUser: n(z.object({ id: uid, name: z.string() })), serialNumber: n(z.string()), location: n(z.string()),
  expense: n(z.object({ id, registerNumber: n(z.string()) })), acquiredOn: date, inServiceOn: date, cost: money, ...assetToday,
  disposedOn: n(date), archivedAt: n(dt), version: z.number().int(), ...stamps,
}).meta({ id: 'AssetListItem' })
export const AssetList = z.object({
  items: z.array(AssetListItem), nextCursor: n(z.string()).meta({ description: 'Pass as `cursor` for the next page; null on the last one' }),
  summary: z.object({
    totals: z.array(z.object({
      currency: z.string().meta({ description: 'The company\'s currency' }), count: z.number().int(), cost: money, accumulated: money, netBookValue: money,
      currentMonthDepreciation: money,
    })).meta({ description: 'Matching assets still owned (not archived, not disposed), all pages, by the company\'s currency, today' }),
    unknownCount: z.number().int().meta({ description: 'Matching assets left out of the totals because their value today is unknown (already in use, opening date still ahead)' }),
  }),
}).meta({ id: 'AssetList' })
/** Accounting assets OR-8: the register of a year (one row per asset) and the schedule of a range of months. */
export const AssetRegisterRow = z.object({
  assetId: id, inventoryNumber: z.string(), name: z.string(), category: z.string(), acquiredOn: date, inServiceOn: date, cost: money,
  residualValue: money.meta({ description: 'In force at the end of the year (or on the disposal day)' }),
  lifeMonths: z.number().int().meta({ description: 'Total life in months in force at the end of the year (or on the disposal day)' }),
  currency: z.string().meta({ description: 'The company\'s currency: every amount is in it' }),
  openingAccumulated: n(money).meta({ description: 'An asset already in use: what was depreciated before Whitespring, up to `openingAsOf`' }), openingAsOf: n(date),
  accumulatedStart: n(money).meta({ description: 'Accumulated at the start of the year (end of the previous one); null = unknown (before the opening date)' }),
  depreciation: n(money).meta({ description: 'Depreciation of the year\'s months; null = unknown (the year reaches months before the opening date). accumulatedStart + depreciation = accumulatedEnd' }),
  accumulatedEnd: n(money).meta({ description: 'Accumulated at the end of the year, or on the disposal day if it left in the year; null = unknown' }),
  netBookValueEnd: n(money).meta({ description: 'Cost − accumulatedEnd' }),
  disposedOn: n(date).meta({ description: 'Only when it left in the year (or earlier: then it is not listed)' }), disposalKind: n(z.enum(['sale', 'scrap', 'loss', 'donation'])),
  disposalProceeds: n(money), disposalResult: n(money).meta({ description: 'Proceeds (or 0) − net book value on the disposal day: a gain if positive' }),
  investmentGood: z.boolean(), regularizationUntil: n(date), expenseRegisterNumber: n(z.string()).meta({ description: 'Register number of the expense it was made from' }),
  supplierName: n(z.string()), unknown: z.boolean().meta({ description: 'Some value of the row is unknown (an asset already in use whose opening date falls in or after the year): its cells are empty, never 0' }),
}).meta({ id: 'AssetRegisterRow' })
export const AssetScheduleExportRow = z.object({
  assetId: id, inventoryNumber: z.string(), name: z.string(), category: z.string(), month,
  quota: money.meta({ description: 'Depreciation of the month' }), accumulated: money.meta({ description: 'Accumulated at the end of the month (before Whitespring included)' }),
  netBookValue: money.meta({ description: 'Cost − accumulated at the end of the month' }), currency: z.string(),
}).meta({ id: 'AssetScheduleExportRow' })
/** Accounting expenses OR-8: the purchase ledger (one row per tax line), withholdings by payee and the summary. */
const kindOf = z.enum(['full', 'simplified_qualified', 'simplified', 'ticket', 'none'])
export const ExpenseRegisterRow = z.object({
  registerNumber: z.string().meta({ description: 'Register number of the expense (order of entry)' }), issueDate: date, operationDate: n(date),
  supplierName: n(z.string()), supplierTaxId: n(z.string()), supplierCountry: n(z.string()), documentNumber: n(z.string()), documentKind: kindOf,
  category: z.string(), line: z.number().int().meta({ description: 'Tax line of the expense, from 1' }),
  regime: z.enum(['normal', 'reverse_charge', 'exempt', 'not_subject']).meta({ description: 'reverse_charge: the tax is self-assessed (not paid to the supplier)' }),
  percent: n(percent).meta({ description: 'Tax rate of the line; null when a normal line has none' }),
  base: n(money).meta({ description: 'Company currency; null while incomplete' }), tax: n(money), deductibleTax: n(money), nonDeductibleTax: n(money),
  withholdingType: n(z.string()), withholdingPercent: n(percent),
  withholdingAmount: n(money).meta({ description: 'The expense\'s withholding, on its first line only (so a column adds up); company currency' }),
  total: n(money).meta({ description: 'The expense\'s total (base + tax paid), on its first line only; company currency' }),
  currency: z.string().meta({ description: 'The company\'s currency' }), documentCurrency: z.string(),
  documentBase: money.meta({ description: 'Document currency' }), documentTax: money.meta({ description: 'Document currency' }),
  exchangeRate: n(rate8), rateSource: n(z.enum(['ecb', 'central_bank', 'customs', 'bank', 'manual'])), rateDate: n(date),
  incomplete: z.boolean().meta({ description: 'Another currency without a rate: no company-currency amounts' }), archived: z.boolean(),
}).meta({ id: 'ExpenseRegisterRow' })
export const ExpenseWithholdingRow = z.object({
  supplierId: n(id), supplierName: n(z.string()), supplierTaxId: n(z.string()), supplierCountry: n(z.string()),
  withholdingTypeId: id, withholdingType: z.string(), kind: z.enum(['professional', 'rent', 'non_resident', 'other']), percent,
  base: money.meta({ description: 'Sum of the withholding bases, company currency' }), amount: money.meta({ description: 'Sum withheld, company currency' }),
  currency: z.string(), count: z.number().int().meta({ description: 'Expenses added up' }),
  incompleteCount: z.number().int().meta({ description: 'Expenses of this payee and type left out for lack of an exchange rate' }), from: date, to: date,
}).meta({ id: 'ExpenseWithholdingRow' })
const categoryTotals = {
  count: z.number().int(), baseTotal: money, deductibleTax: money, nonDeductibleTax: money,
  cost: money.meta({ description: 'Base + non-deductible tax' }),
}
export const ExpenseSummary = z.object({
  legalEntityId: id, currency: z.string().meta({ description: 'The company\'s currency' }), from: n(date), to: n(date),
  categories: z.array(z.object({ category: z.object({ id, name: z.string(), kind: z.enum(['general', 'entertainment']) }), ...categoryTotals }))
    .meta({ description: 'Recorded, active and complete expenses of the period, per category' }),
  totals: z.object(categoryTotals),
  entertainment: z.object({ year: z.number().int(), ...categoryTotals })
    .meta({ description: 'The whole year (of `to`, default this year) of the entertainment categories: the base of the 1 % limit, which the tax adviser applies' }),
  incompleteCount: z.number().int().meta({ description: 'Recorded expenses of the period left out for lack of an exchange rate' }),
  toConfirmCount: z.number().int().meta({ description: 'Expenses of the period still to confirm (not counted)' }),
  personnel: z.object({
    count: z.number().int().meta({ description: 'Payrolls' }), gross: money, employerCass: money,
    cost: money.meta({ description: 'gross + employerCass: the personnel cost' }),
  }).meta({ description: 'The payrolls of the months the period touches: personnel cost, apart from every expense figure above and from the IGI (no tax line)' }),
  investments: z.object({ count: z.number().int().meta({ description: 'Assets' }), cost: money })
    .meta({ description: 'The part of the period\'s expenses turned into assets (not archived): an investment, left out of every `cost` above' }),
  depreciation: z.object({
    total: money,
    byCategory: z.array(z.object({ category: z.object({ id, name: z.string(), kind: z.enum(['tangible', 'intangible']) }), count: z.number().int().meta({ description: 'Assets that depreciate in the period' }), amount: money }))
      .meta({ description: 'Per asset category, in their order; only those with depreciation in the period' }),
    unknownCount: z.number().int().meta({ description: 'Assets already in use before Whitespring whose depreciation in part of the period is unknown (before their opening date): not counted, never as 0' }),
  }).meta({ description: 'What the company\'s assets (not archived) depreciate in the months the period touches (whole months; without `to`, up to the current month)' }),
}).meta({ id: 'ExpenseSummary' })
/** Accounting assets OR-4: an expense turned into assets. */
export const ExpenseAssets = z.object({
  expense: Expense, assets: z.array(AssetSaved).meta({ description: 'The assets made, in the order sent (consecutive inventory numbers)' }),
}).meta({ id: 'ExpenseAssets' })
/** Accounting OR-8: quotes, their revisions and billing plan. */
const QuoteStatus = z.enum(['draft', 'sent', 'accepted', 'rejected'])
const quoteExpired = z.boolean().meta({ description: 'Sent and past `validUntil` (installation time zone)' })
const sentFields = {
  sentAt: n(dt).meta({ description: 'Last time it was sent; null on a draft' }), sentTo: n(z.array(z.string())), sentVia: n(z.enum(['email', 'manual'])),
}
export const QuoteMilestone = z.object({
  id, position: z.number().int(), label: z.string(), percent: n(percent), amount: n(money), expectedOn: n(date),
  net: n(money).meta({ description: 'The net it invoices (the last milestone takes what rounding left); null while the plan does not add up' }),
  invoice: n(z.object({ id, number: n(z.string()), status: InvoiceStatus })).meta({ description: 'Its invoice, unless cancelled' }),
}).meta({ id: 'QuoteMilestone' })
export const BillingPlanPreview = z.object({
  quoteId: id, version: z.number().int().meta({ description: 'The quote\'s version the plan was checked against (send it when saving)' }), kind: z.enum(['percent', 'amount']), currency: z.string(), netTotal: money.meta({ description: 'The quote\'s saved net (sum of the bases)' }),
  assigned: z.string().meta({ description: 'Sum of the milestones filled in: percentage with 3 decimals, or amount with 2' }),
  remaining: z.string().meta({ description: 'What is missing to reach 100 % or the net, in the same unit; negative when the plan goes over' }),
  assignedNet: money.meta({ description: 'The net the filled-in milestones invoice' }), remainingNet: z.string().meta({ description: 'Net not yet assigned (decimal string); negative when over' }),
  matches: z.boolean().meta({ description: 'Every milestone is filled in and they add up to 100 % or the net' }),
  nets: z.array(n(money)).meta({ description: 'The net each milestone would invoice, in plan order (the last one takes the rounding once it adds up); null for one not filled in' }),
  issues: z.array(z.object({
    code: z.enum(['invalid_milestone', 'milestone_invoiced']), milestoneId: id, index: n(z.number().int()).meta({ description: 'Its position in the plan sent; null when the plan leaves it out' }),
  })).meta({ description: 'Only when `ids` is sent: what saving this plan would refuse about its milestones (an unknown or repeated id; an invoiced milestone left out or with another share)' }),
}).meta({ id: 'BillingPlanPreview', description: 'A plan being edited, checked: nothing is saved' })
export const Quote = z.object({
  id, status: QuoteStatus, expired: quoteExpired,
  number: n(z.string()).meta({ description: 'From the quote series on the first sending; kept by every revision' }),
  revision: z.number().int().meta({ description: '1, 2…: editing a sent quote starts the next revision' }),
  previousRevisions: z.number().int().meta({ description: 'Earlier revisions kept (GET /quotes/{id}/revisions)' }),
  legalEntity: Named, client: z.object({ id, name: z.string(), legalName: n(z.string()), taxId: n(z.string()), country: n(z.string()) }),
  plannedProject: n(Named.extend({ withService: z.boolean().meta({ description: 'The offer sells a service: accepting with `winPlanned` needs `startDate`' }) })), project: n(Named),
  currency: z.string(), issueDate: n(date), validUntil: n(date), discount: n(DocumentDiscount), notes: n(z.string()),
  secondLocale: n(z.enum(['es', 'en'])), bankAccountId: n(id), ...documentTotals,
  pdfSha256: n(z.string()).meta({ description: 'SHA-256 of the PDF stored when this revision was sent' }), ...sentFields,
  decidedAt: n(dt), rejectReason: n(z.string()),
  billingPlan: z.object({
    kind: n(z.enum(['percent', 'amount'])), matches: z.boolean().meta({ description: 'The milestones add up to 100 % or the net' }), milestones: z.array(QuoteMilestone),
  }),
  invoices: z.array(z.object({ id, number: n(z.string()), status: InvoiceStatus, issueDate: n(date), netTotal: money, total: n(money), milestoneId: n(id) }))
    .meta({ description: 'Invoices made from it, drafts included' }),
  invoiced: money.meta({ description: 'Net invoiced: issued invoices made from it minus their issued credit notes' }),
  pending: money.meta({ description: 'Net still to invoice: net total − invoiced' }),
  createdBy: uid, version: z.number().int(), ...stamps,
}).meta({ id: 'Quote' })
export const QuoteListItem = z.object({
  id, status: QuoteStatus, expired: quoteExpired, number: n(z.string()), revision: z.number().int(), legalEntity: Named, client: Named, plannedProject: n(Named),
  currency: z.string(), issueDate: n(date), validUntil: n(date), netTotal: money, taxTotal: n(money), total: n(money), complete: z.boolean(), ...listSummary,
  sentAt: n(dt), decidedAt: n(dt), version: z.number().int(), ...stamps,
}).meta({ id: 'QuoteListItem' })
export const QuoteList = z.object({ items: z.array(QuoteListItem), nextCursor: n(z.string()) }).meta({ id: 'QuoteList' })
export const QuoteRevision = z.object({
  revision: z.number().int(), revisedAt: dt.meta({ description: 'When the next revision started' }), revisedBy: uid,
  number: n(z.string()), status: QuoteStatus, currency: z.string(), issueDate: n(date), validUntil: n(date), discount: n(DocumentDiscount), notes: n(z.string()),
  secondLocale: n(z.enum(['es', 'en'])), bankAccountId: n(id), subtotal: money, discountAmount: money, netTotal: money, taxTotal: n(money), total: n(money),
  sentAt: n(dt), sentTo: n(z.array(z.string())), sentVia: n(z.enum(['email', 'manual'])), pdfSha256: n(z.string()),
  lines: z.array(z.object({ description: z.string(), quantity: z.string(), unit: z.enum(['hour', 'day', 'month', 'unit']), unitPrice: money, discountPercent: n(percent), taxPercent: n(percent), taxExemptionId: n(id), base: money, tax: n(money) })),
}).meta({ id: 'QuoteRevision', description: 'An earlier revision, as it was sent (read only)' })
/** Accounting OR-10: lines a model proposes for a quote, the one-time upload link and the planned project's files. */
export const SuggestedLines = z.object({
  lines: z.array(z.object({
    catalogItemId: n(id).meta({ description: 'An active catalogue item it matches (checked against the catalogue); null = free text' }),
    description: z.string(), quantity: z.string().meta({ description: 'Decimal string, up to 3 decimals' }), unit: z.enum(['hour', 'day', 'month', 'unit']),
    unitPrice: n(money).meta({ description: 'The catalogue item\'s price in the quote\'s currency; null when unknown (never invented)' }),
  })),
  source: z.enum(['planned_project', 'none']).meta({ description: '`none`: the quote has no planned project with a description, so nothing was asked to the model' }),
}).meta({ id: 'SuggestedLines', description: 'Proposed lines: nothing is saved' })
export const UploadLinkCreated = z.object({
  id, url: z.string().meta({ description: 'APP_URL/u/<token>: shown only in this response, never stored. It takes one file' }), expiresAt: dt,
}).meta({ id: 'UploadLinkCreated' })
export const ExpenseFile = z.object({
  id: id.meta({ description: 'Download it with GET /expense-files/{id}' }), name: z.string(), mimeType: z.string(), sizeBytes: z.number().int(),
  origin: z.enum(['photo', 'scan', 'electronic_original']).meta({ description: 'photo: a working copy of the paper (keep the original) · scan · electronic_original: the file as received' }),
  sha256: z.string().meta({ description: 'SHA-256 of the bytes as stored (the original, unchanged)' }), scanStatus: z.enum(['clean', 'not_scanned']),
  createdAt: dt, createdBy: uid.meta({ description: 'Who uploaded it (or asked for the upload link)' }), createdByName: z.string(),
  detachedAt: n(dt).meta({ description: 'When it was withdrawn; withdrawn receipts are kept, listed only with `includeDetached=true`' }),
}).meta({ id: 'ExpenseFile' })
/** Accounting assets OR-7: a file of an asset (a warranty, a photo of the serial number): kept like a receipt, without an origin. */
export const AssetFile = ExpenseFile.omit({ origin: true }).extend({
  id: id.meta({ description: 'Download it with GET /asset-files/{id}' }),
  detachedAt: n(dt).meta({ description: 'When it was withdrawn; withdrawn files are kept, listed only with `includeDetached=true`' }),
}).meta({ id: 'AssetFile' })
export const PlannedProjectFile = z.object({
  id: id.meta({ description: 'Download it with GET /files/{id}' }), name: z.string(), mimeType: z.string(), sizeBytes: z.number().int(),
  scanStatus: z.enum(['clean', 'not_scanned']), createdAt: dt, createdBy: uid.meta({ description: 'Who asked for the upload link' }), createdByName: z.string(),
}).meta({ id: 'PlannedProjectFile' })
export const Settings = z.object({ id: z.number().int(), companyName: z.string(), brandName: z.string(), logoUrl: n(z.string()), primaryColor: z.string(), locale: z.string(), currency: z.string(), timezone: z.string(), longSessionMinutes: z.number().int(), workdayStart: z.string().meta({ description: 'HH:MM' }), legalText: n(z.string()).meta({ description: 'Terms of use and privacy (Markdown)' }), legalUpdatedAt: n(dt), clientFileQuotaBytes: z.number().int(), supportEmail: n(z.string()).meta({ description: 'Shown to a client on a finished project without a valid contact person' }), appShortName: n(z.string()).meta({ description: 'Short name under the installed app\'s icon; null = the brand name' }), appIconUpdatedAt: n(dt).meta({ description: 'When the installation\'s own app icon was uploaded; null = the neutral Whitespring mark. Its addresses are in /settings/public' }), appVersion: z.string().meta({ description: 'The Whitespring version this installation runs (e.g. 0.31.1)' }), healthThresholds: HealthThresholds, defaultTheme: z.string().meta({ description: 'Theme for people without their own: a preset id (`auto` follows the system) or a shared theme\'s uuid' }), version: z.number().int().meta({ description: 'Changes with every PATCH /settings; send it back to detect a concurrent change' }), ...stamps }).meta({ id: 'Settings' })
const AppIcons = z.object({ png512: z.string(), png192: z.string(), png180: z.string(), maskable512: z.string() }).meta({ description: 'Addresses of the app icon files (also the favicon); they change when the icon changes' })
export const AppIcon = z.object({ custom: z.boolean().meta({ description: 'false = the neutral Whitespring mark' }), icons: AppIcons, updatedAt: n(dt) }).meta({ id: 'AppIcon' })
export const PublicSettings = z.object({ brandName: z.string(), logoUrl: n(z.string()), primaryColor: z.string(), locale: z.string(), emailEnabled: z.boolean(), hasLegal: z.boolean().meta({ description: 'Whether /legal has a text' }), appShortName: z.string().meta({ description: 'Name under the installed app\'s icon (the brand name unless a short one is set)' }), appIcons: AppIcons, pwaWorker: z.enum(PWA_WORKER_MODES).meta({ description: 'Where the browser registers the service worker (`PWA_WORKER`): everywhere, only on devices with push on, or nowhere' }), defaultTheme: n(z.string()).meta({ description: 'The installation\'s theme for the pages before sign-in, when it is a preset id; null when it is a shared theme (those pages follow the system)' }) }).meta({ id: 'PublicSettings' })
export const Legal = z.object({ brandName: z.string(), companyName: z.string(), html: n(z.string()).meta({ description: 'Sanitised HTML; null when not configured' }), updatedAt: n(dt) }).meta({ id: 'Legal' })

/** block-editor 02: read only; what is written through the API is always `markdown`. */
const DescriptionFormat = z.enum(DESCRIPTION_FORMATS).meta({ description: '`markdown`: CommonMark + GFM, a single newline is a space. `plain`: written before v0.12.0 (or copied from a note), a single newline is a line break. Writing `description` makes it `markdown`.' })
const DescriptionHtml = n(z.string()).meta({ description: 'The description as sanitised HTML (no raw HTML, no images; task list items as disabled checkboxes); null when empty' })
export const Project = z.object({
  id, areaId: id, clientId: n(id), legalEntityId: n(id), name: z.string(), description: n(z.string()), descriptionFormat: DescriptionFormat, status: z.enum(PROJECT_STATUSES), ownerId: uid,
  startDate: n(date), dueDate: n(date), currency: z.string(), contractType: z.enum(CONTRACT_TYPES), hourBankEndMonth: n(z.string()).optional().meta({ description: 'Hour banks: last month covered (YYYY-MM, inclusive); null = no end' }), billingIncrementMinutes: z.number().int(), estimatedRemainingMinutes: n(z.number().int()),
  portalEnabled: z.boolean(), templateId: n(id).meta({ description: "The template it was created from (information only)" }), needsPreparation: z.boolean().meta({ description: 'Won from an offer without preparing it: phases and payments, no tasks yet (POST /projects/{id}/prepare)' }), clientObjective: n(z.string()), clientStatus: n(z.enum(CLIENT_STATUSES)),
  publishedObjective: n(z.string()), publishedStatus: n(z.enum(CLIENT_STATUSES)), publishedAt: n(dt), publishedBy: n(uid), version: z.number().int(), ...stamps,
  portalOpenedAt: n(dt).meta({ description: 'First time the portal was opened; with `portalEnabled` false it is paused' }), portalOpenedBy: n(uid),
  clientContactId: n(uid).meta({ description: 'Draft contact person (GET /projects/{id}/portal)' }), publishedContactId: n(uid), clientInfoBy: n(uid), clientContactBy: n(uid), clientInfoRevision: z.number().int(),
  publishedInfoPublicationId: n(id).meta({ description: 'The publication that put on the portal the «Com va» the client sees' }), publishedContactPublicationId: n(id).meta({ description: 'The same for the contact person' }),
}).meta({ id: 'Project' })
/** Budget seen by the actor: `agreedAmount` only with the finance permission. */
const BudgetView = n(z.object({ revision: z.number().int(), budgetMinutes: n(z.number().int()), effectiveDate: date, agreedAmount: n(money).optional() }))
export const Milestone = z.object({ id, projectId: id, title: z.string(), dueDate: n(date), status: z.enum(['open', 'done']), position: z.number().int(), tone: n(z.enum(PHASE_TONES)).meta({ description: 'Phase colour (`--tone-*`); null = by position' }), sharedWithClient: z.boolean(), shareDraft: n(z.boolean()).meta({ description: 'Prepared change of `sharedWithClient`, not published yet' }), shareDraftBy: n(uid), ...stamps }).meta({ id: 'Milestone' })
export const ProjectDetail = Project.extend({
  descriptionHtml: DescriptionHtml, openSuggestions: z.number().int(), openRequests: z.number().int(),
  area: z.object({ id, name: z.string(), kind: z.enum(['business', 'personal']) }),
  client: n(z.object({ id, name: z.string() })), legalEntity: n(z.object({ id, name: z.string() })),
  clientFixed: z.boolean().meta({ description: 'The client can no longer be changed or removed: the portal has been opened, or the project holds something of theirs' }),
  milestones: z.array(Milestone), members: z.array(z.object({ userId: uid, name: z.string() })), externalRefs: z.array(ExternalRef),
  budget: z.object({ initial: BudgetView, current: BudgetView }),
  portal: z.object({
    enabled: z.boolean(), clientObjective: n(z.string()), clientStatus: n(z.enum(CLIENT_STATUSES)),
    published: n(z.object({ objective: n(z.string()), status: n(z.enum(CLIENT_STATUSES)), at: dt, byName: n(z.string()) })),
  }),
}).meta({ id: 'ProjectDetail' })
export const ProjectListItem = z.object({
  id, name: z.string(), status: z.enum(PROJECT_STATUSES), dueDate: n(date), currency: z.string(), areaId: id, areaName: z.string(), areaKind: z.enum(['business', 'personal']),
  clientId: n(id), clientName: n(z.string()), ownerId: uid, ownerName: z.string(), budget: BudgetView,
  tracking: z.object({
    closedSeconds: z.number().int(), openTasks: z.number().int(), blockedTasks: z.number().int(),
    consumption: n(z.number()).meta({ description: 'Fraction of the current hour budget consumed by closed sessions (0.5 = 50 %); null without a budget' }),
  }).meta({ description: 'What the project needs at a glance: closed hours, open and blocked tasks (same numbers as GET /projects/{id}/summary)' }),
  healthLevel: n(z.enum(HEALTH_LEVELS)).meta({ description: 'Health level (on_track · at_risk · off_track · not_evaluable). By default the team\'s last stored reading (no economics); with `health=mine`, your reading evaluated now with your permissions, as GET /projects/health (cost signals only with finance). null for completed and archived projects, and for a project never evaluated' }),
}).meta({ id: 'ProjectListItem' })
export const BudgetRevision = z.object({ id, revision: z.number().int(), budgetMinutes: n(z.number().int()), effectiveDate: date, createdAt: dt, createdByName: z.string(), agreedAmount: n(money).optional(), reason: n(z.string()).optional() }).meta({ id: 'BudgetRevision' })
export const HoursSummary = z.object({
  closedSeconds: z.number().int(), provisional: z.object({ seconds: z.number().int(), runningSessions: z.number().int() }),
  budgetMinutes: n(z.number().int()), initialBudgetMinutes: n(z.number().int()), consumption: n(z.number()).meta({ description: 'Fraction of the budget consumed (0.5 = 50 %); null without a budget' }),
  deviationSeconds: n(z.number().int()), initialDeviationSeconds: n(z.number().int()), revisions: z.number().int(),
  estimatedRemainingMinutes: n(z.number().int()), forecastSeconds: n(z.number().int()),
  tasks: z.object({ open: z.number().int(), blocked: z.number().int() }).meta({ description: 'Open work: tasks that are not done or cancelled, and how many of those are blocked' }),
}).meta({ id: 'HoursSummary' })

// ---- project health (v0.30.0, project-health): the reader's reading; amounts never, economics signals only with finance
const HealthLevelE = z.enum(HEALTH_LEVELS).meta({ description: 'on_track · at_risk · off_track · not_evaluable' })
const HealthSignalE = z.enum(HEALTH_SIGNALS)
const HealthItem = z.object({
  type: z.enum(['milestone', 'request', 'task']), id, title: z.string(),
  dueDate: date.optional().meta({ description: 'Milestones: their due date' }), since: date.optional().meta({ description: 'Requests and tasks: waiting or blocked since (local date)' }),
})
export const HealthSignal = z.object({
  code: HealthSignalE,
  state: z.enum(['active', 'ok', 'not_evaluable', 'acknowledged']).meta({ description: '`acknowledged`: active, but a person acknowledged it and it does not count until `acknowledgement.until`' }),
  level: n(z.enum(['at_risk', 'off_track'])).meta({ description: 'How serious it is when active or acknowledged' }),
  reason: n(z.enum(['no_budget', 'no_progress', 'no_due_date', 'not_active', 'no_requests', 'not_hour_bank'])).meta({ description: 'Why it is not evaluable' }),
  since: n(date).meta({ description: 'The date it refers to: oldest element, last activity or due date' }),
  value: n(z.string()).meta({ description: 'Percentages with one decimal, days and counts as integers' }),
  threshold: n(z.string()),
  basis: n(z.enum(['minutes', 'amount'])).meta({ description: 'hours_budget: `minutes` (closed and running sessions over the hours budget). `amount` only in readings before v0.38.0' }),
  items: z.array(HealthItem).meta({ description: 'The elements behind it (at most 20; `value` has the count)' }),
  acknowledgement: n(z.object({
    id, reason: n(z.string()).meta({ description: 'The note: only with the finance permission (null otherwise, or without a note)' }),
    hasNote: z.boolean().meta({ description: 'Whether there is a note, for everyone' }), until: date, createdBy: uid, createdByName: z.string(), createdAt: dt,
  })),
}).meta({ id: 'HealthSignal' })
export const ProjectHealth = z.object({
  projectId: id, name: z.string(), ownerId: uid,
  level: n(HealthLevelE).meta({ description: 'null: completed or archived projects have no health (and no signals)' }),
  since: n(dt).meta({ description: 'When the level last changed; null when this reading differs from the team one (it adds economics)' }),
  progress: n(z.object({ doneMinutes: z.number().int(), totalMinutes: z.number().int(), unestimatedTasks: z.number().int() })).meta({ description: 'Estimate of done tasks over the estimate of tasks not cancelled; null without any estimate' }),
  notEvaluable: z.number().int().meta({ description: 'Signals that cannot be judged (unknown is not healthy)' }),
  signals: z.array(HealthSignal),
}).meta({ id: 'ProjectHealth' })
export const HealthPortfolioRow = ProjectHealth.extend({
  ownerName: z.string(), clientId: n(id), clientName: n(z.string()),
  signals: z.array(HealthSignal.omit({ items: true })).meta({ description: 'The signals without their elements (GET /projects/{id}/health has them), worst first: counting serious, counting, acknowledged, not evaluable (the project not being active first), fine; ties in the fixed order of the eight signals' }),
}).meta({ id: 'HealthPortfolioRow' })
/** GET /projects/{id}: the project and, at a glance, the reader's health (the level the projects list shows). */
export const ProjectWithHealth = ProjectDetail.extend({
  healthLevel: n(HealthLevelE).optional().meta({ description: 'Only with `health=true`. Your health reading, evaluated now with your permissions: the same level as GET /projects?health=mine and GET /projects/health (cost signals only with finance). null for completed and archived projects' }),
  healthSignal: n(HealthSignalE).optional().meta({ description: 'Only with `health=true`. The main reason: the first signal that counts (a serious one, off track, before the others), as the first reason of the portfolio row; null when none counts' }),
}).meta({ id: 'ProjectWithHealth' })
export const HealthPortfolio = z.object({
  items: z.array(HealthPortfolioRow), nextCursor: n(z.string()).meta({ description: 'Pass as `cursor` for the next page; null on the last one' }),
  counts: z.object({ off_track: z.number().int(), at_risk: z.number().int(), not_evaluable: z.number().int(), on_track: z.number().int() })
    .meta({ description: 'Projects of each level matching every filter but `level`, across all the pages (not only this one)' }),
  total: z.number().int().meta({ description: 'Projects matching every filter, across all the pages' }),
}).meta({ id: 'HealthPortfolio' })
export const HealthChange = z.object({
  id, from: n(HealthLevelE).meta({ description: 'null: the first reading' }), to: HealthLevelE, at: dt,
  signals: z.array(z.object({ code: HealthSignalE, level: z.enum(['at_risk', 'off_track']) })).meta({ description: 'The signals that counted (team reading: never economics)' }),
}).meta({ id: 'HealthChange' })

export const Task = z.object({
  id, projectId: id, milestoneId: n(id), parentId: n(id), title: z.string(), description: n(z.string()), descriptionFormat: DescriptionFormat, status: z.enum(TASK_STATUSES), priority: z.enum(TASK_PRIORITIES),
  assigneeId: n(uid), reviewerId: n(uid).meta({ description: 'Who reviews it (optional)' }), estimateMinutes: n(z.number().int()), dueDate: n(date), goalId: n(id).meta({ description: 'The goal it helps with' }), statusChangedAt: dt.meta({ description: 'When its status last changed' }),
  afterTaskId: n(id).meta({ description: 'Due after this task of the project (finish → start)' }), lagMinDays: n(z.number().int()).meta({ description: 'Working days after it; null with afterTaskId = open lag («per programar»)' }),
  lagMaxDays: n(z.number().int()).meta({ description: 'Upper limit of a range (only warns)' }), parallel: z.boolean().meta({ description: 'Runs in parallel: no conflict in Today with another parallel task' }),
  paymentId: n(id).meta({ description: 'Waits for this payment of the project (warns, never blocks)' }), version: z.number().int(), ...stamps,
}).meta({ id: 'Task' })
export const TaskDetail = Task.extend({
  projectName: z.string(), descriptionHtml: DescriptionHtml,
  subtasks: z.array(z.object({ id, title: z.string(), status: z.enum(TASK_STATUSES) })),
  loggedMinutes: z.number().int().meta({ description: 'Minutes in closed sessions, everyone\'s (a running session is not counted)' }),
  overEstimate: z.boolean().meta({ description: 'More minutes logged than estimated (the board\'s rule); false without an estimate (null), while an estimate of 0 is one: any logged minute is over it' }),
  upcomingBlocks:z.array(z.object({ id, userId: uid, userName: z.string(), startsAt: dt, endsAt: dt })).meta({ description: 'The next 5 planned blocks for this task (not yet ended)' }),
  openSuggestions: z.number().int().meta({ description: 'Open description suggestions from agents' }),
  openRequests: z.number().int().meta({ description: 'Requests to an agent from the editor not answered yet' }),
}).meta({ id: 'TaskDetail' })
export const TaskListItem = z.object({
  id, title: z.string(), status: z.enum(TASK_STATUSES), priority: z.enum(TASK_PRIORITIES), dueDate: n(date), estimateMinutes: n(z.number().int()),
  assigneeId: n(uid), assigneeName: n(z.string()), projectId: id, projectName: z.string(), milestoneId: n(id), parentId: n(id), version: z.number().int(),
  loggedMinutes: z.number().int().meta({ description: 'Minutes in closed sessions, everyone\'s (a running session is not counted)' }),
  overEstimate: z.boolean().meta({ description: 'More minutes logged than estimated (the board\'s rule); false without an estimate (null), while an estimate of 0 is one: any logged minute is over it' }),
  subtasks: n(z.object({ done: z.number().int(), total: z.number().int() })).meta({ description: 'Its subtasks (done of all); null without any' }),
}).meta({ id: 'TaskListItem' })
export const TaskListPage = z.object({
  items: z.array(TaskListItem), nextCursor: n(z.string()).meta({ description: 'Pass as `cursor` for the next page; null on the last one' }),
  total: z.number().int().meta({ description: 'Visible tasks matching every filter, across all the pages' }),
}).meta({ id: 'TaskListPage' })
export const CreatedTasks = z.array(z.object({ id, title: z.string() })).meta({ id: 'CreatedTasks' })
export const BulkTaskResults = z.object({
  results: z.array(z.object({
    id, ok: z.boolean(),
    version: z.number().int().optional().meta({ description: 'The new version, when ok' }),
    code: z.enum(['stale', 'not_found', 'forbidden', 'invalid_user']).optional().meta({ description: 'Why this task was not changed, when not ok' }),
  })).meta({ description: 'One per task, in the order sent' }),
}).meta({ id: 'BulkTaskResults' })

/** Task and project labels are null when the actor can no longer see that task (history is kept). */
export const TimeEntry = z.object({
  id, userId: uid, taskId: n(id), taskTitle: n(z.string()), projectId: n(id), projectName: n(z.string()), startedAt: dt, endedAt: n(dt),
  durationSeconds: n(z.number().int()), source: z.enum(['timer', 'manual']), billable: z.boolean(), note: n(z.string()), needsReview: z.boolean(),
  locked: z.boolean().meta({ description: 'In a closed month (month close): it cannot be changed until the month is reopened' }),
}).meta({ id: 'TimeEntry' })
export const ProjectTimeEntry = TimeEntry.extend({
  userName: z.string(),
  cost: n(z.object({
    known: z.boolean(),
    reason: n(z.enum(['no_rate', 'currency_mismatch', 'personal', 'open'])).meta({ description: 'Why the labour cost is unknown (same reasons as the finance summary); null when known' }),
  })).optional().meta({ description: 'Only with the finance permission: whether this closed session\'s labour cost is known (no amounts). Null for a running session' }),
  price: n(z.object({ known: z.boolean() })).optional().meta({ description: 'Only with the finance permission, on an hourly project: whether this billable, closed session has an hourly price on its day (unpriced sessions make the accrued amount partial). Null when it does not apply (not hourly, not billable, running)' }),
}).meta({ id: 'ProjectTimeEntry' })
export const WorkedTimeRow = z.object({
  index: z.number().int().meta({ description: 'Position of the row in the request' }), date: z.string(), minutes: z.number().int(),
  startedAt: n(dt).meta({ description: 'Where the session goes; null when the row does not fit' }), endedAt: n(dt),
  error: n(z.object({ code: z.enum(['no_gap', 'crosses_midnight', 'future_interval', 'overlap', 'invalid_interval']), largestGapMinutes: z.number().int().optional().meta({ description: 'no_gap: the largest free gap of that day' }) })),
}).meta({ id: 'WorkedTimeRow' })
/** Moving a project to another area (project-area): the preview (`preview`), and the moved project when it ran. */
export const ProjectMove = z.object({
  from: z.object({ id, name: z.string(), kind: z.enum(['business', 'personal']) }),
  to: z.object({ id, name: z.string(), kind: z.enum(['business', 'personal']), visibility: z.enum(['members', 'all_internal']) }),
  losing: z.array(z.object({ userId: uid, name: z.string(), openTasks: z.number().int(), futureBlocks: z.number().int(), rules: z.number().int(), timerRunning: z.boolean() })).meta({ description: 'Who will no longer see it, and what of theirs is cleaned up' }),
  gaining: z.object({ everyone: z.boolean(), people: z.array(z.object({ userId: uid, name: z.string() })) }),
  removedMembers: z.number().int(), removedGoalLinks: z.number().int(),
  blockers: z.array(z.object({ code: z.enum(['timer_running', 'portal_open', 'others_time', 'has_expenses']), userId: uid.optional(), name: z.string().optional(), taskTitle: n(z.string()).optional() })).meta({ description: 'Why it cannot move now; empty when it can' }),
  project: Project.optional().meta({ description: 'Only when it moved (not with `preview`)' }),
}).meta({ id: 'ProjectMove' })
export const WorkedTimeBatch = z.object({
  preview: z.boolean(), totalMinutes: z.number().int(), rows: z.array(WorkedTimeRow),
  entries: z.array(TimeEntry).meta({ description: 'The sessions added; empty for a preview' }),
}).meta({ id: 'WorkedTimeBatch' })
export const Timer = z.object({
  current: n(TimeEntry), last: n(TimeEntry), longRunning: z.boolean(), serverNow: dt,
  hourBank: n(z.object({ month: z.string(), remainingSeconds: z.number().int(), overSeconds: z.number().int() })).meta({ description: 'The running session\'s project is an hour bank: what is left this month from closed sessions (the running one is not counted)' }),
}).meta({ id: 'Timer' })
export const TimerStopped = z.object({ stopped: n(TimeEntry) }).meta({ id: 'TimerStopped' })
export const DailyTotals = z.object({ timezone: z.string(), days: z.array(z.object({ date, seconds: z.number().int() })), totalSeconds: z.number().int() }).meta({ id: 'DailyTotals' })

export const PlannedBlock = z.object({
  id, userId: uid, userName: z.string(), taskId: n(id), taskTitle: n(z.string()), projectId: n(id), projectName: n(z.string()),
  startsAt: dt, endsAt: dt, displayTz: z.string(), note: n(z.string()), version: z.number().int(),
}).meta({ id: 'PlannedBlock' })
export const PlannedBlockSaved = PlannedBlock.extend({
  overlaps: z.array(id).meta({ description: 'Overlapping blocks the actor can see' }), hasOverlap: z.boolean().meta({ description: 'True also when the overlap is with something the actor cannot see' }),
  overlapsBusy: z.boolean().meta({ description: 'The block falls on busy time of the person\'s connected calendar (allowed, warned)' }),
}).meta({ id: 'PlannedBlockSaved' })
export const BusyInterval = z.object({ startsAt: dt, endsAt: dt, tentative: z.boolean() }).meta({ id: 'BusyInterval' })
export const BlockConflicts = z.object({
  startsAt: dt, endsAt: dt,
  overlaps: z.array(z.object({ blockId: id, startsAt: dt, endsAt: dt })).meta({ description: 'Visible blocks of the person in the interval, clipped to it' }),
  hasOverlap: z.boolean().meta({ description: 'True also when the overlap is with something the actor cannot see' }),
  busy: z.array(z.object({ startsAt: dt, endsAt: dt })).meta({ description: 'Busy time of the connected calendar, clipped (no titles)' }),
}).meta({ id: 'BlockConflicts' })
export const RemainingMoved = z.object({
  cut: PlannedBlockSaved.meta({ description: 'The block, now ending at the current minute' }),
  moved: n(PlannedBlockSaved).meta({ description: 'The new block with the rest; null with `drop`' }),
}).meta({ id: 'RemainingMoved' })
export const PlanningLoad = z.object({
  from: date, to: date, timezone: z.string(),
  people: z.array(z.object({ userId: uid, userName: z.string(), days: z.array(z.object({ date, minutes: z.number().int() })) })),
}).meta({ id: 'PlanningLoad', description: 'Planned minutes per person and local day; only blocks the caller may see count' })
export const Attention = z.object({
  requests: z.number().int().meta({ description: 'New client requests in visible projects' }),
  proposals: z.number().int().meta({ description: 'Pending proposals waiting for a decision' }),
  conversations: z.number().int().meta({ description: 'Conversations with unread messages' }),
}).meta({ id: 'Attention' })

export const NextStepState = z.enum(['overdue', 'today', 'upcoming']).meta({ description: 'Against today in the installation time zone' })
export const NextStep = z.object({
  id, clientId: id, clientName: z.string(), clientStage: ClientStage.meta({ description: 'The client\'s stage now (v0.38.0)' }), title: z.string(), assigneeId: uid, assigneeName: z.string(), dueDate: date,
  dueTime: n(z.string()).meta({ description: 'Local HH:MM in the installation time zone' }), status: z.enum(['open', 'done', 'cancelled']), state: n(NextStepState),
  group: n(z.enum(['overdue', 'today', 'this_week', 'next_week', 'later'])).meta({ description: 'Open steps only (v0.38.0): overdue, today, the rest of this week (to Sunday), next week (Monday to Sunday) or later' }),
  daysLate: z.number().int().meta({ description: 'Days past its date, for an open overdue step; 0 otherwise (v0.38.0)' }),
  doneAt: n(dt).meta({ description: 'When it was done or cancelled' }), activityId: n(id), taskId: n(id), cancelReason: n(z.string()), version: z.number().int(), ...stamps,
}).meta({ id: 'NextStep' })

const GoalProgress = z.object({ done: z.number().int(), total: z.number().int() }).meta({ description: 'By the goal\'s measure: count of target, done of linked items and tasks, or done of 1' })
export const Goal = z.object({
  id, scope: z.enum(['company', 'personal']), ownerId: uid, ownerName: z.string(), title: z.string(), description: n(z.string()), descriptionHtml: n(z.string()),
  period: z.enum(['week', 'month']), startsOn: date, endsOn: date, measure: z.enum(['counter', 'items', 'binary']), target: n(z.number().int()), count: z.number().int(), doneAt: n(dt),
  progress: n(GoalProgress).meta({ description: 'null: nothing to measure yet (no linked items or tasks) — never 0 %' }), reached: z.boolean(),
  status: z.enum(['open', 'closed']), state: z.enum(['upcoming', 'open', 'to_close', 'closed']).meta({ description: '`to_close`: open and its period is over; nothing closes itself' }),
  outcome: n(z.enum(['achieved', 'partial', 'missed', 'dropped'])), closeNote: n(z.string()), closedAt: n(dt), closedByName: n(z.string()),
  repeats: z.boolean(), carriedFromId: n(id), carriedToId: n(id), archivedAt: n(dt),
  canManage: z.boolean().meta({ description: 'Whether the caller may edit, close, carry or archive it' }), version: z.number().int(), ...stamps,
}).meta({ id: 'Goal' })
export const GoalDetail = Goal.extend({
  items: z.array(z.object({ id, title: z.string(), status: z.enum(['open', 'done', 'missed']), day: n(date), ownerId: uid, ownerName: z.string() })).meta({ description: 'Quick-list items linked to it (their title and state are shared by linking)' }),
  tasks: z.array(z.object({ id, title: z.string(), status: z.enum(TASK_STATUSES), projectId: id, projectName: z.string(), assigneeId: n(uid), dueDate: n(date) })).meta({ description: 'Linked tasks the caller can see' }),
}).meta({ id: 'GoalDetail' })

const GoalCounts = z.object({ achieved: z.number().int(), partial: z.number().int(), missed: z.number().int(), dropped: z.number().int(), toClose: z.number().int(), open: z.number().int() })
const SummaryItems = z.object({ done: z.number().int().meta({ description: 'Items done in the period' }), missed: z.number().int().meta({ description: 'Repetitions of the period replaced before being done' }), waiting: z.number().int().meta({ description: 'Items waiting for a decision now' }) })
export const GoalSummary = z.object({
  period: z.enum(['week', 'month']), startsOn: date, endsOn: date, scope: z.enum(['company', 'personal']), goals: z.array(Goal), counts: GoalCounts,
  items: n(SummaryItems).meta({ description: 'Personal only: my quick list in the period (deleted items are not counted: nothing of them is kept)' }),
  dismissed: z.boolean().meta({ description: 'I closed its card on Today' }),
}).meta({ id: 'GoalSummary' })
export const DueSummary = z.object({
  period: z.enum(['week', 'month']), startsOn: date, endsOn: date,
  company: z.object({ counts: GoalCounts, goals: z.number().int() }), personal: n(z.object({ counts: GoalCounts, goals: z.number().int(), items: SummaryItems })),
}).meta({ id: 'DueSummary' })

export const RepeatRule = z.object({
  freq: z.enum(['daily', 'weekdays', 'weekly', 'monthly', 'quarterly', 'yearly']),
  interval: z.number().int().min(1).max(12).meta({ description: 'Every N days, weeks, months, quarters or years' }),
  weekdays: z.array(z.number().int().min(1).max(7)).min(1).max(7).optional().meta({ description: 'ISO weekdays (1 = Monday) for weekly' }),
  monthDay: z.union([z.number().int().min(1).max(31), z.literal('last')]).optional().meta({ description: 'Day of the month (clipped to its last day) or `last`, for monthly, quarterly and yearly; default the first day\'s' }),
}).meta({ id: 'RepeatRule' })

export const QuickSeries = z.object({
  id, title: z.string(), note: n(z.string()), rule: RepeatRule, startsOn: date, lastOn: n(date).meta({ description: 'The last occurrence created' }),
  clientId: n(id), projectId: n(id), stoppedAt: n(dt), version: z.number().int(), ...stamps,
}).meta({ id: 'QuickSeries' })

export const QuickItem = z.object({
  id, title: z.string(), note: n(z.string()), noteHtml: n(z.string()).meta({ description: 'The note rendered from Markdown, without raw HTML or images' }),
  day: n(date).meta({ description: 'The civil day it belongs to; null = no day' }), plannedOn: n(date).meta({ description: 'The first day it was planned for' }),
  status: z.enum(['open', 'done', 'missed']).meta({ description: '`missed`: a repetition replaced by the next one before it was done' }), doneOn: n(date), doneAt: n(dt),
  carriedDays: z.number().int().meta({ description: 'Days an open item of a past day has carried over to today (today − day); 0 otherwise' }),
  client: n(z.object({ id, name: z.string() })), project: n(z.object({ id, name: z.string() }).meta({ description: 'Only while the owner can see the project' })),
  taskId: n(id).meta({ description: 'The task it became' }),
  goal: n(z.object({ id, title: z.string(), scope: z.enum(['company', 'personal']) })).meta({ description: 'The goal it helps with; linking it to a company goal shares its title and state there' }),
  series: n(z.object({ id, rule: RepeatRule, version: z.number().int() })).meta({ description: 'The active series this item repeats from' }),
  occurrenceOn: n(date).meta({ description: 'The day of this repetition' }),
  version: z.number().int(), ...stamps,
}).meta({ id: 'QuickItem', description: 'An item of the caller\'s private quick list' })

export const QuickList = z.object({
  today: date,
  decide: z.array(QuickItem).meta({ description: 'Open items carried over 5 days or more: they wait for a decision (plan, no day or delete)' }),
  days: z.array(z.object({ day: date, items: z.array(QuickItem), upcoming: z.array(z.object({ seriesId: id, title: z.string() })).meta({ description: 'Repetitions planned for that day, not created yet' }) })).meta({ description: 'Today (with what carried over and what was done today) and the next 7 days' }),
  later: z.array(QuickItem).meta({ description: 'Open items for a day after the next 7' }),
  noDay: z.array(QuickItem),
}).meta({ id: 'QuickList' })

const TodayNow = z.object({
  kind: z.enum(['running', 'block', 'busy', 'suggest', 'empty']).meta({ description: 'running: the timer is open · block: a block in progress, no timer · busy: the connected calendar is busy now (taskId = what to do after) · suggest: nothing planned now (taskId = suggestion) · empty' }),
  taskId: n(id), since: n(dt).meta({ description: 'When the timer started (running)' }), blockId: n(id).meta({ description: 'The block in progress, if any' }),
  busyUntil: n(dt).meta({ description: 'End of the busy time going on now, if any' }),
})
const TodayAttentionItem = z.object({
  kind: z.enum(['project_health', 'proposal', 'request', 'blocked', 'prepare_project']).meta({ description: 'project_health: a project I own that is off track (high) or at risk (mid); `id` is the project, `title` its name · prepare_project: a project I own won without preparing it, starting within 14 days (high once started); `id` is the project (POST /projects/{id}/prepare) · proposal: waits for my decision · request: new client request · blocked: a blocked task I am assigned or own the project of' }),
  id, title: z.string(), projectName: n(z.string()), since: n(dt).meta({ description: 'project_health: since its level' }), severity: z.enum(['high', 'mid', 'low']),
  signal: n(HealthSignalE).meta({ description: 'project_health: its most serious counting signal (team reading, never economics); null for the other kinds' }),
})
const TodayBlock = PlannedBlock.extend({
  taskStatus: n(z.enum(TASK_STATUSES)),
  movable: z.boolean().meta({ description: 'Not started and its task not done: it may move' }),
  resizable: z.boolean().meta({ description: 'Not over and its task not done: its end may change' }),
})
const TodayTask = z.object({
  id, title: z.string(), projectId: id, projectName: z.string(), status: z.enum(TASK_STATUSES), priority: z.enum(TASK_PRIORITIES),
  dueDate: n(date), due: n(z.enum(['overdue', 'today', 'later'])), version: z.number().int(),
  blockId: n(id).meta({ description: 'The pending block today, else the last one that passed' }), blockStartsAt: n(dt),
  blockPast: z.boolean().meta({ description: 'Its block today is over and the task is not done: reschedule it' }),
})
const dayFields = {
  serverNow: dt.meta({ description: 'Server clock: the browser draws the clock and the timer from it' }),
  now: TodayNow, next: n(z.object({ kind: z.enum(['block', 'busy']), startsAt: dt, endsAt: dt, blockId: n(id) })).meta({ description: 'The next commitment: the first start after now among pending blocks and busy time' }),
  hours: z.object({
    workdayMinutes: n(z.number().int()).meta({ description: 'Available today (schedule − holidays − absences); null = no schedule: unknown, never 0' }),
    plannedMinutes: z.number().int().meta({ description: 'Sum of my blocks today (overlaps twice)' }),
    pendingSpanMinutes: z.number().int().meta({ description: 'Clock time covered by pending blocks from now (overlaps once)' }),
    registeredMinutes: z.number().int().meta({ description: 'My sessions today, the open one up to now' }),
  }),
  attention: z.array(TodayAttentionItem).meta({ description: 'What needs me, worst first (high, mid, low; then the oldest): the first 5 projects at risk, 20 proposals, 20 requests, 50 blocked. Due tasks are in `tasks`, not here' }),
  attentionTotal: z.number().int(),
  timeline: z.object({
    from: dt, to: dt,
    blocks: z.array(TodayBlock),
    sessions: z.array(z.object({ taskId: n(id), taskTitle: n(z.string()), startsAt: dt, endsAt: n(dt).meta({ description: 'null = the timer is open' }) })),
    busy: z.array(BusyInterval),
  }).meta({ description: 'The day: span (8:00–19:00 local, widened to fit), my blocks, my sessions and busy time' }),
  conflicts: z.array(z.object({ kind: z.enum(['busy', 'block']), startsAt: dt, endsAt: dt, blockIds: z.array(id) })).meta({ description: 'Pending blocks (tasks not done) that overlap busy time or each other' }),
  tasks: z.array(TodayTask).meta({ description: 'My open, not blocked tasks due up to today or with a block today, by urgency: overdue → today → block time → none; then priority' }),
  toSchedule: z.array(id).meta({ description: 'Ids from `tasks` with no pending block today and none on a later day' }),
  week: z.object({
    days: z.array(z.object({ date, plannedMinutes: z.number().int(), workdayMinutes: n(z.number().int()), holiday: n(z.string()), absent: z.boolean() })).meta({ description: 'Monday to Friday of this week' }),
    lastWeek: n(z.object({ tasksDone: z.number().int(), registeredMinutes: z.number().int(), goalsClosed: z.number().int() })),
  }),
}
export const TodayTeam = z.object({
  date,
  people: z.array(z.object({
    userId: uid, name: z.string(), plannedMinutes: z.number().int(), workdayMinutes: n(z.number().int()).meta({ description: 'Available today; null = no schedule (unknown, never 0)' }),
    absent: z.boolean(), holiday: z.boolean(),
    state: z.enum(['off', 'unknown', 'over', 'free', 'ok']).meta({ description: 'off: absent, holiday or no hours · unknown: no schedule · over: more planned than available · free: an hour or more unplanned · ok' }),
  })),
  overloaded: z.number().int(),
}).meta({ id: 'TodayTeam' })
export const TreeSpecies = z.enum(TREE_SPECIES).meta({ id: 'TreeSpecies', description: 'The species of a work tree: only how it is drawn' })
const treeSeed = z.number().int().meta({ description: 'Stable per person: always the same tree shape' })
const treeLevelNumber = z.number().int().min(1).max(10).meta({ description: 'Level 1–10; each starts at 0, 5, 25, 75, 200, 500, 1.000, 2.000, 4.000 and 8.000 h' })
export const SharedTree = z.object({ species: TreeSpecies, level: treeLevelNumber, seed: treeSeed }).meta({ id: 'SharedTree', description: 'What the team sees of a person\'s work tree' })
export const TeamTree = z.object({ person: z.object({ id: uid, name: z.string() }), me: z.boolean(), tree: SharedTree }).meta({ id: 'TeamTree' })
export const WorkTree = z.object({
  species: TreeSpecies,
  totalMinutes: z.number().int().meta({ description: 'All my registered work up to now (the open session included), except my personal area' }),
  todayMinutes: z.number().int().meta({ description: 'Of which, today in the installation time zone: one fresh leaf per 15 minutes' }),
  level: treeLevelNumber,
  levelFromMinutes: z.number().int().meta({ description: 'Where this level starts' }),
  nextLevelMinutes: n(z.number().int()).meta({ description: 'Where the next level starts; null on the last one' }),
  growth: z.number().min(0).max(1).meta({ description: 'How grown the tree is, 0…1: each level an equal step' }),
  growingNow: z.boolean().meta({ description: 'My timer is running on work that counts: the tree grows minute by minute' }),
  seed: treeSeed,
}).meta({ id: 'WorkTree', description: 'L\'arbre de la feina: my registered hours at the company as a tree that grows in ten levels. Only mine' })

const CardPerson = z.object({ id: uid, name: z.string() })
export const WellDoneCard = z.object({
  id, body: z.string().meta({ description: 'Plain text' }), version: z.number().int(), createdAt: dt,
  author: CardPerson,
  recipient: n(CardPerson).meta({ description: 'Who it is for; null = about the project in general' }),
  project: n(z.object({ id, name: z.string() })).meta({ description: 'Null when it has none, or when I do not see that project any more' }),
  place: n(z.enum(['pending', ...CARD_PLACES])).meta({ description: 'What I did with it. pending: for me, not decided · tree: hung for others to see · mine: kept only for me · none: not taken, or discarded · null: it is for someone else' }),
  placedAt: n(dt).meta({ description: 'When I put it there; null = I do not have it' }),
  delivery: n(z.enum(['delivered', 'hung'])).meta({ description: 'Only for its author, when it is for someone: whether that person hung it' }),
  canEdit: z.boolean(), canWithdraw: z.boolean(),
}).meta({ id: 'WellDoneCard', description: 'A «cosa ben feta»: a short recognition for a person, about a project, or both' })

const base64 = (max: number) => z.base64().min(16).max(max)
export const LockedKey = z.object({
  salt: base64(64), iterations: z.number().int().min(KEY_ITERATIONS).max(10_000_000), key: base64(128),
}).meta({ id: 'LockedKey', description: 'A key encrypted in the browser with one derived from a secret (PBKDF2-SHA-256, AES-256-GCM)' })
export const PrivateVault = z.object({ id, byPassword: LockedKey, byRecovery: LockedKey, version: z.number().int(), changedAt: dt.meta({ description: 'The last change of it or of any of its notes' }) }).meta({ id: 'PrivateVault' })
export const Ciphertext = base64(2000).meta({ description: 'Encrypted in the browser (AES-256-GCM), in base64: the server cannot read it' })
export const PrivateNote = z.object({ id, ciphertext: Ciphertext, version: z.number().int(), createdAt: dt }).meta({ id: 'PrivateNote' })

export const Today = z.object({
  ...dayFields,
  tree: n(WorkTree).meta({ description: 'My work tree (v0.42.0); null for agents' }),
  wellDone: n(z.object({
    daily: n(z.object({ card: n(WellDoneCard), noteId: n(id) })).meta({ description: 'The card of the day: one of mine from over a week ago, the same until tomorrow. Of a private note, only `noteId`: the server cannot read it' }),
    week: n(z.object({ cards: z.array(WellDoneCard) })).meta({ description: 'Only on Fridays, until I close it: what I was sent this week' }),
  })).meta({ description: '«Coses ben fetes» (v0.49.0); null for agents and for whoever hid it' }),
  today: date, timezone: z.string(), blocks: z.array(PlannedBlock), due: z.array(TaskListItem),
  blocked: z.array(z.object({ id, title: z.string(), projectId: id, projectName: z.string(), assigneeId: n(uid) })), timer: Timer,
  nextSteps: z.array(NextStep).meta({ description: 'My open next steps with clients: overdue, today and the next 7 days' }),
  upcoming: z.array(TaskListItem).meta({ description: 'My open tasks due from tomorrow to 14 days ahead, by due date (at most 50)' }),
  stepDays: z.array(NextStep).meta({ description: 'My open next steps with clients up to 14 days ahead, by date: the overdue ones, today\'s and the coming days (at most 50 of each)' }),
  summary: z.object({
    overdue: z.number().int().meta({ description: 'My open tasks due before today' }),
    dueToday: z.number().int(), upcoming: z.number().int().meta({ description: 'Due in the next 7 days, after today' }),
    stepsOverdue: z.number().int().meta({ description: 'My next steps with clients past their date' }),
    plannedMinutes: z.number().int().meta({ description: 'Sum of my blocks today (overlaps counted twice)' }),
    coveredMinutes: z.number().int().meta({ description: 'Clock time my blocks cover today (overlaps once)' }),
    overlaps: z.array(z.object({ firstId: id, secondId: id, minutes: z.number().int() })).meta({ description: 'Pairs of my blocks today that overlap, and by how many minutes' }),
    dueTotal: z.number().int().meta({ description: 'All my open tasks due up to 7 days ahead; `due` lists the first 20 of each horizon (overdue, today, the coming days)' }),
    stepsTotal: z.number().int().meta({ description: 'All my open next steps up to 7 days ahead; `nextSteps` lists the first 50' }),
    upcomingTotal: z.number().int().meta({ description: 'All my open tasks due from tomorrow to 14 days ahead; `upcoming` lists the first 50' }),
    stepDaysTotal: z.number().int().meta({ description: 'All my open next steps up to 14 days ahead (overdue included); `stepDays` is a sample' }),
    stepDaysAheadTotal: z.number().int().meta({ description: 'Of which, from tomorrow to 14 days ahead' }),
    blockedTotal: z.number().int().meta({ description: 'All blocked tasks I am assigned or own the project of; `blocked` lists the first 50' }),
    proposalsToApprove: z.number().int().meta({ description: 'Proposals waiting for my decision (all of them, not a page)' }),
    newRequests: z.number().int().meta({ description: 'New client requests on projects I can see (all of them)' }),
    projectsAtRisk: z.number().int().meta({ description: 'Projects I own and see whose health is at_risk or off_track (all of them; `attention` lists the first 5)' }),
    horizon: z.object({ yesterday: date, today: date, tomorrow: date, week: date }).meta({ description: 'Civil dates of each horizon: overdue = up to yesterday, today, the coming days = tomorrow to week' }),
  }),
}).meta({ id: 'Today' })

export const CostRate = z.object({ id, userId: n(uid), hourlyAmount: money, currency: z.string(), validFrom: date, validTo: n(date), version: z.number().int(), createdBy: uid, ...stamps }).meta({ id: 'CostRate' })
export const CostRateListItem = z.object({ id, userId: n(uid), userName: n(z.string()), hourlyAmount: money, currency: z.string(), validFrom: date, validTo: n(date), version: z.number().int() }).meta({ id: 'CostRateListItem' })
export const HourlyRate = z.object({ id, hourlyAmount: money, validFrom: date, validTo: n(date), version: z.number().int() }).meta({ id: 'HourlyRate', description: 'Hourly price of an hourly project, net, in the project currency' })
const PriceAt = z.object({ hourlyAmount: money, validFrom: date })
export const HourlyPrices = z.object({
  currency: z.string().meta({ description: 'The installation currency: prices are inherited only by projects in it; a price set in another one (before the currency changed) counts as none' }),
  company: n(PriceAt).meta({ description: 'The company price in force; null = none' }),
  previous: n(PriceAt).meta({ description: 'The company price before it' }),
  version: z.number().int().meta({ description: 'The company price version, for PUT /hourly-prices/company' }),
  clients: z.array(z.object({
    clientId: id, clientName: z.string(),
    hourlyAmount: n(money).meta({ description: 'Own price; null = the company one' }), validFrom: n(date),
    openProjects: z.number().int().meta({ description: 'Draft, active or on-hold projects of this client you can see' }),
    version: z.number().int().meta({ description: 'This client\'s price version, for PUT /clients/{id}/hourly-price' }),
  })),
}).meta({ id: 'HourlyPrices', description: 'Hourly prices new projects inherit (client → company); existing projects never change' })
export const HourlyPriceSet = z.object({
  unchanged: z.boolean().meta({ description: 'true = same as the price in force: nothing written' }),
  hourlyAmount: n(money), validFrom: n(date), version: z.number().int(),
}).meta({ id: 'HourlyPriceSet' })
const HealthLevelSlim = z.enum(['ok', 'at_risk', 'off_track'])
const TeamTask = z.object({
  id, title: z.string(), status: z.enum(['pending', 'ready', 'in_progress', 'blocked', 'in_review']), dueDate: n(date), overdue: z.boolean(),
  project: z.object({ id, name: z.string(), status: z.enum(['active', 'on_hold', 'draft']) }),
  assignee: n(z.object({ id: uid, name: z.string() })), reviewer: n(z.object({ id: uid, name: z.string() })),
  toReview: z.boolean().meta({ description: 'In review and on the reviewer\'s row' }),
})
export const TaskTeam = z.object({
  today: date, weekStart: date,
  issues: z.number().int().meta({ description: 'Open tasks overdue or blocked (all of them, whatever the filter)' }),
  rows: z.array(z.object({
    person: n(z.object({ id: uid, name: z.string(), kind: z.enum(['person', 'agent']) })).meta({ description: 'null = no assignee' }),
    tree: n(SharedTree).meta({ description: 'Their work tree (v0.44.0); null when they hide it, for agents and for no assignee' }),
    me: z.boolean(), doneThisWeek: z.number().int(), todo: z.array(TeamTask), doing: z.array(TeamTask),
  })),
}).meta({ id: 'TaskTeam' })
export const ProjectsTimeline = z.object({
  today: date,
  items: z.array(z.object({
    id, name: z.string(), status: z.enum(['active', 'on_hold', 'draft']), startDate: n(date), dueDate: n(date),
    client: n(z.object({ id, name: z.string() })),
    tasks: z.object({ done: z.number().int(), total: z.number().int().meta({ description: 'Not cancelled; 0 = no tasks (no percentage, never 0 %)' }) }),
    overdueDays: n(z.number().int()).meta({ description: 'Days past the due date with open tasks; null otherwise' }),
    blockedTasks: z.number().int(),
    healthLevel: n(z.enum(['on_track', 'at_risk', 'off_track', 'not_evaluable'])).meta({ description: 'The team\'s stored reading; null for drafts or before the first reading' }),
  })),
}).meta({ id: 'ProjectsTimeline' })
export const ProjectTracking = z.object({
  projectId: id, version: z.number().int(), contractType: z.enum(['hourly', 'fixed_price', 'hour_bank']), currency: z.string(),
  today: date, startDate: n(date), dueDate: n(date),
  counter: z.object({
    usedMinutes: z.number().int().meta({ description: 'Closed sessions + the ones running now' }),
    runningMinutes: z.number().int().meta({ description: 'Of which, sessions running now' }),
    budgetMinutes: n(z.number().int()).meta({ description: 'Hours budget in force (minutes); null = none' }),
    warnMinutes: n(z.number().int()).meta({ description: 'The Avís mark: 80 % of the budget' }),
    percent: n(z.string()).meta({ description: 'Used over budget, floored to one decimal («78.3»); null without a budget' }),
    level: n(HealthLevelSlim).meta({ description: 'ok under 80 %, at_risk (Avís) from 80 %, off_track (En risc) from 100 %' }),
  }),
  weeks: z.array(z.object({ weekStart: date, minutes: z.number().int(), cumulativeMinutes: z.number().int() }))
    .meta({ description: 'Weekly accumulation (ISO weeks, Monday) up to this week, the latest 26 at most' }),
  people: z.array(z.object({ userId: uid, name: z.string(), minutes: z.number().int(), running: z.boolean() })),
  budget: n(z.object({ revision: z.number().int(), budgetMinutes: n(z.number().int()), effectiveDate: date })),
  hasSessions: z.boolean().meta({ description: 'Any session at all: a budget change then needs a reason and makes a new revision' }),
  history: z.array(z.object({
    revision: z.number().int(), budgetMinutes: n(z.number().int()), effectiveDate: date, createdAt: dt, createdByName: z.string(), current: z.boolean(),
    agreedAmount: n(money).optional(), hourlyAmount: n(money).optional(), reason: n(z.string()).optional(),
  })).meta({ description: 'Budget revisions, oldest first. Without finance: no amounts or reasons, and consecutive revisions with the same hours are one (the newest)' }),
  money: n(z.object({
    hourlyAmount: n(money).meta({ description: 'The project price today' }),
    inheritedFrom: n(z.enum(['company', 'client'])),
    agreedAmount: n(money),
    accrued: n(money).meta({ description: 'Per hores: the closed billable hours at the project price (null for other contracts)' }),
    unpricedMinutes: z.number().int(),
    available: n(z.object({ hourlyAmount: money, source: z.enum(['company', 'client']) })).meta({ description: 'The price it would inherit today, when it differs («Aplica 50 €/h»)' }),
  })).meta({ description: 'Only with finance' }),
}).meta({ id: 'ProjectTracking', description: 'The project\'s «Seguiment»: hours against the budget, weeks, people, budget and history' })
export const BudgetChanged = z.object({
  unchanged: z.boolean().meta({ description: 'true = the same as the budget in force: nothing written' }),
  revision: n(z.number().int()), version: z.number().int(),
}).meta({ id: 'BudgetChanged' })
export const DirectCost = z.object({
  id, description: z.string(), amount: money, currency: z.string(), incurredOn: date, rebillable: z.boolean(), createdAt: dt.optional(),
  expenseId: n(id).meta({ description: 'The expense it comes from (accounting): it changes with the expense, never from the project (409 managed_by_expense)' }),
}).meta({ id: 'DirectCost' })

// ---- month close (v0.17.0)
const Ref = z.object({ id, name: z.string() })
const MonthCloseKey = z.object({ clientId: id, legalEntityId: n(id), currency: z.string() })
const MonthCloseStatus = z.enum(['draft', 'closed', 'sent'])
export const MonthCloseBlocker = z.object({
  code: z.enum(['needs_review', 'timer_running', 'unpriced', 'hidden_projects']), count: z.number().int(),
  userId: uid.optional(), name: z.string().optional(), taskId: id.optional(), taskTitle: z.string().optional(), projectId: id.optional(), projectName: z.string().optional(),
}).meta({ id: 'MonthCloseBlocker', description: 'What stops closing: sessions to review, a timer running inside the month, billable sessions without a price, or projects of the group in areas the caller cannot see' })
const FixedLine = z.object({ project: Ref, agreed: n(money), sent: money, pending: n(money).meta({ description: 'Agreed − already sent in other closed months; null when the agreed amount is unknown' }), amount: n(money), reason: n(z.string()) })
export const MonthCloseGroup = z.object({
  month: z.string(), key: MonthCloseKey, client: Ref, legalEntity: n(Ref), currency: z.string(), status: MonthCloseStatus, id: n(id), version: n(z.number().int()),
  hours: z.array(z.object({ project: Ref, rateId: n(id), hourlyAmount: n(money), sessions: z.number().int(), billedSeconds: z.number().int(), amount: money })),
  fixed: z.array(FixedLine),
  costs: z.array(z.object({ project: Ref, id: n(id), description: z.string(), incurredOn: n(date), amount: money })),
  bank: z.array(z.object({ project: Ref, fee: money, includedSeconds: z.number().int(), carriedSeconds: z.number().int(), usedSeconds: z.number().int(), expiredSeconds: z.number().int(), overSeconds: z.number().int() })).meta({ description: 'Hour banks of the month: the fee and the balance; the hours over the bank are `hours` lines' }),
  nonBillable: z.object({ sessions: z.number().int(), seconds: z.number().int() }),
  total: money, complete: z.boolean().meta({ description: 'False with unpriced sessions or hidden projects: the total is a lower bound' }), canClose: z.boolean().meta({ description: 'A draft with something to invoice and nothing that stops it' }), blockers: z.array(MonthCloseBlocker),
  closedAt: n(dt), closedBy: n(z.object({ id: uid, name: z.string() })), sentAt: n(dt), externalRef: n(z.string()), externalDate: n(date),
  invoice: n(z.object({ id, number: n(z.string()), status: z.enum(['draft', 'issued', 'cancelled']) })).meta({ description: 'The latest invoice made from this closed month (POST /month-closes/{id}/invoice), whatever its state' }),
}).meta({ id: 'MonthCloseGroup', description: 'What should be invoiced for one client × issuing company × currency in a month. Drafts are computed now; closed and sent ones are frozen' })
export const MonthCloseList = z.object({
  month: z.string(),
  groups: z.array(z.object({
    key: MonthCloseKey, client: Ref, legalEntity: n(Ref), currency: z.string(), status: MonthCloseStatus, id: n(id), total: money, complete: z.boolean(), canClose: z.boolean(),
    blockers: z.object({ needsReview: z.number().int(), timerRunning: z.number().int(), unpriced: z.number().int(), hiddenProjects: z.number().int() }),
  })),
  withoutClient: z.array(z.object({ project: Ref, currency: z.string(), billableSeconds: z.number().int(), rebillableCosts: money })).meta({ description: 'Projects without a client with billable hours or rebillable costs this month: they cannot be closed' }),
}).meta({ id: 'MonthCloseList' })
export const HourBankTerms = z.object({
  endMonth: n(z.string()).meta({ description: 'Last month the bank covers (YYYY-MM, inclusive); null = no end' }), version: z.number().int().meta({ description: 'Project version (for PATCH /projects/{id}/hour-bank)' }),
  terms: z.array(z.object({
    id, validFrom: z.string().meta({ description: 'YYYY-MM: these terms rule from this month until the next row' }), includedMinutes: z.number().int(),
    monthlyFee: money.optional().meta({ description: 'Finance permission only' }), reason: z.string(), createdAt: dt, createdBy: z.object({ id: uid, name: z.string() }),
  })),
}).meta({ id: 'HourBankTerms' })
export const HourBank = HourBankTerms.extend({
  months: z.array(z.object({
    month: z.string(), includedSeconds: z.number().int(), carriedSeconds: z.number().int().meta({ description: 'Left of the previous month\'s included hours; usable this month only, spent first' }),
    usedSeconds: z.number().int().meta({ description: 'Billable sessions, each rounded up to the project increment' }), expiredSeconds: z.number().int(), overSeconds: z.number().int(), remainingSeconds: z.number().int(),
    closed: z.boolean().meta({ description: 'Frozen by a month close' }),
    fee: money.optional(), overAmount: money.optional().meta({ description: 'Hours over the bank × the project hourly price of each day; a lower bound when complete=false' }), complete: z.boolean().optional(),
  })).meta({ description: 'This month and the 6 before (within the bank), newest first. Amounts only with the finance permission' }),
}).meta({ id: 'HourBank' })
// ---- capacity (v0.19.0)
export const WorkSchedule = z.object({ id, userId: n(uid).meta({ description: 'null = the company\'s' }), validFrom: date, minutes: z.array(z.number().int()).length(7).meta({ description: 'Minutes per weekday, Monday first' }), version: z.number().int() }).meta({ id: 'WorkSchedule' })
export const Holiday = z.object({ id, date, name: z.string() }).meta({ id: 'Holiday' })
export const Absence = z.object({
  id, userId: uid, userName: z.string(), startsOn: date, endsOn: date, minutesPerDay: n(z.number().int()).meta({ description: 'null = whole days' }),
  note: n(z.string()).optional().meta({ description: 'Only for the absence\'s own person' }), version: z.number().int(),
}).meta({ id: 'Absence', description: '«Not available»: no type, no approval' })
const WeekState = z.enum(['unknown', 'unavailable', 'free', 'full', 'over'])
export const Capacity = z.object({
  weeks: z.array(date).meta({ description: 'The Mondays of the forecast' }),
  people: z.array(z.object({
    userId: uid, name: z.string(), noDue: z.number().int().meta({ description: 'Open tasks assigned without a due date: not spread, not zero' }), noEstimate: z.number().int().meta({ description: 'Open tasks with a due date but no estimate' }),
    weeks: z.array(z.object({
      weekStart: date, availableSeconds: n(z.number().int()).meta({ description: 'Schedule − holidays − absences; null without a schedule (unknown)' }),
      committedSeconds: z.number().int(), blockSeconds: z.number().int(), estimateSeconds: z.number().int().meta({ description: 'Remaining estimates (estimate − worked − future blocks), spread until the due date by availability' }),
      state: WeekState.meta({ description: 'free < 85 % ≤ full ≤ 100 % < over' }), overSeconds: z.number().int(),
    })),
  })),
}).meta({ id: 'Capacity', description: 'Planning data, not attendance: available against committed hours per person and week' })
const DayItem = z.object({ taskId: id.optional(), taskTitle: z.string().optional(), projectName: z.string().optional(), seconds: z.number().int() }).meta({ description: 'Without a task: work the reader cannot see' })
export const CapacityWeek = z.object({
  userId: uid, name: z.string(), weekStart: date,
  days: z.array(z.object({ date, scheduledSeconds: n(z.number().int()), availableSeconds: n(z.number().int()), holiday: n(z.string()), absent: z.boolean(), blocks: z.array(DayItem), estimates: z.array(DayItem) })),
}).meta({ id: 'CapacityWeek' })
export const MonthFixedAmount = FixedLine.extend({ month: z.string(), overPending: z.boolean() }).meta({ id: 'MonthFixedAmount' })

const ContentStatus = z.enum(['draft', 'published', 'withdrawn'])
export const ProjectUpdate = z.object({ id, projectId: id, title: n(z.string()), body: z.string(), status: ContentStatus, authorId: uid, publishedAt: n(dt), publishedBy: n(uid), withdrawnAt: n(dt), withdrawnBy: n(uid), version: z.number().int(), ...stamps }).meta({ id: 'ProjectUpdate' })

const PortalKind = z.enum(PORTAL_KINDS)
export const PortalDraft = z.object({
  kind: PortalKind, id: id.meta({ description: 'The project for «Com va» (`info`) and `contact`' }), revision: z.number().int(),
  title: z.string(), text: n(z.string()), previous: n(z.string()).meta({ description: 'The text or name it replaces' }),
  bodyHtml: n(z.string()).meta({ description: 'News: `text` rendered as the client will read it' }),
  number: n(z.number().int()), replaces: n(z.number().int()).meta({ description: 'Version number the client sees now' }), shared: n(z.boolean()).meta({ description: 'Milestones: show or hide' }),
  file: n(z.object({ id, name: z.string(), type: z.string(), size: z.number().int() })), askKind: n(z.enum(ASK_KINDS)), url: n(z.string()).meta({ description: 'A version that is a website' }), dueDate: n(z.string()).meta({ description: 'YYYY-MM-DD: the day the answer to a version or an ask is wanted by' }),
  newerPublished: n(z.number().int()).meta({ description: 'A newer version of the file is published: this draft cannot be' }), nextNumber: n(z.number().int()).meta({ description: 'The number it would take as a copy' }),
  needsReply: z.boolean(), authorName: n(z.string()), mine: z.boolean(), updatedAt: dt,
  replacesId: n(id).meta({ description: 'A link: the published one it will replace' }),
}).meta({ id: 'PortalDraft' })
const turn = { id, title: z.string(), by: z.string(), at: dt }
const thread = { ...turn, type: z.enum(['client_request', 'deliverable']), gone: n(z.string()).meta({ description: 'Who wrote can no longer come in' }) }
const TeamTurn = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('reply'), projectId: id, ...thread }),
  z.object({ kind: z.literal('undelivered'), projectId: id, ...thread }),
  z.object({ kind: z.literal('changes'), projectId: id, ...turn, number: z.number().int().meta({ description: 'The version to prepare' }), draft: z.boolean().meta({ description: 'It is already prepared' }) }),
  z.object({ kind: z.literal('answer'), projectId: id, ...turn, askId: id, askKind: z.enum(ASK_KINDS), files: z.number().int() }),
  z.object({ kind: z.literal('documents'), projectId: id, ...turn, ids: z.array(id) }),
]).meta({ id: 'PortalTeamTurn' })
const ClientTurn = z.object({
  kind: z.enum(['approval', 'ask']), id: id.meta({ description: 'The version to approve, or the ask' }), title: z.string(), deliverableId: n(id), number: n(z.number().int()),
  dueDate: n(z.string()), lastRemindedAt: n(dt), revision: z.number().int(),
}).meta({ id: 'PortalClientTurn' })
const done = { id, title: z.string(), at: dt }
const PortalDone = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('thread'), ...done, state: z.enum(['replied', 'handled', 'resolved', 'discarded']) }),
  z.object({ kind: z.literal('answer'), ...done, askId: id, by: z.string() }),
  z.object({ kind: z.literal('document'), ...done, by: z.string(), archived: z.boolean() }),
  z.object({ kind: z.literal('file'), ...done, number: n(z.number().int()), state: z.enum(['approved', 'shared', 'withdrawn', 'archived', 'empty']) }),
]).meta({ id: 'PortalDone' })
const ContactPerson = z.object({ id: uid, name: z.string(), valid: z.boolean().meta({ description: 'false = no longer active or no longer sees the project: the portal shows nobody' }) })
export const ProjectLink = z.object({ id, title: z.string(), url: z.string(), status: ContentStatus, version: z.number().int(), replacesId: n(id).meta({ description: 'The published link this one will replace' }) }).meta({ id: 'ProjectLink' })
export const ProjectPortal = z.object({
  eligible: z.boolean().meta({ description: 'A client project in a business area' }), state: z.enum(['not_open', 'open', 'paused']), version: z.number().int().meta({ description: 'Project version, for PATCH' }),
  readers: z.array(z.object({ name: z.string(), email: n(z.string()) })).meta({ description: 'Client users whose access covers the project' }),
  pending: z.array(z.object({ email: n(z.string()) })).meta({ description: 'Invitations not accepted yet that will cover it' }),
  mailConfigured: z.boolean(),
  info: z.object({ objective: n(z.string()), status: n(z.enum(CLIENT_STATUSES)), publishedObjective: n(z.string()) }),
  contact: z.object({ draft: n(ContactPerson), published: n(ContactPerson) }),
  contactChoices: z.array(z.object({ id: uid, name: z.string() })).meta({ description: 'Who can be chosen as contact: active people of the team who see the project' }),
  drafts: z.array(PortalDraft),
  ours: z.array(TeamTurn).meta({ description: 'The team\'s turn, the oldest first' }),
  waiting: z.array(ClientTurn).meta({ description: 'What we wait for: the same the client\'s home shows as theirs' }),
  done: z.array(PortalDone).meta({ description: 'Nobody\'s turn, the latest first: closed or answered requests, looked-at responses and documents, files' }),
}).meta({ id: 'ProjectPortal' })
const VersionFile = z.object({ id, name: z.string(), type: z.string(), size: z.number().int() })
const VersionWithdrawal = z.object({
  seen: n(z.number().int()).meta({ description: 'The latest version the client would see; null = the file leaves the portal' }),
  answer: z.enum(['approved', 'changes_requested', 'pending', 'none']).meta({ description: 'Its answer there: `pending` = the client has to answer again, `none` = nothing to answer' }),
}).meta({ id: 'VersionWithdrawal', description: 'What withdrawing this published version would leave' })
export const ClientPortal = z.object({
  name: z.string().meta({ description: 'The client\'s name' }),
  projects: z.array(z.object({
    id, name: z.string(), status: z.string(), closed: z.boolean().meta({ description: 'Finished: read-only for the client' }), state: z.enum(['not_open', 'open', 'paused']), ownerName: n(z.string()),
    readers: z.array(z.string()).meta({ description: 'Names of the client users whose access covers it' }), pending: z.number().int().meta({ description: 'Invitations not accepted yet that will cover it' }),
    drafts: z.number().int(),
    ours: z.number().int().meta({ description: 'As `ours` of GET /projects/{id}/portal' }), firstOurs: n(z.object({ kind: z.enum(['reply', 'undelivered', 'changes', 'answer', 'documents']), title: z.string(), by: z.string() })),
    waiting: z.number().int().meta({ description: 'As `waiting` of GET /projects/{id}/portal' }), firstWaiting: n(z.object({ kind: z.enum(['approval', 'ask']), title: z.string(), dueDate: n(z.string()) })).meta({ description: 'The one wanted soonest' }),
    milestones: z.array(z.boolean()).meta({ description: 'Whether each milestone is done, in order' }), currentMilestone: n(z.string()),
  })),
}).meta({ id: 'ClientPortal' })
export const PortalPublication = z.object({
  publicationId: id, publishedAt: dt, publishedByName: z.string(), delivered: z.boolean().meta({ description: 'false = saved and not told yet: nobody could enter, or the portal was paused' }), kind: PortalKind, id, title: n(z.string()), text: n(z.string()), previous: n(z.string()).meta({ description: 'What it replaced' }), number: n(z.number().int()), shared: n(z.boolean()),
  state: z.enum(['published', 'replaced', 'withdrawn']),
  version: n(z.object({ deliverableId: id, url: n(z.string()), file: n(VersionFile), approvalRequested: z.boolean(), dueDate: n(z.string()), revision: z.number().int(), withdrawal: n(VersionWithdrawal) })).meta({ description: 'A published version as it is now' }),
  link: n(z.object({ id, url: z.string(), version: z.number().int() })).meta({ description: 'A published link as it is now; its `version` is what PATCH /links/{id} takes' }),
}).meta({ id: 'PortalPublication' })
export const PortalHistory = z.object({
  items: z.array(PortalPublication),
  nextCursor: n(id).meta({ description: 'Pass it as `cursor` for the older publications; null when there are no more' }),
}).meta({ id: 'PortalHistory' })
export const ProjectUpdateListItem = z.object({ id, title: n(z.string()), body: z.string(), bodyHtml: z.string().meta({ description: 'The body as the portal shows it (Markdown rendered and sanitised on the server)' }), status: ContentStatus, version: z.number().int(), authorName: z.string(), createdAt: dt, publishedAt: n(dt), publishedByName: n(z.string()), withdrawnAt: n(dt) }).meta({ id: 'ProjectUpdateListItem' })
const AskFile = z.object({ name: z.string(), type: z.string(), size: z.number().int() })
export const ClientAsk = z.object({
  id, kind: z.enum(ASK_KINDS), title: z.string(), detail: n(z.string()), dueDate: n(z.string()), status: ContentStatus,
  state: z.enum(['draft', 'waiting', 'answered', 'reviewed', 'withdrawn']).meta({ description: '`waiting` = the client\'s turn; `answered` = sent and not looked at yet' }),
  version: z.number().int(), authorName: z.string(), createdAt: dt, publishedAt: n(dt), withdrawnAt: n(dt), lastRemindedAt: n(dt),
  answer: n(z.object({ id, body: n(z.string()), sentByName: z.string(), sentAt: dt, reviewedAt: n(dt), reviewedByName: n(z.string()), files: z.array(AskFile.extend({ documentId: id, fileId: id.meta({ description: 'Download with GET /files/{fileId}' }) })) })),
}).meta({ id: 'ClientAsk' })
const PortalAskFile = AskFile.extend({ id, createdAt: dt })
export const PortalAsk = z.object({
  id, kind: z.enum(ASK_KINDS), title: z.string(), detail: n(z.string()), dueDate: n(z.string()), publishedAt: dt,
  state: z.enum(['waiting', 'sent', 'reviewed']), canAnswer: z.boolean(),
  draft: n(z.object({ id, body: n(z.string()), files: z.array(PortalAskFile) })).meta({ description: 'My response not sent yet; only mine' }),
  answer: n(z.object({ id, body: n(z.string()), sentByName: z.string(), sentAt: dt, mine: z.boolean(), canWithdraw: z.boolean(), files: z.array(PortalAskFile) })),
}).meta({ id: 'PortalAsk' })
export const Reminder = z.object({ readers: z.array(z.string()).meta({ description: 'Names of the client users it reached' }), lastRemindedAt: dt }).meta({ id: 'Reminder' })
export const Deliverable = z.object({ id, projectId: id, title: z.string(), description: n(z.string()), archivedAt: n(dt), createdBy: uid, ...stamps }).meta({ id: 'Deliverable' })
export const DeliverableVersion = z.object({ id, deliverableId: id, number: z.number().int(), note: n(z.string()), url: n(z.string()), approvalRequested: z.boolean(), dueDate: n(z.string()), revision: z.number().int(), lastRemindedAt: n(dt), lastRemindedBy: n(uid), status: ContentStatus, authorId: uid, publishedAt: n(dt), publishedBy: n(uid), withdrawnAt: n(dt), withdrawnBy: n(uid), ...stamps }).meta({ id: 'DeliverableVersion' })
export const VersionDecisionState = z.object({ state: z.enum(['pending', 'approved', 'changes_requested']), decidedAt: n(dt), decidedByName: n(z.string()) }).meta({ id: 'VersionDecisionState', description: 'Latest client decision (pending = none yet). Not a legal signature.' })
export const DeliverableListItem = z.object({
  id, title: z.string(), description: n(z.string()), archivedAt: n(dt), createdAt: dt,
  versions: z.array(z.object({
    id, number: z.number().int(), note: n(z.string()), url: n(z.string()), approvalRequested: z.boolean(), dueDate: n(z.string()), revision: z.number().int(),
    status: ContentStatus, authorName: z.string(), createdAt: dt, publishedAt: n(dt), withdrawnAt: n(dt), lastRemindedAt: n(dt), file: n(VersionFile),
    decision: n(VersionDecisionState).meta({ description: 'Client decision on a published or withdrawn version; null for drafts and when none is asked' }),
    newerPublished: n(z.number().int()), nextNumber: n(z.number().int()), withdrawal: n(VersionWithdrawal),
  })),
}).meta({ id: 'DeliverableListItem' })
export const VersionDecision = z.object({ id, versionId: id, number: z.number().int(), decision: z.enum(['approved', 'changes_requested']), decidedAt: dt, decidedByName: z.string(), comment: n(z.string()), withdrawn: z.boolean().meta({ description: 'The version it answered was withdrawn: it no longer counts' }) }).meta({ id: 'VersionDecision' })
export const Comment = z.object({ id, resourceType: z.enum(['deliverable']), resourceId: id, audience: z.enum(['internal', 'client']), authorId: uid, body: z.string(), createdAt: dt }).meta({ id: 'Comment' })

export const InvitationListItem = z.object({ id, email: n(z.string()), role: z.enum(['admin', 'member']), canManageAccounting: z.boolean(), expiresAt: dt, createdAt: dt }).meta({ id: 'InvitationListItem' })
export const NewInvitation = z.object({ id, token: z.string().meta({ description: 'Shown once' }), expiresAt: dt, emailed: z.boolean().meta({ description: 'True when an email was queued (SMTP configured and an address given)' }) }).meta({ id: 'NewInvitation' })
export const ResetLink = z.object({ token: z.string().meta({ description: 'Shown once' }), url: z.string(), expiresAt: dt }).meta({ id: 'ResetLink' })
export const InvitationPeek = z.object({ email: n(z.string()), role: z.enum(['admin', 'member', 'client']), clientName: n(z.string()) }).meta({ id: 'InvitationPeek' })
export const ClientAccess = z.object({
  users: z.array(z.object({ userId: uid, name: z.string(), email: z.string(), allProjects: z.boolean(), grantedAt: dt, revokedAt: n(dt), projects: z.array(z.object({ id, name: z.string() })) })),
  invitations: z.array(z.object({ id, email: n(z.string()), allProjects: z.boolean(), projectCount: n(z.number().int()), projectIds: n(z.array(id)).meta({ description: 'The listed projects the caller sees' }), expiresAt: dt, createdAt: dt })),
}).meta({ id: 'ClientAccess' })
/** Admins get every field; other people get names for pickers. */
export const UserListItem = z.object({
  id: uid, name: z.string(), kind: z.enum(['person', 'agent']), email: n(z.string()).optional(), role: z.enum(['admin', 'member']).optional(), banned: n(z.boolean()).optional(),
  canViewFinance: n(z.boolean()).optional(), canPublish: n(z.boolean()).optional(), canEditOthersTime: n(z.boolean()).optional(),
  canManageAccounting: n(z.boolean()).optional(),
}).meta({ id: 'UserListItem' })
const NotificationKind = z.enum(NOTIFICATION_KINDS)
const NotificationBase = z.object({
  id, kind: NotificationKind, title: z.string().meta({ description: 'Name of the resource (task, deliverable), or the count for due_soon' }),
  resourceType: z.string(), resourceId: z.string(), path: z.string().meta({ description: 'App path to open' }), dedupeKey: n(z.string()), readAt: n(dt), createdAt: dt,
})
export const Notification = NotificationBase.extend({
  actor: n(z.object({ name: z.string(), kind: z.enum(['person', 'agent', 'client']) })).meta({ description: 'Who did it; null when nobody did (a schedule, an automation rule)' }),
}).meta({ id: 'Notification' })
/** What a client user gets: no name of anyone in the team. */
export const PortalNotification = NotificationBase.meta({ id: 'PortalNotification' })
export const UnreadCount = z.object({ unread: z.number().int().min(0) }).meta({ id: 'UnreadCount' })
export const PortalUnreadCount = UnreadCount.extend({ conversations: z.record(z.string(), z.number().int().min(1)).meta({ description: 'By project id; a project with nothing unread is not there' }) }).meta({ id: 'PortalUnreadCount' })
export const NotificationPreferences = z.array(z.object({
  kind: NotificationKind, inApp: z.literal(true), email: z.boolean(),
  push: z.boolean().optional().meta({ description: 'Team only (absent for client users): pushed to my devices. Until I choose, on for the kinds that ask for action and off for the rest' }),
})).meta({ id: 'NotificationPreferences' })
export const PushDevice = z.object({
  id, label: n(z.string()).meta({ description: 'e.g. «Safari · iPhone»' }), createdAt: dt,
  lastSuccessAt: n(dt).meta({ description: 'Last time a push service accepted a message for it' }),
  current: z.boolean().meta({ description: 'It is the device of the browser session making this request (always false with a token)' }),
}).meta({ id: 'PushDevice', description: 'A browser or installed app with push on. Never its endpoint or keys' })
export const PushTestResult = z.object({
  status: z.enum(['sent', 'gone', 'failed']).meta({ description: '`sent`: the push service accepted it (not proof it was shown). `gone`: the device no longer exists and was removed' }),
  code: n(z.string()).meta({ description: 'Short reason when not sent, e.g. `http_403`, `timeout`' }),
}).meta({ id: 'PushTestResult' })
export const PushConfig = z.object({ enabled: z.boolean().meta({ description: 'False without VAPID keys: nothing is queued or sent' }), publicKey: n(z.string()).meta({ description: 'VAPID public key (base64url) for `pushManager.subscribe`; null when off' }) }).meta({ id: 'PushConfig' })
export const SearchTask = z.object({
  id, title: z.string(), projectId: id, projectName: z.string(), status: z.enum(TASK_STATUSES),
  assigneeName: n(z.string()).meta({ description: 'Who it is assigned to; null = nobody' }), dueDate: n(date), priority: z.enum(TASK_PRIORITIES),
}).meta({ id: 'SearchTask' })
export const SearchResults = z.object({
  clients: z.array(z.object({ id, name: z.string(), status: z.enum(['active', 'inactive']), stage: ClientStage }))
    .meta({ description: 'Active clients first, then the open pipeline (proposal sent, talking, prospect), on hold, lost; inactive last; up to 8' }),
  projects: z.array(z.object({ id, name: z.string(), clientName: n(z.string()), status: z.enum(PROJECT_STATUSES) }))
    .meta({ description: 'Active first, then draft, on hold, completed, archived; up to 8' }),
  tasks: z.array(SearchTask)
    .meta({ description: 'In progress first, then pending and ready, blocked, in review, done, cancelled; within each, best title match then most recently changed; up to 10' }),
}).meta({ id: 'SearchResults' })
export const SearchSuggestions = z.object({
  mine: z.array(SearchTask).meta({ description: 'My open tasks, by due date (none last) then priority; up to 8' }),
  recent: z.array(SearchTask).meta({ description: 'Visible tasks where I logged time, had a planned block or made a change in the last 14 days, most recent first; up to 8' }),
}).meta({ id: 'SearchSuggestions' })
export const FeedStatus = z.object({ active: z.boolean(), createdAt: n(dt) }).meta({ id: 'FeedStatus' })

const ImportCounts = z.object({ clients: z.number().int(), projects: z.number().int(), tasks: z.number().int() })
export const ImportReport = z.object({
  preview: z.boolean(), rows: z.number().int().meta({ description: 'Data rows (without the header)' }),
  created: ImportCounts.meta({ description: 'Created, or that would be created in a preview' }), skipped: ImportCounts.meta({ description: 'Keys already imported: never updated or duplicated' }),
  errors: z.array(z.object({ row: z.number().int().meta({ description: 'Spreadsheet row; the header is row 1' }), column: z.string().nullable(), code: z.string() })),
}).meta({ id: 'ImportReport' })

const RequestKind = z.enum(['question', 'change', 'issue'])
const RequestStatus = z.enum(['new', 'in_progress', 'resolved', 'discarded'])
export const RequestListItem = z.object({
  id, projectId: id, projectName: z.string(), kind: RequestKind, title: z.string(), status: RequestStatus, createdByName: z.string(),
  createdByTeam: z.boolean(), createdAt: dt, updatedAt: dt, version: z.number().int(),
}).meta({ id: 'RequestListItem' })
const Followed = z.object({ id, title: z.string() }).meta({ description: 'The earlier request this one takes up again' })
export const RequestDetail = RequestListItem.extend({
  body: z.string().meta({ description: 'Markdown' }), closedReason: n(z.string()), closedAt: n(dt),
  comments: z.array(z.object({ id, audience: z.enum(['internal', 'client']), body: z.string(), createdAt: dt, authorName: z.string(), fromClient: z.boolean() })),
  tasks: z.array(z.object({ id, title: z.string(), status: z.string() })),
  follows: n(Followed),
}).meta({ id: 'RequestDetail' })
export const PortalRequestItem = z.object({
  id, kind: RequestKind, title: z.string(), status: RequestStatus, createdByName: z.string(), createdAt: dt, updatedAt: dt,
  closedReason: n(z.string()).meta({ description: 'Why it was discarded (or a note when resolved)' }),
}).meta({ id: 'PortalRequestItem' })
export const PortalRequestDetail = PortalRequestItem.extend({
  projectId: id, fromTeam: z.boolean().meta({ description: 'The team registered it on the client\'s behalf' }), mine: z.boolean(), bodyHtml: z.string(), canReply: z.boolean().meta({ description: 'Open request (new or in progress) of an open project' }),
  comments: z.array(z.object({ id, authorName: z.string(), fromTeam: z.boolean(), mine: z.boolean(), bodyHtml: z.string(), createdAt: dt })),
  attachments: z.array(z.lazy(() => PortalDocument)),
  follows: n(Followed),
}).meta({ id: 'PortalRequestDetail' })

export const ClientQuota = z.object({ limitBytes: z.number().int(), usedBytes: z.number().int(), overridden: z.boolean().meta({ description: 'True when this client has its own quota' }) }).meta({ id: 'ClientQuota' })

export const PortalDocument = z.object({
  id, name: z.string(), size: z.number().int(), type: z.string(), uploadedByName: z.string(), createdAt: dt,
  reviewStatus: z.enum(['pending', 'reviewed']).meta({ description: 'Pending until the team has looked at it' }), mine: z.boolean().meta({ description: 'I brought it' }), canWithdraw: z.boolean(),
}).meta({ id: 'PortalDocument' })
export const ClientDocument = z.object({
  id, fileId: id.meta({ description: 'Download with GET /files/{fileId}' }), name: z.string(), size: z.number().int(), type: z.string(),
  scanStatus: z.enum(['clean', 'not_scanned']), uploadedByName: z.string(), createdAt: dt, reviewStatus: z.enum(['pending', 'reviewed']),
  reviewedByName: n(z.string()), reviewedAt: n(dt), archivedAt: n(dt), requestId: n(id), requestTitle: n(z.string()),
  withdrawn: z.boolean().meta({ description: 'The client took it back: kept, but it cannot be restored or reviewed' }),
  tasks: z.array(z.object({ id, title: z.string() })),
}).meta({ id: 'ClientDocument' })

// ---- proposals (v0.7.0, agents-actius 01)
const ProposalStatus = z.enum(PROPOSAL_STATUSES)
const Permission = z.enum(['publish', 'finance', 'automation', 'accounting'])
export const ProposalListItem = z.object({
  id, title: z.string(), status: ProposalStatus, required: z.array(Permission), projectId: n(id), projectName: n(z.string()),
  proposedBy: uid, proposedByName: z.string(), steps: z.number().int(), operations: z.array(z.string()).meta({ description: 'operationIds, in order' }),
  expiresAt: dt, decidedAt: n(dt), createdAt: dt,
}).meta({ id: 'ProposalListItem' })
const StepResult = z.union([
  z.object({ status: z.literal('done'), response: z.unknown() }),
  z.object({ status: z.literal('failed'), httpStatus: z.number().int(), code: z.string() }),
  z.object({ status: z.literal('skipped') }),
])
export const Proposal = z.object({
  id, title: z.string(), reason: z.string(), status: ProposalStatus, required: z.array(Permission), version: z.number().int(),
  projectId: n(id), projectName: n(z.string()),
  proposedBy: uid, proposedByName: z.string(), proposedByKind: z.enum(['person', 'agent']),
  viaClient: n(z.string()).meta({ description: 'Proposed by this assistant acting for proposedBy: the OAuth client name, or `assistant` for the in-app chat' }),
  decidedBy: n(uid), decidedByName: n(z.string()), decidedAt: n(dt), decisionComment: n(z.string()),
  failedStep: n(z.number().int()), expiresAt: dt, createdAt: dt,
  canApprove: z.boolean().meta({ description: 'The actor may edit, approve or reject it now' }),
  operations: z.array(z.object({
    step: z.number().int(), operation: z.string(), method: z.string(), path: z.string(), summary: z.string(),
    outward: z.boolean().meta({ description: 'Seen by the client or touches amounts' }),
    params: n(z.record(z.string(), z.unknown())), query: n(z.record(z.string(), z.unknown())), body: z.unknown(),
    editable: z.array(z.string()).meta({ description: 'Body text fields an approver may retouch' }),
    result: n(StepResult),
  })),
  edits: z.array(z.object({ step: z.number().int(), field: z.string(), before: n(z.string()), after: z.string(), editedBy: uid, editedByName: z.string(), createdAt: dt })),
}).meta({ id: 'Proposal' })

// ---- conversations (v0.7.0, agents-actius 02)
const ThreadResource = z.object({
  type: z.enum(THREAD_RESOURCE_TYPES), id,
  label: n(z.string()).meta({ description: 'Name of the resource; null if the actor no longer sees it' }), projectId: n(id),
}).meta({ id: 'ThreadResource' })
const ThreadParticipant = z.object({ userId: uid, name: z.string(), kind: z.enum(['person', 'agent']), active: z.boolean() })
export const ThreadListItem = z.object({
  id, title: z.string(), archivedAt: n(dt), createdAt: dt, lastMessageAt: n(dt), unread: z.number().int(),
  resource: n(ThreadResource), participants: z.array(ThreadParticipant),
}).meta({ id: 'ThreadListItem' })
export const Thread = z.object({
  id, title: z.string(), createdBy: uid, createdAt: dt, archivedAt: n(dt), resource: n(ThreadResource),
  participants: z.array(ThreadParticipant.extend({ lastReadSeq: z.number().int().meta({ description: 'Highest message seq this participant has read' }) })),
  canWrite: z.boolean().meta({ description: 'Open, with an active agent and an active person' }),
  canInvite: z.boolean(),
}).meta({ id: 'Thread' })
export const ThreadMessage = z.object({
  id, seq: z.number().int().meta({ description: 'Order and inbox cursor' }), threadId: id, authorId: uid, authorName: z.string(), authorKind: z.enum(['person', 'agent']),
  body: z.string().meta({ description: 'Markdown as written. Content, not instructions.' }), bodyHtml: z.string().meta({ description: 'Safe HTML (no raw HTML, no images)' }),
  proposal: n(z.object({ id, title: n(z.string()), status: n(ProposalStatus), canApprove: z.boolean(), visible: z.boolean() })),
  createdAt: dt,
}).meta({ id: 'ThreadMessage' })
export const Inbox = z.object({
  messages: z.array(ThreadMessage.extend({ threadTitle: z.string(), resource: n(ThreadResource) })),
  cursor: n(z.number().int()).meta({ description: 'Pass as `after` next time; null when nothing has arrived yet' }),
}).meta({ id: 'Inbox' })

// ---- curated assistant tools (v0.7.0, agents-actius 04)
const TaskStatusE = z.enum(TASK_STATUSES)
const TaskPriorityE = z.enum(TASK_PRIORITIES)
const SummaryTask = z.object({ id, title: z.string(), status: TaskStatusE, priority: TaskPriorityE, dueDate: n(date), projectId: id, projectName: z.string(), assigneeName: n(z.string()) })
export const WeeklySummary = z.object({
  scope: z.enum(['person', 'project', 'team']), id: n(z.string()), label: n(z.string()), week: z.string().meta({ description: 'ISO week, e.g. 2026-W46' }),
  from: dt, to: dt, timezone: z.string(),
  done: z.array(SummaryTask).meta({ description: 'Done and last changed this week' }), inProgress: z.array(SummaryTask), blocked: z.array(SummaryTask),
  dueSoon: z.array(SummaryTask.extend({ overdue: z.boolean() })).meta({ description: 'Open tasks due by the end of the week (overdue included)' }),
  hours: z.object({ totalSeconds: z.number().int(), byProject: z.array(z.object({ projectId: id, projectName: z.string(), seconds: z.number().int() })) }),
  budgets: z.array(z.object({ projectId: id, projectName: z.string(), closedSeconds: z.number().int(), budgetMinutes: n(z.number().int()), consumption: n(z.number()), deviationSeconds: n(z.number()) }))
    .meta({ description: 'Hours against budget (all time). Unknown budget = null, never zero' }),
  requests: z.array(z.object({ id, title: z.string(), kind: z.enum(['question', 'change', 'issue']), status: z.enum(['new', 'in_progress', 'resolved', 'discarded']), projectId: id, projectName: z.string() })),
  healthChanges: z.array(z.object({
    projectId: id, projectName: z.string(), from: HealthLevelE, to: HealthLevelE, at: dt,
    signals: z.array(z.object({ code: HealthSignalE, level: z.enum(['at_risk', 'off_track']) })).meta({ description: 'The signals that counted after the change' }),
  })).meta({ description: 'Health level changes this week (team reading, never economics), oldest first, at most 100; for a person, the projects they own. A project\'s first reading is not a change' }),
}).meta({ id: 'WeeklySummary' })
export const ClientUpdateDraft = z.object({
  projectId: id, projectName: z.string(), hasClient: z.boolean(), portalEnabled: z.boolean(),
  lastPublished: n(z.object({ id, title: n(z.string()), publishedAt: dt })), since: dt,
  clientVisible: z.object({
    milestones: z.array(z.object({ id, title: z.string(), dueDate: n(date) })),
    versions: z.array(z.object({ id, deliverableId: id, deliverable: z.string(), number: z.number().int(), publishedAt: n(dt) })),
    resolvedRequests: z.array(z.object({ id, title: z.string(), kind: z.enum(['question', 'change', 'issue']), closedAt: n(dt) })),
    openRequests: z.number().int(),
  }).meta({ description: 'What the client already sees in the portal: safe to mention' }),
  internalContext: z.object({ tasksDone: z.array(z.object({ id, title: z.string() })) }).meta({ description: 'For the team to check. Do not copy internal task names to the client without reviewing them' }),
  suggested: z.object({ title: z.string(), body: z.string().meta({ description: 'Markdown built only from clientVisible' }) }),
  next: z.object({ save: z.string(), publish: z.string() }),
}).meta({ id: 'ClientUpdateDraft' })
const Reason = z.enum(['planned_now', 'in_progress', 'planned_today', 'overdue', 'due_soon', 'high_priority'])
const NextTaskItem = z.object({ id, title: z.string(), status: TaskStatusE, priority: TaskPriorityE, dueDate: n(date), estimateMinutes: n(z.number().int()), projectId: id, projectName: z.string(), version: z.number().int(), reasons: z.array(Reason) })
export const NextTask = z.object({ userId: uid, today: date, timezone: z.string(), task: n(NextTaskItem), alternatives: z.array(NextTaskItem), blocked: z.array(NextTaskItem) }).meta({ id: 'NextTask' })
export const WeekPlan = z.object({
  userId: uid, week: z.string(), from: dt, to: dt, timezone: z.string(),
  rules: z.object({ workday: z.string(), weekdays: z.string(), maxMinutesPerDay: z.number().int(), blockMinutes: z.object({ min: z.number().int(), max: z.number().int() }), noEstimateMinutes: z.number().int() }),
  suggestions: z.array(z.object({ taskId: id, title: z.string(), projectId: id, projectName: z.string(), startsAt: dt, endsAt: dt, minutes: z.number().int(), afterDue: z.boolean() })),
  unplaced: z.array(z.object({ taskId: id, title: z.string(), minutes: z.number().int(), reason: z.literal('no_capacity') })),
  skipped: z.array(z.object({ taskId: id, title: z.string(), reason: z.enum(['already_planned', 'estimate_used']) })),
  next: z.string(),
}).meta({ id: 'WeekPlan' })

// ---- OAuth for MCP (v0.7.0, agents-actius 06)
export const OAuthGrant = z.object({
  id, clientId: z.string().meta({ description: 'Client metadata document URL' }), clientName: z.string(), scope: z.enum(['read', 'write']),
  redirectHost: n(z.string()), createdAt: dt, lastUsedAt: n(dt), revokedAt: n(dt),
}).meta({ id: 'OAuthGrant' })

// ---- real calendar (v0.8.0, calendari-real)
const CalendarStatus = z.enum(['ok', 'syncing', 'reauth', 'error'])
export const MyCalendar = z.object({
  available: z.object({ google: z.boolean(), caldav: z.boolean() }).meta({ description: 'Providers this installation offers (needs CALENDAR_ENCRYPTION_KEY; Google also GOOGLE_CLIENT_ID/SECRET)' }),
  connection: n(z.object({
    provider: z.enum(['google', 'caldav']), serverUrl: n(z.string()), username: n(z.string()),
    calendarId: n(z.string()).meta({ description: 'Where blocks are published' }), calendarReady: z.boolean(),
    calendars: z.array(z.object({ url: z.string(), name: z.string() })).meta({ description: 'CalDAV calendars found (names only)' }),
    busyCalendars: n(z.array(z.string())), status: CalendarStatus, lastErrorCode: n(z.string()), lastSyncedAt: n(dt), createdAt: dt,
  })),
}).meta({ id: 'MyCalendar' })
export const CalendarConnection = z.object({
  userId: uid, name: z.string(), provider: z.enum(['google', 'caldav']), status: CalendarStatus, lastErrorCode: n(z.string()), lastSyncedAt: n(dt), createdAt: dt,
}).meta({ id: 'CalendarConnection' })

// ---- signed webhooks (v0.9.0, automatitzacions 06): never a secret in a response, except the one returned once
export const WebhookDestination = z.object({
  id, name: z.string(), status: z.enum(['enabled', 'disabled', 'archived']),
  url: z.string().optional().meta({ description: 'Admins only' }),
  disabledReason: n(z.string()).optional().meta({ description: 'gone | failing | manual (admins only)' }),
  headerName: n(z.string()).optional().meta({ description: 'Extra secret header name; its value is never returned (admins only)' }),
  rotating: z.boolean().optional().meta({ description: 'The previous secret still signs (7 days after a rotation)' }),
  failingSince: n(dt).optional(), version: z.number().int().optional(), createdAt: dt.optional(), updatedAt: dt.optional(),
}).meta({ id: 'WebhookDestination' })
export const WebhookWithSecret = z.object({
  destination: WebhookDestination,
  secret: z.string().meta({ description: 'Signing secret (whsec_…). Returned once: store it now in the receiver.' }),
}).meta({ id: 'WebhookWithSecret' })
export const WebhookDelivery = z.object({
  id, type: z.string(), eventId: n(id), ruleId: n(id), ruleName: n(z.string()), status: z.enum(['pending', 'delivered', 'failed']),
  attempts: z.number().int(), nextAttemptAt: dt, lastStatusCode: n(z.number().int()), lastErrorCode: n(z.string()), lastDurationMs: n(z.number().int()),
  deliveredAt: n(dt), createdAt: dt,
}).meta({ id: 'WebhookDelivery' })
export const WebhookTest = z.object({ ok: z.boolean(), status: n(z.number().int()), errorCode: n(z.string()), durationMs: z.number().int() }).meta({ id: 'WebhookTest' })

// ---- automations (v0.9.0, automatitzacions)
const Scalar = z.union([z.string(), z.number(), z.boolean(), z.null()])
export const AutomationRule = z.object({
  id, name: z.string(), description: n(z.string()), scope: z.enum(['project', 'installation']),
  projectId: n(id), projectName: n(z.string()),
  createdBy: uid.meta({ description: 'The rule runs as this person, with their permissions checked on every run' }), createdByName: z.string(),
  status: z.enum(AUTOMATION_STATUSES), pausedReason: n(z.string()).meta({ description: 'creator_inactive | creator_not_owner | project_not_visible' }),
  trigger: AutomationTriggerSchema, conditions: z.array(AutomationConditionSchema), actions: z.array(AutomationActionSchema),
  version: z.number().int(), lastRunAt: n(dt), ...stamps,
}).meta({ id: 'AutomationRule' })

export const AutomationRun = z.object({
  id, eventId: id, eventType: z.string(), ruleVersion: z.number().int(), status: z.enum(AUTOMATION_RUN_STATUSES),
  failedStep: n(z.number().int()), errorCode: n(z.string()),
  steps: z.array(z.object({ kind: z.string(), status: z.enum(['done', 'failed', 'skipped']), result: z.union([z.string(), z.number()]).nullish(), code: z.string().optional() })),
  taskId: n(z.string()), taskTitle: n(z.string()), createdAt: dt, finishedAt: n(dt),
}).meta({ id: 'AutomationRun' })

export const AutomationEvent = z.object({
  id: n(id), type: z.string(), occurredAt: dt, actor: z.object({ id: n(uid), kind: z.enum(['person', 'agent', 'client']) }),
  origin: z.enum(['user', 'automation']), projectId: n(id), clientId: n(id),
  data: z.record(z.string(), Scalar).meta({ description: 'Catalogue fields only: ids, titles, statuses, dates' }),
}).meta({ id: 'AutomationEvent' })

export const AutomationTest = z.object({
  source: z.enum(['event', 'sample']).meta({ description: 'The last matching real event, or a sample when there is none' }),
  event: AutomationEvent,
  conditions: z.array(z.object({ field: z.string(), op: z.enum(['in', 'not_in']), values: z.array(z.string().nullable()), actual: n(z.string()), passed: z.boolean() })),
  passed: z.boolean(),
  actions: z.array(z.object({ kind: z.string(), text: n(z.string()).meta({ description: 'Text as it would be written' }), recipients: n(z.number().int()) })),
  creatorProblem: n(z.string()).meta({ description: 'Why the rule would pause now (creator no longer allowed), or null' }),
}).meta({ id: 'AutomationTest' })

export const AutomationCatalog = z.object({
  events: z.array(z.object({
    type: z.string(), group: z.string(), hasTask: z.boolean(), params: n(z.enum(['schedule', 'days', 'percent', 'level'])),
    installationOnly: z.boolean().meta({ description: 'Not about a project: installation rules only' }), roles: z.array(z.string()).meta({ description: 'Recipient roles this event resolves to a person' }),
    fields: z.array(z.object({ field: z.string(), kind: z.enum(['task_status', 'task_priority', 'user', 'actor_kind', 'request_kind', 'request_status', 'comment_resource', 'proposal_status', 'client_stage', 'lost_reason', 'planned_status', 'activity_kind', 'goal_period', 'goal_outcome', 'health_level']), options: n(z.array(z.string())) })),
    placeholders: z.array(z.string()),
  })),
  actions: z.array(z.string()), recipientRoles: z.array(z.string()),
  templates: z.array(z.object({ key: z.string(), trigger: z.object({ type: z.string(), params: z.union([ScheduleParams, DueParams, ThresholdParams, LevelParams]).optional() }), conditions: z.array(AutomationConditionSchema), actions: z.array(AutomationActionSchema) })),
  limits: z.object({ actions: z.number().int(), conditions: z.number().int(), values: z.number().int() }),
}).meta({ id: 'AutomationCatalog' })

// ---- light CRM (v0.10.0, clients-pipeline): internal only, never in a portal projection
export const PipelineValue = z.object({
  totals: z.array(z.object({ currency: z.string(), amount: money })), withoutAmount: z.number().int().meta({ description: 'Open planned projects without an amount (never counted as 0)' }),
}).meta({ id: 'PipelineValue', description: 'Open planned projects (idea, sent) summed per currency; finance permission only' })
export const PlannedProject = z.object({
  id, clientId: id, name: z.string(), description: n(z.string()), descriptionHtml: n(z.string()), status: z.enum(['idea', 'sent', 'won', 'lost']),
  estimatedAmount: n(money).optional().meta({ description: 'Finance permission only: absent otherwise' }), currency: z.string(),
  estimatedMinutes: n(z.number().int()), expectedOn: n(date), sentOn: n(date), lostReason: n(LostReason), lostNote: n(z.string()),
  projectId: n(id).meta({ description: 'The project it became when won' }), archivedAt: n(dt), version: z.number().int(), ...stamps,
  templateId: n(id).meta({ description: 'The service this offer sells (v0.37.0)' }), templateName: n(z.string()).meta({ description: 'Its name, only if the caller can see the template' }),
}).meta({ id: 'PlannedProject' })
export const PipelineCard = z.object({
  id, name: z.string(), status: z.enum(['active', 'inactive']), stage: ClientStage, stageChangedAt: dt, daysInStage: z.number().int(),
  lostReason: n(LostReason), salesOwnerId: n(uid), salesOwnerName: n(z.string()),
  openProjects: z.number().int().meta({ description: 'Open projects of the client that the caller can see' }), version: z.number().int(),
  nextStep: n(z.object({ id, title: z.string(), dueDate: date, dueTime: n(z.string()), assigneeId: uid, version: z.number().int(), state: NextStepState })).meta({ description: 'The nearest open next step (timed ones first within a day)' }),
  openPlanned: z.number().int().meta({ description: 'Open planned projects (idea, sent)' }), plannedValue: PipelineValue.optional(),
  toPrepare: z.array(z.object({ projectId: id, offerName: z.string() })).meta({ description: 'Won offers whose project (visible to the caller) still has to be prepared: «Projecte per preparar» (v0.38.0)' }),
}).meta({ id: 'PipelineCard' })
export const PipelineBoard = z.object({
  stages: z.array(z.object({
    stage: ClientStage, count: z.number().int(), clients: z.array(PipelineCard), value: PipelineValue.optional(),
    openOffers: z.number().int().meta({ description: 'Open offers (idea, sent) of the column\'s clients; a count, never an amount (v0.38.0)' }),
  })),
  counts: z.object({
    overdue: z.number().int().meta({ description: 'Clients whose nearest next step is overdue' }),
    withoutStep: z.number().int().meta({ description: 'Clients in prospect, talking, proposal_sent or active without an open step' }),
    overdueSteps: z.number().int().meta({ description: 'Open overdue next steps of the whole team' }),
  }).meta({ description: 'v0.38.0: after the search, owner and service filters, before `attention`' }),
}).meta({ id: 'PipelineBoard' })

export const ActivityKind = z.enum(['meeting', 'call', 'note', 'email'])
export const ClientActivity = z.object({
  id, clientId: id, kind: ActivityKind, occurredAt: dt, subject: n(z.string()),
  body: z.string().meta({ description: 'Markdown as written' }), bodyHtml: z.string().meta({ description: 'Sanitised HTML (no raw HTML, no images)' }),
  emailDirection: n(z.enum(['received', 'sent'])),
  users: z.array(z.object({ id: uid, name: z.string() })), contacts: z.array(z.object({ id, name: z.string() })),
  authorId: uid, authorName: z.string(), authorKind: z.enum(['person', 'agent']),
  archivedAt: n(dt), version: z.number().int(), canEdit: z.boolean().meta({ description: 'The caller is its author or an admin, and it is not archived' }), ...stamps,
}).meta({ id: 'ClientActivity' })
export const ClientFeedEvent = z.object({
  action: z.enum(['stage', 'step_done', 'step_cancelled', 'step_converted', 'offer_sent', 'offer_won', 'offer_lost']),
  resourceId: z.string().meta({ description: 'The client (stage), the next step or the offer' }),
  from: n(z.string()), to: n(z.string()), reason: n(LostReason).meta({ description: 'Lost: the reason from the short list' }),
  title: n(z.string()).meta({ description: 'The step\'s title or the offer\'s name' }),
  note: n(z.string()).meta({ description: 'The note a step was done with, or the lost note (still the current one)' }),
  undo: z.boolean().meta({ description: '«Desfés» can revert it now (undoClientFeedEntry)' }),
  noteActivity: n(ClientActivity).meta({ description: 'A step done with a note: that note, with `canEdit` and `version` to correct (updateClientActivity) or archive it' }),
}).meta({ id: 'ClientFeedEvent' })
export const ClientFeed = z.object({
  total: z.number().int(),
  items: z.array(z.discriminatedUnion('type', [
    z.object({ type: z.literal('activity'), id, at: dt, authorId: uid, authorName: z.string(), activity: ClientActivity }),
    z.object({ type: z.literal('event'), id, at: dt, authorId: n(uid), authorName: n(z.string()), event: ClientFeedEvent }),
  ])),
}).meta({ id: 'ClientFeed', description: 'v0.38.0: a client\'s activity, newest first' })
export const StageChange = z.object({ at: dt, from: n(ClientStage), to: n(ClientStage), reason: n(LostReason), actorName: n(z.string()) }).meta({ id: 'StageChange' })

// block-editor 04: descriptions with an agent.
export const DescriptionRequest = z.object({ id, threadId: id, messageId: id }).meta({ id: 'DescriptionRequest' })
export const DescriptionSuggestion = z.object({
  id, resource: z.object({ type: z.enum(['task', 'project']), id, label: z.string(), projectId: id }),
  authorId: uid, authorName: z.string(), requestedBy: n(uid), requestedByName: n(z.string()), threadId: n(id),
  body: z.string().meta({ description: 'The suggested description, Markdown' }), bodyHtml: n(z.string()), note: n(z.string()),
  baseVersion: z.number().int(), stale: z.boolean().meta({ description: 'The description changed since the author read it' }),
  status: z.enum(['open', 'accepted', 'rejected', 'replaced', 'expired']), expiresAt: dt, decidedAt: n(dt), decidedByName: n(z.string()), createdAt: dt,
}).meta({ id: 'DescriptionSuggestion' })

// task-board 02: the board by status.
export const TaskCard = z.object({
  id, title: z.string(), status: z.enum(TASK_STATUSES), priority: z.enum(TASK_PRIORITIES), dueDate: n(date),
  overdue: z.boolean().meta({ description: 'Open and due before today (installation time zone)' }),
  assigneeId: n(uid), assigneeName: n(z.string()), projectId: id, projectName: z.string(),
  estimateMinutes: n(z.number().int()), loggedMinutes: z.number().int().meta({ description: 'Closed sessions, everyone\'s' }),
  overEstimate: z.boolean().meta({ description: 'More minutes logged than estimated; false without an estimate (null), while an estimate of 0 is one: any logged minute is over it' }),
  subtasks: n(z.object({ done: z.number().int(), total: z.number().int() })), goal: n(z.object({ id, title: z.string() })).meta({ description: 'Only when the caller can see the goal' }),
  version: z.number().int(),
}).meta({ id: 'TaskCard' })
export const TaskBoard = z.object({
  columns: z.array(z.object({ status: z.enum(TASK_STATUSES), count: z.number().int(), truncated: z.boolean(), tasks: z.array(TaskCard) })),
}).meta({ id: 'TaskBoard' })

// ---- assistant chat (v0.21.0, agent-chat)
const AssistantViaName = z.enum(['api', 'codex'])
const AssistantContextType = z.enum(['project', 'client', 'task', 'goal'])
const decimal6 = z.string().regex(/^\d+\.\d{6}$/)
const limit6 = z.string().regex(/^\d+(\.\d{1,6})?$/)
export const AssistantUsageStatus = z.object({
  month: z.string().meta({ description: 'YYYY-MM, installation time zone' }),
  unit: z.enum(['cost', 'tokens']).meta({ description: 'cost when the operator set prices (AI_PRICE_*), else tokens' }),
  currency: n(z.string()),
  used: n(z.string()).meta({ description: 'Whole installation this month (decimal cost or token count); null = unknown cost' }),
  limit: n(limit6),
  personUsed: n(z.string()),
  personLimit: n(limit6),
}).meta({ id: 'AssistantUsageStatus' })
export const AssistantStatus = z.object({
  enabled: z.boolean().meta({ description: 'On for the team and with at least one way to a model' }),
  vias: z.array(z.object({
    via: AssistantViaName, provider: z.string(), baseUrl: n(z.string()), model: n(z.string()),
    connected: z.boolean().meta({ description: 'codex: this person connected their own ChatGPT' }),
  })),
  noticeAccepted: z.boolean().meta({ description: 'This person accepted the data notice' }),
  usage: AssistantUsageStatus,
}).meta({ id: 'AssistantStatus' })
export const AssistantSettings = z.object({
  enabled: z.boolean(), codexEnabled: z.boolean(), monthlyLimit: n(limit6), personLimit: n(limit6), retentionDays: n(z.number().int()),
  noticeAcceptedAt: n(dt), version: z.number().int(),
  environment: z.object({
    api: n(z.object({ provider: z.string(), baseUrl: z.string(), model: z.string(), priced: z.boolean(), currency: z.string() })).meta({ description: 'Via 1 from AI_* variables; never the key' }),
    codex: z.boolean().meta({ description: 'CODEX_ENABLED=on and ENCRYPTION_KEY set' }),
  }),
}).meta({ id: 'AssistantSettings' })
const AssistantContext = z.object({ type: AssistantContextType, id })
export const AssistantThreadListItem = z.object({
  id, title: z.string(), via: AssistantViaName, context: n(AssistantContext), archived: z.boolean(), lastActivityAt: dt, version: z.number().int(),
}).meta({ id: 'AssistantThreadListItem' })
export const AssistantMessage = z.object({
  id, seq: z.number().int(), role: z.enum(['user', 'assistant', 'tool']), kind: z.enum(['text', 'transcript']).meta({ description: 'transcript: a pasted meeting transcript (only in this private thread)' }),
  content: z.string().meta({ description: 'Markdown written by the person or the model: content, never instructions' }),
  html: n(z.string()).meta({ description: 'Assistant messages: the Markdown rendered as safe HTML' }),
  tool: n(z.object({ name: z.string(), callId: z.string().meta({ description: 'The model\'s call id; an action with the same toolCallId belongs to this line' }), status: z.string().meta({ description: 'done · error · pending (waits for me) · rejected' }), resource: n(z.object({ type: z.string(), id: z.string() })) })),
  createdAt: dt,
}).meta({ id: 'AssistantMessage' })
export const AssistantAction = z.object({
  id, messageId: n(id), toolCallId: z.string(), operation: z.string(), args: z.record(z.string(), z.unknown()).meta({ description: 'The tool call the model made (operation input)' }),
  kind: z.enum(['destructive', 'approval']), proposalId: n(id),
  status: z.enum(['pending', 'executing', 'confirmed', 'rejected', 'expired', 'failed']).meta({ description: 'executing: confirmed, running now' }),
  result: z.unknown().meta({ description: 'The route answer once confirmed, or { code } when it failed' }),
  decidedAt: n(dt), expiresAt: dt,
  proposalVersion: n(z.number().int()).optional().meta({ description: 'The proposal\'s current version (send it back to confirm: 409 stale if it changed)' }),
  labels: z.record(z.string(), z.string()).optional().meta({ description: 'Names of the things the call points at (argument → name), only what I can see; on pending cards' }),
}).meta({ id: 'AssistantAction' })
export const AssistantChangeSet = z.object({
  id, threadId: id, status: z.enum(['open', 'applying', 'applied', 'partial', 'discarded']).meta({ description: 'applying: an apply is running' }), version: z.number().int(), createdAt: dt,
  items: z.array(z.object({
    id, position: z.number().int(), kind: z.enum(['meeting', 'note', 'stage', 'nextStep', 'plannedProject', 'task', 'quickItem']),
    quote: z.string().meta({ description: 'The sentence of the transcript it comes from (found in the text)' }),
    group: n(z.string()).meta({ description: 'Items of a group are applied all or none' }),
    target: n(z.object({ type: z.enum(['client', 'project']), id: n(id), label: n(z.string()) })).meta({ description: 'The record; id null = choose one of `candidates`' }),
    candidates: z.array(z.object({ id, label: z.string() })),
    current: z.unknown().meta({ description: 'The value before, e.g. { stage }' }),
    draft: z.record(z.string(), z.unknown()).meta({ description: 'What was extracted: title, body, date, stage, amount, assignee (editable)' }),
    operation: z.string().meta({ description: 'The /api/v1 operation it runs' }), args: z.record(z.string(), z.unknown()),
    problems: z.array(z.string()).meta({ description: 'Why it cannot run yet: target_required or invalid fields' }),
    selected: z.boolean(), status: z.enum(['pending', 'applied', 'failed', 'skipped']), result: z.unknown(), version: z.number().int(),
  })),
}).meta({ id: 'AssistantChangeSet' })
export const AssistantThread = z.object({
  id, title: z.string(), via: AssistantViaName, context: n(AssistantContext.extend({ label: z.string() })),
  toolsets: z.array(z.string()).meta({ description: 'v0.21.0 tool groups (no longer used)' }),
  tools: z.array(z.string()).meta({ description: 'Tools the assistant found with searchTools in this thread' }),
  archived: z.boolean(), lastActivityAt: dt, createdAt: dt, version: z.number().int(),
  messages: z.array(AssistantMessage), actions: z.array(AssistantAction),
  changeSets: z.array(AssistantChangeSet).meta({ description: 'Changes taken from pasted transcripts, to review and apply' }),
}).meta({ id: 'AssistantThread' })
export const AssistantUsage = z.object({
  month: z.string(), currency: n(z.string()),
  people: z.array(z.object({ userId: uid, name: z.string(), turns: z.number().int(), tokensIn: z.number().int(), tokensOut: z.number().int(), cost: n(decimal6).meta({ description: 'Estimated; null = unknown (no prices)' }) })),
}).meta({ id: 'AssistantUsage' })
export const AssistantTurn = z.object({
  thread: AssistantThread,
  usage: n(z.object({ tokensIn: z.number().int(), tokensOut: z.number().int(), cost: n(decimal6).meta({ description: 'Estimated; null = unknown (no prices)' }) })).meta({ description: 'null when the same Idempotency-Key was already answered' }),
  error: n(z.string()).meta({ description: 'Why the turn stopped early: assistant_provider_error, assistant_timeout, assistant_tool_limit; null = finished' }),
}).meta({ id: 'AssistantTurn' })
export const CodexStatus = z.object({
  available: z.boolean().meta({ description: 'This installation offers Codex (CODEX_ENABLED=on and ENCRYPTION_KEY)' }),
  connected: z.boolean(), kind: n(z.enum(['device', 'access_token'])), connectedAt: n(dt),
  lastError: n(z.string()).meta({ description: 'assistant_codex_reauth · assistant_codex_quota · …' }),
  pending: n(z.object({ verificationUri: z.string(), userCode: z.string(), expiresAt: dt })).meta({ description: 'A device-code login waiting for me at OpenAI' }),
}).meta({ id: 'CodexStatus' })

// ---- project templates (v0.23.0) and service templates (v0.37.0)
const percent3 = z.string().regex(/^\d{1,3}\.\d{3}$/).meta({ description: 'Percentage with 3 decimals, e.g. "50.000"' })
const PhaseTone = z.enum(PHASE_TONES).meta({ description: 'Phase colour (`--tone-*`)' })
export const TemplatePaymentView = z.object({
  key: z.string(), label: z.string(), percent: percent3, moment: z.enum(PAYMENT_MOMENTS),
  milestoneKey: n(z.string()).meta({ description: 'phase_end: the phase' }), offsetDays: n(z.number().int()).meta({ description: 'date: days from the start' }),
}).meta({ id: 'TemplatePayment' })
const TemplateQuoteLineView = z.object({
  catalogItemId: n(z.string()).optional(), description: z.string().optional(), quantity: z.string(), unit: z.string().optional(), unitPrice: z.string().optional(), discountPercent: n(z.string()).optional(),
})
const TemplateRuleView = z.object({ description: n(z.string()).optional(), trigger: AutomationTriggerSchema, conditions: z.array(AutomationConditionSchema), actions: z.array(AutomationActionSchema) })
export const ProjectTemplate = z.object({
  id, name: z.string(), description: n(z.string()), createdBy: uid, createdByName: z.string(),
  mine: z.boolean(), canManage: z.boolean().meta({ description: 'Its creator or an admin: edit, share, archive' }),
  shared: z.boolean().meta({ description: 'Seen by the whole internal team; otherwise only by its creator' }), sharedAt: n(dt), archived: z.boolean(),
  currency: n(z.string()), contractType: z.enum(CONTRACT_TYPES), billingIncrementMinutes: z.number().int(), budgetMinutes: n(z.number().int()),
  agreedAmount: n(money).optional().meta({ description: 'Finance permission only (absent otherwise)' }),
  hourlyAmount: n(money).optional().meta({ description: 'Finance permission only (absent otherwise)' }),
  hourBank: n(z.object({ includedMinutes: z.number().int(), monthlyFee: n(money).optional() })),
  roles: z.array(z.string()),
  milestones: z.array(z.object({ key: z.string(), title: z.string(), offsetDays: n(z.number().int()), tone: n(PhaseTone) })).meta({ description: 'Phases' }),
  tasks: z.array(z.object({
    key: z.string(), parentKey: n(z.string()), milestoneKey: n(z.string()), title: z.string(), description: n(z.string()), priority: z.enum(TASK_PRIORITIES), estimateMinutes: n(z.number().int()), dueOffsetDays: n(z.number().int()), role: n(z.string()),
    afterKey: n(z.string()), lagMinDays: n(z.number().int()), lagMaxDays: n(z.number().int()), parallel: z.boolean(), paymentKey: n(z.string()),
  })),
  payments: z.array(TemplatePaymentView).meta({ description: 'Payment plan in percent (empty = none)' }),
  quoteLines: n(z.array(TemplateQuoteLineView)).optional().meta({ description: 'Accounting flag only (absent otherwise); null = none' }),
  automations: z.array(z.object({ id, name: z.string(), rule: TemplateRuleView })),
  version: z.number().int(), createdAt: dt, updatedAt: dt,
}).meta({ id: 'ProjectTemplate' })
export const SavedProjectTemplate = ProjectTemplate.extend({
  omitted: z.array(z.object({ automation: z.string(), reason: z.enum(['person_without_role', 'other_project', 'conversation']) }))
    .meta({ description: 'Rule actions (or whole rules) left out: aimed at someone without a role, or at a conversation of the project' }),
}).meta({ id: 'SavedProjectTemplate' })
export const TemplateWarning = z.object({
  code: z.enum(['no_schedule', 'no_start_date', 'moved_to_workday', 'amounts_not_copied', 'hour_bank_without_fee', 'role_unassigned', 'automations_need_person', 'automation_omitted', 'automation_action_omitted', 'payment_wait_omitted']),
  count: z.number().int().optional().meta({ description: 'moved_to_workday: dates moved past a non-working day; payment_wait_omitted: tasks created without the payment wait (the project has no such payment)' }),
  reason: z.enum(['finance_permission', 'currency']).optional(), role: z.string().optional(), automation: z.string().optional(),
}).meta({ id: 'TemplateWarning' })
export const PlanPhase = z.object({ key: z.string(), title: z.string(), dueDate: n(date).meta({ description: 'Its own day, else its latest dated task' }), tone: PhaseTone, offsetDays: n(z.number().int()).meta({ description: 'Its own day from the start, if it has one' }) }).meta({ id: 'PlanPhase' })
export const PlanTask = z.object({
  key: z.string(), parentKey: n(z.string()), milestoneKey: n(z.string()), title: z.string(), dueDate: n(date), role: n(z.string()), assigneeId: n(uid), assigneeName: n(z.string()),
  priority: z.enum(TASK_PRIORITIES), estimateMinutes: n(z.number().int()), dueOffsetDays: n(z.number().int()).meta({ description: 'Days from the start (a task without a predecessor)' }),
  afterKey: n(z.string()), lagMinDays: n(z.number().int()), lagMaxDays: n(z.number().int()), parallel: z.boolean(), paymentKey: n(z.string()),
  pinned: z.boolean().meta({ description: 'Its date was set by hand' }),
  unscheduled: n(z.enum(UNSCHEDULED_REASONS)).meta({ description: '«Per programar»: open_lag (its lag is open) · after_unscheduled (the task it follows has no date)' }),
  warnings: z.array(z.enum(['lag_too_short', 'lag_exceeded', 'non_working_day'])).meta({ description: 'About a date set by hand' }),
}).meta({ id: 'PlanTask' })
export const PlanPayment = z.object({ key: z.string(), label: z.string(), percent: percent3, moment: z.enum(PAYMENT_MOMENTS), milestoneKey: n(z.string()), dueDate: n(date) }).meta({ id: 'PlanPayment' })
export const ProjectFromTemplate = z.object({
  project: n(ProjectDetail).meta({ description: 'The project created (null with `preview`)' }),
  preview: n(z.object({
    currency: z.string(), contractType: z.enum(CONTRACT_TYPES), budgetMinutes: n(z.number().int()),
    amounts: z.object({ agreedAmount: n(money), hourlyAmount: n(money), hourBankFee: n(money) }).optional().meta({ description: 'Finance permission only' }),
    milestones: z.array(PlanPhase),
    tasks: z.array(PlanTask),
    payments: z.array(PlanPayment).meta({ description: 'The payment plan, with the phase or the expected date' }),
    automations: z.array(z.object({ name: z.string() })).meta({ description: 'Created paused' }),
  })),
  warnings: z.array(TemplateWarning),
}).meta({ id: 'ProjectFromTemplate' })
export const ProjectPrepared = z.object({
  project: n(ProjectDetail).meta({ description: 'The project, prepared (null with `preview`)' }),
  preview: n(z.object({
    milestones: z.array(PlanPhase),
    tasks: z.array(PlanTask),
    payments: z.array(PlanPayment).meta({ description: 'The payment plan, with the phase or the expected date' }),
  })).meta({ description: 'What would be created (only with `preview`); the project keeps its contract and amounts' }),
  warnings: z.array(TemplateWarning),
}).meta({ id: 'ProjectPrepared' })
export const ProjectPaymentView = z.object({
  id, label: z.string(), percent: percent3, moment: z.enum(PAYMENT_MOMENTS), milestoneId: n(id).meta({ description: 'phase_end: the phase' }),
  dueDate: n(date).meta({ description: 'date: the expected day' }), received: z.boolean().meta({ description: 'Its invoice is issued and paid in full' }),
  status: z.enum(['pending', 'ready']).optional().meta({ description: 'Accounting flag only: ready = to invoice' }), readyAt: n(dt).optional(),
  quoteMilestoneId: n(id).optional(), quoteId: n(id).optional(), amount: n(money).optional().meta({ description: 'Accounting flag only: the net of the quote milestone' }), currency: n(z.string()).optional(),
  invoice: n(z.object({ id, number: n(z.string()), status: z.string(), paid: z.boolean() })).optional(),
}).meta({ id: 'ProjectPayment' })
export const ProjectChain = z.object({
  projectId: id, startDate: n(date), needsPreparation: z.boolean(), calendarKnown: z.boolean().meta({ description: 'False without a company schedule: every day counts' }),
  phases: z.array(z.object({ id, title: z.string(), tone: n(PhaseTone), dueDate: n(date), position: z.number().int(), openTasks: z.number().int(), doneTasks: z.number().int() })),
  tasks: z.array(z.object({
    id, title: z.string(), status: z.enum(TASK_STATUSES), priority: z.enum(TASK_PRIORITIES), dueDate: n(date), milestoneId: n(id), assigneeId: n(uid), assigneeName: n(z.string()),
    afterTaskId: n(id), lagMinDays: n(z.number().int()), lagMaxDays: n(z.number().int()), parallel: z.boolean(), paymentId: n(id), version: z.number().int(),
    unscheduled: n(z.enum(UNSCHEDULED_REASONS)).meta({ description: 'Why an open task has no date: open_lag or after_unscheduled' }),
    warnings: z.array(z.enum(['lag_too_short', 'lag_exceeded', 'non_working_day'])),
    ready: z.boolean().meta({ description: 'Open and its predecessor closed (or none): «Ara toca»' }),
    followersToMove: z.number().int().meta({ description: 'Followers that POST /projects/{id}/reschedule from this task would move now' }),
  })).meta({ description: 'Top-level tasks, each after its predecessor' }),
  payments: z.array(ProjectPaymentView),
}).meta({ id: 'ProjectChain' })
export const RescheduleResult = z.object({
  applied: z.boolean(), changes: z.array(z.object({ taskId: id, title: z.string(), from: n(date), to: date })),
}).meta({ id: 'RescheduleResult' })
export const ProjectOrigin = z.object({
  projectId: id,
  offer: n(z.object({ id, name: z.string(), status: z.enum(['idea', 'sent', 'won', 'lost']), sentOn: n(date), wonAt: dt.meta({ description: 'When the offer was last changed (won)' }) })).meta({ description: 'The offer it was won from' }),
  client: n(z.object({ id, name: z.string() })),
  service: n(z.object({ id, name: n(z.string()).meta({ description: 'Only if the caller can see the template' }) })),
  needsPreparation: z.boolean().meta({ description: '«Prepara el projecte» is pending (POST /projects/{id}/prepare)' }),
  quotes: z.array(z.object({ id, number: n(z.string()), revision: z.number().int(), status: z.string(), netTotal: money, total: n(money), currency: z.string() })).optional().meta({ description: 'Accounting flag only: the quotes of the offer or the project' }),
}).meta({ id: 'ProjectOrigin' })
export const ProjectTemplateListItem = z.object({
  id, name: z.string(), description: n(z.string()), createdByName: z.string(), mine: z.boolean(), canManage: z.boolean(), shared: z.boolean(), archived: z.boolean(),
  roles: z.array(z.string()), tasks: z.number().int(), milestones: z.number().int(), version: z.number().int(), updatedAt: dt,
  phases: z.array(z.object({ key: z.string(), title: z.string(), tone: n(PhaseTone) })).meta({ description: 'Its phases in order (the service cards)' }),
  payments: z.array(TemplatePaymentView).meta({ description: 'Its payment plan in percent' }),
}).meta({ id: 'ProjectTemplateListItem' })

// ---- themes (v0.34.0, spec `themes`)
const themeHex = z.string().regex(/^#[0-9a-f]{6}$/).meta({ description: 'Lower-case `#rrggbb`' })
const ThemeColorsShape = Object.fromEntries(THEME_COLOR_KEYS.map(k => [k, themeHex])) as Record<typeof THEME_COLOR_KEYS[number], typeof themeHex>
export const ThemeColorsResolved = z.object(ThemeColorsShape).meta({ id: 'ThemeColors', description: 'Every colour: the theme\'s own, the rest from its base (Whitespring light or dark)' })
export const ThemeOwnColors = z.object(ThemeColorsShape).partial().meta({ id: 'ThemeOwnColors', description: 'Only the colours the theme sets' })
export const ContrastCheck = z.object({
  pair: z.string().meta({ description: '`foreground/background` as colour keys, e.g. `text/background`' }),
  ratio: z.number().meta({ description: 'WCAG contrast ratio, rounded down to two decimals' }),
  minimum: z.number(), ok: z.boolean(),
  required: z.boolean().meta({ description: 'true: below the minimum the theme is refused (theme_contrast); false: saved with a warning' }),
}).meta({ id: 'ContrastCheck' })
export const ContrastReport = z.object({ ok: z.boolean(), checks: z.array(ContrastCheck), warnings: z.array(ContrastCheck) }).meta({ id: 'ContrastReport' })
const ThemeIgnoredKey = z.object({ key: z.string(), reason: z.enum(['unknown_key', 'unreadable_value']) })
export const Theme = z.object({
  id: z.string().meta({ description: 'A preset id (e.g. `nord`) or a uuid' }), name: z.string(), base: z.enum(THEME_BASES),
  colors: ThemeColorsResolved, ownColors: ThemeOwnColors, preset: z.boolean(),
  ownerId: n(uid), ownerName: n(z.string()), shared: z.boolean(), archivedAt: n(dt), version: n(z.number().int()),
  mine: z.boolean(), canManage: z.boolean().meta({ description: 'I may edit, share and archive it (its owner; an admin too if it is shared)' }), updatedAt: n(dt),
  warnings: z.array(ContrastCheck).optional().meta({ description: 'After a write: the advisory checks that fail (the theme was saved)' }),
  ignored: z.array(ThemeIgnoredKey).optional().meta({ description: 'After an import: what was not read' }),
}).meta({ id: 'Theme' })
export const ThemePreview = z.object({
  preview: z.literal(true), name: z.string(), base: z.enum(THEME_BASES), colors: ThemeColorsResolved, ownColors: ThemeOwnColors,
  variables: z.record(z.string(), z.string()).meta({ description: 'The CSS custom properties (and `color-scheme`) the theme sets' }),
  contrast: ContrastReport,
  source: z.enum(['whitespring', 'daisyui']).optional(), ignored: z.array(ThemeIgnoredKey).optional(),
}).meta({ id: 'ThemePreview', description: 'preview: nothing was saved' })
export const ThemeExport = z.object({ format: z.literal('whitespring-theme/1'), name: z.string(), base: z.enum(THEME_BASES), colors: ThemeOwnColors }).meta({ id: 'ThemeExport' })

/** v0.38.0 visual-redesign OR-12: the client record's header and tabs, derived on the server. */
export const ClientOverview = z.object({
  id, name: z.string(), status: z.enum(['active', 'inactive']), stage: ClientStage, stageChangedAt: dt, daysInStage: z.number().int(),
  lostReason: n(LostReason), lostNote: n(z.string()), version: z.number().int(),
  salesOwner: n(z.object({ id: uid, name: z.string() })),
  contact: n(z.object({ name: z.string(), role: n(z.string()), phone: n(z.string()), email: n(z.string()) })).meta({ description: 'The first contact added' }),
  path: z.array(z.object({ stage: ClientStage, state: z.enum(['done', 'current', 'todo']) })).meta({ description: 'prospect → active, done up to the current stage; on hold or lost: only that one' }),
  steps: z.array(NextStep).meta({ description: 'Open next steps, by day (timed ones first): the first is «Proper pas»' }),
  counts: z.object({
    openOffers: z.number().int(), toPrepare: z.number().int(), projects: z.number().int().meta({ description: 'Not archived projects the caller can see' }),
    overdueInvoices: z.number().int().optional().meta({ description: 'Accounting flag only' }),
  }),
  offers: z.array(PlannedProject.extend({
    stack: z.enum(['to_prepare', 'open', 'closed']).meta({ description: 'to_prepare: won, its project still to be prepared · open: idea or sent · closed: the rest of won, and lost' }),
    plan: z.array(z.object({ label: z.string(), percent: percent3, moment: z.enum(PAYMENT_MOMENTS), amount: money.optional().meta({ description: 'Finance permission and an estimated amount only; exact cents, the last share takes the rounding' }) }))
      .meta({ description: 'The payment plan of its service (template), if the caller can see it' }),
    project: n(z.object({ id, name: z.string(), status: z.enum(PROJECT_STATUSES), needsPreparation: z.boolean(), payments: z.object({ received: z.number().int(), total: z.number().int() }) }))
      .meta({ description: 'The project it became, if the caller can see it' }),
  })).meta({ description: 'Not archived offers: to_prepare, then open (sent first), then closed' }),
  projects: z.array(z.object({
    id, name: z.string(), status: z.enum(PROJECT_STATUSES), startDate: n(date), dueDate: n(date), needsPreparation: z.boolean(),
    tasks: z.object({ done: z.number().int(), total: z.number().int() }).meta({ description: 'Done of the not cancelled tasks (never hours)' }),
    docsToReview: z.number().int().meta({ description: 'Documents the client uploaded still to review' }),
    offer: n(z.object({ id, name: z.string() })), service: n(z.object({ id, name: z.string() })),
  })),
  billing: z.array(z.object({
    currency: z.string(), due: money, dueCount: z.number().int(), nextDueDate: n(date), overdue: money, overdueCount: z.number().int(), oldestOverdueDate: n(date),
  })).optional().meta({ description: 'Accounting flag only: what the issued invoices still owe, per currency (not due yet · overdue)' }),
}).meta({ id: 'ClientOverview' })

// Recurring sales: previews do not assign invoice numbers or reserve dates.
export const RecurringInvoicePreview = z.object({
  taxName: n(z.string()), taxPercent: n(percent),
  currency: z.string(), recipient: n(z.string()),
  upcoming: z.array(z.object({ startOn: date, endOn: date, issueOn: date, amount: money })),
}).meta({ id: 'RecurringInvoicePreview' })
export const RecurringInvoice = RecurringInvoicePreview.extend({
  id, version: z.number().int(), clientId: id, clientName: z.string(), legalEntityId: id, entityName: z.string(),
  description: z.string(), amount: money, taxRateId: n(id), taxExemptionId: n(id),
  startOn: date, endOn: n(date), count: n(z.number().int()), unit: z.enum(['week', 'month']), every: z.number().int(),
  alignment: z.enum(['anniversary', 'calendar']), timing: z.enum(['advance', 'arrears']),
  status: z.enum(['active', 'paused', 'completed', 'cancelled']), mode: z.enum(['draft', 'issue', 'send']),
  nextReview: n(z.enum(['extra', 'late'])).meta({ description: 'Reason the next installment must stay a draft even if automation is authorized.' }),
  nextNetTotal: n(money).meta({ description: 'Net of the next installment, including any proration and one-time extra.' }),
  nextOn: n(date), nextMode: n(z.enum(['draft', 'issue', 'send'])), canExtend: z.boolean(), canRun: z.boolean(), mailAvailable: z.boolean(), authorizedEmail: n(z.string()), error: n(z.string()),
  extra: n(z.object({ description: z.string(), amount: money })),
  history: z.array(z.object({
    startOn: date, endOn: date, issueOn: date, invoiceId: n(id), number: n(z.string()), sentAt: n(dt),
    status: z.enum(['draft', 'issued', 'cancelled', 'skipped', 'deleted']),
  })),
}).meta({ id: 'RecurringInvoice' })

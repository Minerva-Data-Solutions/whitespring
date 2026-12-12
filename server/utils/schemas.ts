import { z } from 'zod'

// Shared request schemas. Dates without time stay strings (YYYY-MM-DD); instants are ISO strings parsed to Date.
export const id = z.uuid()
export const dateOnly = z.iso.date()
export const instant = z.iso.datetime({ offset: true }).transform(s => new Date(s))
export const money = z.string().regex(/^\d{1,12}(\.\d{1,2})?$/)
/** An amount above 0 (accounting-assets: a cost, a threshold). */
export const positiveMoney = money.refine(v => /[1-9]/.test(v), { message: 'more than 0' })
/** An amount with sign (accounting-treasury: an opening balance, an adjustment). */
export const signedMoney = z.string().regex(/^-?\d{1,12}(\.\d{1,2})?$/)
/** How an export answers: a CSV file (default) or JSON (`format=json`; MCP and assistant tools always ask for it). */
export const exportFormat = z.enum(['csv', 'json']).optional().meta({ description: 'csv (default, a file) or json' })
/** A civil month, YYYY-MM. */
export const yearMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/)
export const minutes = z.number().int().min(0).max(10_000_000)
export const text = (max = 200) => z.string().trim().min(1).max(max)
export const optText = (max = 5000) => z.string().trim().max(max).nullish()
export const version = z.object({ version: z.number().int().positive() })
/** A yes/no query filter (`?active=true`): omitted = no filter (undefined). */
export const flag = z.enum(['true', 'false']).optional().transform(v => (v === undefined ? undefined : v === 'true'))
/** Comma-separated enum filter (`?status=a,b`). The regex both validates and documents the allowed values. */
export const csvList = <T extends string>(values: readonly [T, ...T[]]) => {
  const one = values.join('|')
  return z.string().regex(new RegExp(`^(${one})(,(${one}))*$`))
    .meta({ description: `Comma-separated list of: ${values.join(', ')}` })
    .optional().transform(s => (s ? (s.split(',') as T[]) : undefined))
}

const country = z.string().regex(/^[A-Z]{2}$/).nullish().meta({ description: 'ISO 3166-1 alpha-2, e.g. AD' })
const dueDays = z.number().int().min(0).max(365)
/** Postal address (accounting-invoicing OR-1). Omitted fields keep their value. */
const address = {
  addressLine1: optText(200), addressLine2: optText(200), postalCode: optText(20), city: optText(100), region: optText(100),
}

export const LegalEntityBody = z.object({
  name: text(), taxId: optText(50), country,
  currency: z.string().regex(/^[A-Z]{3}$/), active: z.boolean().default(true),
  // Fiscal data and document template (accounting-invoicing OR-1).
  legalName: optText(200), ...address,
  registryText: optText(500).meta({ description: 'Registry line printed on documents' }),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullish().meta({ description: 'Document accent colour, #RRGGBB' }),
  footerText: optText(1000), defaultNotes: optText(2000),
  defaultDueDays: dueDays.optional().meta({ description: 'Days to pay when the client has none (default 30)' }),
  // Proposed tax (OR-2): ids of this company's own active rate and exemption reason. Omitted = kept; null = none.
  defaultTaxRateId: id.nullish().meta({ description: 'Tax rate proposed for clients of the company\'s country' }),
  foreignExemptionId: id.nullish().meta({ description: '«No tax» reason proposed for clients of other countries' }),
})

export const ClientBody = z.object({
  name: text(), legalName: optText(200), taxId: optText(50), email: z.email().nullish(), phone: optText(50),
  locale: z.string().min(2).max(10).default('ca'), status: z.enum(['active', 'inactive']).default('active'), notes: optText(),
  // Fiscal data (accounting-invoicing OR-1): optional; omitted = kept.
  ...address, country,
  isBusiness: z.boolean().optional().meta({ description: 'A company (true) or a private person (false)' }),
  billingEmail: z.email().nullish().meta({ description: 'Where invoices go; null = none' }),
  dueDays: dueDays.nullish().meta({ description: 'Days to pay; null = the issuing company\'s default' }),
})

export const ContactBody = z.object({ name: text(), email: z.email().nullish(), phone: optText(50), role: optText(100) })

export const ExternalRefBody = z.object({ provider: z.enum(['notion', 'akaunting', 'other']), label: optText(200), url: z.url({ protocol: /^https?$/ }) })

export const ProjectBody = z.object({
  areaId: id, clientId: id.nullish(), legalEntityId: id.nullish(), name: text(), description: optText(),
  status: z.enum(['draft', 'active', 'on_hold', 'completed', 'archived']).optional(), ownerId: z.string().optional(),
  startDate: dateOnly.nullish(), dueDate: dateOnly.nullish(), currency: z.string().regex(/^[A-Z]{3}$/).optional(),
  estimatedRemainingMinutes: minutes.nullish(), agreedAmount: money.nullish(), budgetMinutes: minutes.nullish(),
  hourlyAmount: money.nullish().meta({ description: 'Hourly projects: the hourly price from its start. Omitted = inherited from the client or the company (GET /hourly-prices); null = none' }),
  contractType: z.enum(['fixed_price', 'hourly']).optional().meta({ description: '`hourly`: billed by rounded sessions × the project hourly price; change it later with PATCH /projects/{id}/billing' }),
  billingIncrementMinutes: z.union([z.literal(1), z.literal(6), z.literal(15), z.literal(30)]).optional().meta({ description: 'Hourly projects: each session is rounded up to this many minutes' }),
})

export const MilestoneBody = z.object({ title: text(), dueDate: dateOnly.nullish(), status: z.enum(['open', 'done']).optional(), position: z.number().int().optional() })

export const TaskBody = z.object({
  title: text(300), description: optText(), status: z.enum(['pending', 'ready', 'in_progress', 'blocked', 'in_review', 'done', 'cancelled']).optional(),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(), assigneeId: z.string().nullish(), milestoneId: id.nullish(),
  reviewerId: z.string().nullish().meta({ description: 'Who reviews it (optional, an internal person or agent): while `in_review` the task is theirs in GET /tasks/team' }),
  parentId: id.nullish(), estimateMinutes: minutes.nullish(), dueDate: dateOnly.nullish(),
  // v0.37.0 (offer-to-project): the chain. One predecessor, top-level tasks of the same project; a cycle is 400 dependency_cycle.
  afterTaskId: id.nullish().meta({ description: 'The task this one comes after (same project, both top-level); null = none' }),
  lagMinDays: z.number().int().min(0).max(366).nullish().meta({ description: 'Working days after the predecessor\'s due date (0 = the same day); null = open («per programar»)' }),
  lagMaxDays: z.number().int().min(0).max(366).nullish().meta({ description: 'Upper end of a range; null = fixed (or open)' }),
  parallel: z.boolean().optional().meta({ description: 'Can be done at the same time as other parallel tasks: their blocks do not conflict in Today' }),
  paymentId: id.nullish().meta({ description: 'Waits for this payment of the project («Cobrament pendent»); it can start anyway. Null lifts the wait (audited)' }),
})

export const BlockBody = z.object({ taskId: id, startsAt: instant, endsAt: instant, note: optText(1000), userId: z.string().optional() })

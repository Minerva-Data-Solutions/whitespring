import { z } from 'zod'

// Shared request schemas. Dates without time stay strings (YYYY-MM-DD); instants are ISO strings parsed to Date.
export const id = z.uuid()
export const dateOnly = z.iso.date()
export const instant = z.iso.datetime({ offset: true }).transform(s => new Date(s))
export const money = z.string().regex(/^\d{1,12}(\.\d{1,2})?$/)
export const minutes = z.number().int().min(0).max(10_000_000)
export const text = (max = 200) => z.string().trim().min(1).max(max)
export const optText = (max = 5000) => z.string().trim().max(max).nullish()
export const version = z.object({ version: z.number().int().positive() })
/** Comma-separated enum filter (`?status=a,b`). The regex both validates and documents the allowed values. */
export const csvList = <T extends string>(values: readonly [T, ...T[]]) => {
  const one = values.join('|')
  return z.string().regex(new RegExp(`^(${one})(,(${one}))*$`))
    .meta({ description: `Comma-separated list of: ${values.join(', ')}` })
    .optional().transform(s => (s ? (s.split(',') as T[]) : undefined))
}

export const LegalEntityBody = z.object({
  name: text(), taxId: optText(50), country: z.string().regex(/^[A-Z]{2}$/).nullish(),
  currency: z.string().regex(/^[A-Z]{3}$/), active: z.boolean().default(true),
})

export const ClientBody = z.object({
  name: text(), legalName: optText(200), taxId: optText(50), email: z.email().nullish(), phone: optText(50),
  locale: z.string().min(2).max(10).default('ca'), status: z.enum(['active', 'inactive']).default('active'), notes: optText(),
})

export const ContactBody = z.object({ name: text(), email: z.email().nullish(), phone: optText(50), role: optText(100) })

export const ExternalRefBody = z.object({ provider: z.enum(['notion', 'akaunting', 'other']), label: optText(200), url: z.url({ protocol: /^https?$/ }) })

export const ProjectBody = z.object({
  areaId: id, clientId: id.nullish(), legalEntityId: id.nullish(), name: text(), description: optText(),
  status: z.enum(['draft', 'active', 'on_hold', 'completed', 'archived']).optional(), ownerId: z.string().optional(),
  startDate: dateOnly.nullish(), dueDate: dateOnly.nullish(), currency: z.string().regex(/^[A-Z]{3}$/).optional(),
  estimatedRemainingMinutes: minutes.nullish(), agreedAmount: money.nullish(), budgetMinutes: minutes.nullish(),
  contractType: z.enum(['fixed_price', 'hourly']).optional().meta({ description: '`hourly`: billed by rounded sessions × the project hourly price; change it later with PATCH /projects/{id}/billing' }),
  billingIncrementMinutes: z.union([z.literal(1), z.literal(6), z.literal(15), z.literal(30)]).optional().meta({ description: 'Hourly projects: each session is rounded up to this many minutes' }),
})

export const MilestoneBody = z.object({ title: text(), dueDate: dateOnly.nullish(), status: z.enum(['open', 'done']).optional(), position: z.number().int().optional() })

export const TaskBody = z.object({
  title: text(300), description: optText(), status: z.enum(['pending', 'ready', 'in_progress', 'blocked', 'in_review', 'done', 'cancelled']).optional(),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(), assigneeId: z.string().nullish(), milestoneId: id.nullish(),
  parentId: id.nullish(), estimateMinutes: minutes.nullish(), dueDate: dateOnly.nullish(),
})

export const BlockBody = z.object({ taskId: id, startsAt: instant, endsAt: instant, note: optText(1000), userId: z.string().optional() })

import { taxFields, taxValue } from './documents'
import { toApiAmount } from './format'

// A period and its base amount are always supplied by the server, including the short first and last periods.
export interface RecurringEntity { id: string, name: string, active: boolean, currency: string }
export interface RecurringPeriod { startOn: string, endOn: string, issueOn: string, amount: string }
export interface RecurringPreview { taxName: string | null, taxPercent: string | null, upcoming: RecurringPeriod[], currency: string, recipient: string | null }
export interface RecurringTerm { amount: string, count: number | null, endOn: string | null, taxRateId: string | null, taxExemptionId: string | null }
export interface RecurringInvoice extends RecurringPreview, RecurringTerm {
  id: string, version: number, clientId: string, clientName: string, legalEntityId: string, entityName: string
  description: string, startOn: string, every: number, unit: 'month' | 'week', alignment: 'anniversary' | 'calendar', timing: 'advance' | 'arrears'
  nextReview: 'extra' | 'late' | null, nextNetTotal: string | null, nextOn: string | null, nextMode: 'draft' | 'issue' | 'send' | null, status: 'active' | 'paused' | 'completed' | 'cancelled', mode: 'draft' | 'issue' | 'send'
  extra: { description: string, amount: string } | null, error: string | null, authorizedEmail: string | null
  canRun: boolean, canExtend: boolean, mailAvailable: boolean
  history: { startOn: string, endOn: string, issueOn: string, invoiceId: string | null, number: string | null, status: 'draft' | 'issued' | 'cancelled' | 'skipped' | 'deleted', sentAt: string | null }[]
}
export const recurringStatus = { active: 'pstatus-active', paused: 'pstatus-on_hold', completed: 'pstatus-completed', cancelled: 'pstatus-archived' } as const
export const recurringPath = (id: string) => `/accounting/sales?tab=recurring&recurringId=${encodeURIComponent(id)}`

// Only translates the two ways of ending the contract into the API's mutually exclusive fields.
export function recurringFields(r?: RecurringTerm) {
  return {
    amount: r?.amount.replace('.', ',') ?? '', tax: r ? taxValue(r) : undefined,
    until: r?.count ? 'count' : r?.endOn ? 'date' : 'open',
    endOn: r?.endOn ?? '', count: r?.count ?? 12,
  }
}

export function recurringTerm(form: ReturnType<typeof recurringFields>) {
  return {
    amount: toApiAmount(form.amount), ...taxFields(form.tax),
    count: form.until === 'count' ? form.count : null,
    endOn: form.until === 'date' ? form.endOn : null,
  }
}

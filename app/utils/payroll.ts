// Payrolls and distributions on screen (payroll-dividends): the shapes the API returns. Presentation only: every amount
// is the server's.
import type { PaymentAccount } from '~/composables/usePaymentAccounts'
import { bankOption } from './documents'

export const PAYROLL_KINDS = ['ordinary', 'extra', 'settlement'] as const
export const DISTRIBUTION_KINDS = ['dividend', 'interim_dividend', 'other'] as const
export interface PeopleEntity { id: string, name: string, currency: string }
export interface NamedRef { id: string, name: string }
export interface PayrollCalculation {
  gross: string, cassBase: string, workerCassPercent: string, workerCass: string, employerCassPercent: string, employerCass: string,
  irpfWithholding: string, otherDeductions: string, net: string, employerCost: string
}
export interface Payroll extends PayrollCalculation {
  id: string, legalEntityId: string, currency: string, employee: NamedRef, period: string, kind: typeof PAYROLL_KINDS[number],
  otherDeductionsConcept: string | null, paidOn: string | null, bankAccount: Pick<PaymentAccount, 'id' | 'name' | 'kind'> | null,
  notes: string | null, version: number
}
export interface Distribution {
  id: string, legalEntityId: string, currency: string, partner: NamedRef, kind: typeof DISTRIBUTION_KINDS[number], fiscalYear: number | null,
  paidOn: string, gross: string, withholding: string, net: string, bankAccount: Pick<PaymentAccount, 'id' | 'name' | 'kind'>,
  notes: string | null, version: number
}
/** An employee or a partner in a select: the active ones, plus the one a record already has. */
export interface Choice { id: string, name: string, active: boolean }
export const choices = <T extends Choice>(list: T[], currentId?: string | null) => list.filter(x => x.active || x.id === currentId)
/** A payment account in a select: «MoraBanc · …0100 (Banc)». */
export const accountLabel = (a: PaymentAccount, kind: string) => `${bankOption(a)} (${kind})`

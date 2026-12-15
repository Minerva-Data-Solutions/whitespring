// Payrolls (v0.41.0, payroll-dividends 4–10, 13–14): what a payslip says, recorded per employee and month, and the net
// paid from a treasury account. Whitespring does not compute a payroll (out of the MVP): it records the gross, the CASS
// of the worker and of the company, the IRPF withheld and other deductions, and checks they add up:
//
//   CASS     each amount = base × its percent, rounded half up to the cent, unless the amount is sent (the payslip wins);
//            the base defaults to the gross, the percents to the company's (6.5 % and 15.5 %), each payroll keeps a copy
//   net      gross − worker CASS − IRPF − other deductions; never negative (400 negative_net); a `net` sent that does not
//            add up is 400 net_mismatch (the database checks it too)
//   cost     gross + employer CASS: the company's personnel expense (dashboard and expense summary), never a tax line
//
// A paid payroll (`paidOn` + `bankAccountId`, an active account of the company in its currency) takes the net out of
// that account on that day (treasury.ts). The CASS and IRPF withheld leave later, when they are settled. Recording,
// editing and paying are direct for agents (nothing outward); deleting is a confirmed action. A payroll whose month ends
// in the company's closed period keeps its amounts, month and employee (409 period_closed); its payment can still be
// noted. Audited without amounts.
import { and, asc, desc, eq, gte, isNotNull, isNull, lte, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, snapshot, type DbOrTx, type Tx } from '../../database'
import { bankAccounts, employees, legalEntities, PAYROLL_KINDS, payrolls } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound, pgCode } from '../errors'
import { onceByKey } from '../idempotency'
import { fromCents, toCents } from '../../../shared/utils/money'
import { lastDayOf } from '../../../shared/utils/tz'
import { dateOnly, flag, id, money, optText, positiveMoney, yearMonth } from '../../utils/schemas'
import { requireAccounting, requireAccountingAdmin } from './access'
import { today } from './documents'
import { sumOf } from './expense-exports'
import { usableEmployee } from './employees'
import { assertPeriodOpen, companyForShare } from './expenses-period'
import { Percent } from './taxes'
import { divRound, scaled, unscaled } from './totals'
import { usableAccount } from './treasury'

const CassPercent = Percent.meta({ description: 'Exact percentage, decimal string up to 3 decimals, 0–100 (e.g. "6.5")' })

// ---- the calculation (pure)

export interface PayrollFigures {
  gross: string, cassBase?: string | null, workerCassPercent: string, employerCassPercent: string,
  workerCass?: string | null, employerCass?: string | null, irpfWithholding?: string | null, otherDeductions?: string | null,
}

const percentOf = (amount: bigint, percent: string) => divRound(amount * scaled(percent, 3), 100_000n)

/** Every amount of a payroll in cents. Throws 400 negative_net when the deductions exceed the gross. */
export function payrollAmounts(f: PayrollFigures) {
  const gross = toCents(f.gross)
  const cassBase = toCents(f.cassBase ?? f.gross)
  const workerCass = f.workerCass != null ? toCents(f.workerCass) : percentOf(cassBase, f.workerCassPercent)
  const employerCass = f.employerCass != null ? toCents(f.employerCass) : percentOf(cassBase, f.employerCassPercent)
  const irpf = toCents(f.irpfWithholding ?? '0')
  const other = toCents(f.otherDeductions ?? '0')
  const net = gross - workerCass - irpf - other
  if (net < 0n) fail(400, 'negative_net')
  return { gross, cassBase, workerCass, employerCass, irpf, other, net, employerCost: gross + employerCass }
}

// ---- input

const amountFields = {
  gross: positiveMoney.meta({ description: 'Gross salary of the payslip, decimal string in the company\'s currency' }),
  cassBase: money.nullish().meta({ description: 'CASS contribution base (default the gross)' }),
  workerCassPercent: CassPercent.nullish().meta({ description: 'Worker\'s CASS percent (default the company\'s, 6.5 % unless changed)' }),
  employerCassPercent: CassPercent.nullish().meta({ description: 'Company\'s CASS percent (default the company\'s, 15.5 % unless changed)' }),
  workerCass: money.nullish().meta({ description: 'Worker\'s CASS as printed on the payslip; omitted = base × percent, rounded to the cent' }),
  employerCass: money.nullish().meta({ description: 'Company\'s CASS as printed on the payslip; omitted = base × percent, rounded to the cent' }),
  irpfWithholding: money.nullish().meta({ description: 'IRPF withheld (default 0; never computed: the payslip says it)' }),
  otherDeductions: money.nullish().meta({ description: 'Other deductions: advances, garnishments… (default 0)' }),
  otherDeductionsConcept: optText(200).meta({ description: 'What the other deductions are; required when they are not 0 (400 concept_required)' }),
}
const payment = {
  paidOn: dateOnly.nullish().meta({ description: 'The day the net was paid, never in the future (400 paid_on_future); with `bankAccountId`, or both null (not paid yet)' }),
  bankAccountId: id.nullish().meta({ description: 'The treasury account it was paid from: an active account of the company in its currency (400 invalid_account)' }),
}
const bothOrNone = (b: { paidOn?: string | null, bankAccountId?: string | null }, ctx: z.RefinementCtx) => {
  if ((b.paidOn === undefined) !== (b.bankAccountId === undefined) || (b.paidOn === null) !== (b.bankAccountId === null)) {
    ctx.addIssue({ code: 'custom', path: ['bankAccountId'], message: 'paidOn and bankAccountId go together' })
  }
}

export const PayrollPreviewInput = z.object({
  legalEntityId: id.meta({ description: 'The company (its CASS percents are the defaults)' }),
  ...amountFields,
})
export const PayrollInput = z.object({
  employeeId: id.meta({ description: 'An active employee (listEmployees); the payroll belongs to the employee\'s company' }),
  period: yearMonth.meta({ description: 'The month it accrues in, YYYY-MM' }),
  kind: z.enum(PAYROLL_KINDS).optional().meta({ description: 'ordinary (default; one per employee and month: 409 duplicate_payroll) · extra (an extra payment) · settlement (the final settlement)' }),
  ...amountFields,
  net: money.optional().meta({ description: 'Optional check: the net of the payslip. If it is not gross − worker CASS − IRPF − other deductions: 400 net_mismatch' }),
  ...payment,
  notes: optText(5000),
}).superRefine(bothOrNone)
export const PayrollPatch = z.object({
  employeeId: id.optional(),
  period: yearMonth.optional(),
  kind: z.enum(PAYROLL_KINDS).optional(),
  gross: amountFields.gross.optional(),
  cassBase: amountFields.cassBase.meta({ description: 'CASS contribution base; null = the gross; omitted = kept (a base equal to the gross follows it)' }), workerCassPercent: amountFields.workerCassPercent, employerCassPercent: amountFields.employerCassPercent,
  workerCass: amountFields.workerCass.meta({ description: 'As printed; null = base × percent; omitted = kept, or computed again when the base or the percent change' }),
  employerCass: amountFields.employerCass.meta({ description: 'As printed; null = base × percent; omitted = kept, or computed again when the base or the percent change' }),
  irpfWithholding: amountFields.irpfWithholding, otherDeductions: amountFields.otherDeductions, otherDeductionsConcept: amountFields.otherDeductionsConcept,
  net: money.optional().meta({ description: 'Optional check of the resulting net (400 net_mismatch)' }),
  ...payment,
  notes: optText(5000),
  version: z.number().int().positive().meta({ description: 'The current `version`; 409 stale if it changed since' }),
}).superRefine(bothOrNone)
export const PayrollListQuery = z.object({
  legalEntityId: id.optional(),
  employeeId: id.optional(),
  from: yearMonth.optional().meta({ description: 'First month, YYYY-MM' }),
  to: yearMonth.optional().meta({ description: 'Last month, YYYY-MM' }),
  paid: flag.meta({ description: 'true: only paid · false: only not paid yet' }),
  limit: z.coerce.number().int().min(1).max(1000).optional().meta({ description: '1–1000 (default 200); `totals` always add up every match' }),
})
export const PayrollSettingsInput = z.object({
  workerCassPercent: CassPercent.meta({ description: 'Worker\'s CASS percent new payrolls propose (Andorra\'s general regime: 6.5)' }),
  employerCassPercent: CassPercent.meta({ description: 'Company\'s CASS percent new payrolls propose (Andorra\'s general regime: 15.5)' }),
})

// ---- settings

async function settingsOf(db: DbOrTx, legalEntityId: string) {
  const [e] = await db.select({ currency: legalEntities.currency, worker: legalEntities.payrollWorkerCassPercent, employer: legalEntities.payrollEmployerCassPercent })
    .from(legalEntities).where(eq(legalEntities.id, legalEntityId))
  if (!e) notFound()
  return { legalEntityId, currency: e!.currency, workerCassPercent: e!.worker, employerCassPercent: e!.employer }
}

export async function getPayrollSettings(actor: Actor, legalEntityId: string) {
  requireAccounting(actor)
  return settingsOf(getDb(), legalEntityId)
}

/** PUT /legal-entities/{id}/payroll-settings: an admin person with the flag. New payrolls only. */
export async function setPayrollSettings(actor: Actor, legalEntityId: string, input: z.output<typeof PayrollSettingsInput>) {
  requireAccountingAdmin(actor)
  return getDb().transaction(async (tx) => {
    const cur = await settingsOf(tx, legalEntityId)
    await tx.update(legalEntities).set({ payrollWorkerCassPercent: input.workerCassPercent, payrollEmployerCassPercent: input.employerCassPercent, updatedAt: new Date() })
      .where(eq(legalEntities.id, legalEntityId))
    const next = await settingsOf(tx, legalEntityId)
    await audit(tx, actor, 'payroll_settings.update', 'legal_entity', legalEntityId, {
      workerCassPercent: { from: cur.workerCassPercent, to: next.workerCassPercent }, employerCassPercent: { from: cur.employerCassPercent, to: next.employerCassPercent },
    })
    return next
  })
}

// ---- reading

const columns = {
  id: payrolls.id, legalEntityId: payrolls.legalEntityId, period: payrolls.period, kind: payrolls.kind, gross: payrolls.gross,
  cassBase: payrolls.cassBase, workerCassPercent: payrolls.workerCassPercent, workerCass: payrolls.workerCass,
  employerCassPercent: payrolls.employerCassPercent, employerCass: payrolls.employerCass, irpfWithholding: payrolls.irpfWithholding,
  otherDeductions: payrolls.otherDeductions, otherDeductionsConcept: payrolls.otherDeductionsConcept, net: payrolls.net,
  paidOn: payrolls.paidOn, notes: payrolls.notes, createdBy: payrolls.createdBy, version: payrolls.version,
  createdAt: payrolls.createdAt, updatedAt: payrolls.updatedAt,
  currency: legalEntities.currency, employeeId: employees.id, employeeName: employees.name,
  accountId: bankAccounts.id, accountName: bankAccounts.name, accountKind: bankAccounts.kind,
}
const select = (db: DbOrTx) => db.select(columns).from(payrolls)
  .innerJoin(legalEntities, eq(legalEntities.id, payrolls.legalEntityId))
  .innerJoin(employees, eq(employees.id, payrolls.employeeId))
  .leftJoin(bankAccounts, eq(bankAccounts.id, payrolls.bankAccountId))

/** A payroll as every route answers it. */
type Row = Awaited<ReturnType<typeof select>>[number]
const shape = ({ employeeId, employeeName, accountId, accountName, accountKind, period, ...r }: Row) => ({
  ...r, period: period.slice(0, 7), employee: { id: employeeId, name: employeeName },
  employerCost: fromCents(toCents(r.gross) + toCents(r.employerCass)),
  bankAccount: accountId ? { id: accountId, name: accountName!, kind: accountKind! } : null,
})

async function load(db: DbOrTx, payrollId: string) {
  const [r] = await select(db).where(eq(payrolls.id, payrollId))
  return r ? shape(r) : notFound()
}

export async function getPayroll(actor: Actor, payrollId: string) {
  requireAccounting(actor)
  return load(getDb(), payrollId)
}

/** GET /payrolls: newest month first, with the totals of every match (the list may stop at `limit`). */
export async function listPayrolls(actor: Actor, q: z.output<typeof PayrollListQuery>) {
  requireAccounting(actor)
  const where: SQL | undefined = and(
    q.legalEntityId ? eq(payrolls.legalEntityId, q.legalEntityId) : undefined,
    q.employeeId ? eq(payrolls.employeeId, q.employeeId) : undefined,
    q.from ? gte(payrolls.period, `${q.from}-01`) : undefined,
    q.to ? lte(payrolls.period, `${q.to}-01`) : undefined,
    q.paid === undefined ? undefined : q.paid ? isNotNull(payrolls.paidOn) : isNull(payrolls.paidOn),
  )
  return snapshot(async (db) => {
    const rows = await select(db).where(where)
      .orderBy(desc(payrolls.period), asc(employees.name), asc(payrolls.kind), asc(payrolls.createdAt), asc(payrolls.id)).limit(q.limit ?? 200)
    const [t] = await db.select({
      count: sql<number>`count(*)::int`, gross: sumOf(payrolls.gross), workerCass: sumOf(payrolls.workerCass), employerCass: sumOf(payrolls.employerCass),
      irpfWithholding: sumOf(payrolls.irpfWithholding), otherDeductions: sumOf(payrolls.otherDeductions), net: sumOf(payrolls.net),
      employerCost: sumOf(sql`${payrolls.gross} + ${payrolls.employerCass}`), unpaidCount: sql<number>`(count(*) filter (where ${payrolls.paidOn} is null))::int`,
    }).from(payrolls).where(where)
    return { items: rows.map(shape), totals: t! }
  })
}

/** POST /accounting/payroll-preview: the amounts of an unsaved payroll, with the company's default percents. */
export async function previewPayroll(actor: Actor, input: z.output<typeof PayrollPreviewInput>) {
  requireAccounting(actor)
  const s = await settingsOf(getDb(), input.legalEntityId)
  const figures = withDefaults(input, s)
  return { legalEntityId: s.legalEntityId, currency: s.currency, ...figureStrings(figures, payrollAmounts(figures)) }
}

const withDefaults = (input: Omit<PayrollFigures, 'workerCassPercent' | 'employerCassPercent'> & { workerCassPercent?: string | null, employerCassPercent?: string | null }, s: { workerCassPercent: string, employerCassPercent: string }): PayrollFigures =>
  ({ ...input, workerCassPercent: input.workerCassPercent ?? s.workerCassPercent, employerCassPercent: input.employerCassPercent ?? s.employerCassPercent })

/** A percent as the database keeps it: '6.5' → '6.500'. */
const percentText = (p: string) => unscaled(scaled(p, 3), 3)
const figureStrings = (f: PayrollFigures, a: ReturnType<typeof payrollAmounts>) => ({
  gross: fromCents(a.gross), cassBase: fromCents(a.cassBase), workerCassPercent: percentText(f.workerCassPercent), workerCass: fromCents(a.workerCass),
  employerCassPercent: percentText(f.employerCassPercent), employerCass: fromCents(a.employerCass), irpfWithholding: fromCents(a.irpf),
  otherDeductions: fromCents(a.other), net: fromCents(a.net), employerCost: fromCents(a.employerCost),
})

// ---- writing

/** A `net` sent as a check that does not add up: 400 net_mismatch with the right one. */
export function checkNet(sent: string | undefined, net: bigint) {
  if (sent !== undefined && toCents(sent) !== net) fail(400, 'net_mismatch', { net: fromCents(net) })
}
function checkConcept(other: bigint, concept: string | null | undefined) {
  if (other !== 0n && !concept) fail(400, 'concept_required')
}

/**
 * The payment of a payroll or a distribution (decision 9): an active account of the company in the company's currency,
 * held `FOR SHARE` (the company row is already held: the configuration's lock order), paid today or earlier.
 */
export async function checkPayment(tx: Tx, company: { id: string, currency: string }, paidOn: string, accountId: string) {
  const account = await usableAccount(tx, accountId, company.id, 'invalid_account')
  if (account.currency !== company.currency) fail(400, 'invalid_account')
  if (paidOn > await today(tx)) fail(400, 'paid_on_future')
}

async function checkDuplicate(tx: DbOrTx, employeeId: string, period: string, kind: string, exceptId?: string) {
  if (kind !== 'ordinary') return
  const [dup] = await tx.select({ id: payrolls.id }).from(payrolls)
    .where(and(eq(payrolls.employeeId, employeeId), eq(payrolls.period, period), eq(payrolls.kind, 'ordinary'), exceptId ? sql`${payrolls.id} <> ${exceptId}` : undefined))
  if (dup) fail(409, 'duplicate_payroll', { payrollId: dup.id })
}

/** The unique index is the backstop of `checkDuplicate` when two arrive at once. */
async function insertOrDuplicate<T>(write: () => Promise<T>) {
  try { return await write() }
  catch (e) { if (pgCode(e) === '23505') fail(409, 'duplicate_payroll'); throw e }
}

/** POST /payrolls. */
export async function createPayroll(actor: Actor, input: z.output<typeof PayrollInput>, key?: string) {
  requireAccounting(actor)
  return onceByKey(actor.userId, key, 'payrolls.create', async (tx) => {
    const [owner] = await tx.select({ legalEntityId: employees.legalEntityId }).from(employees).where(eq(employees.id, input.employeeId))
    if (!owner) fail(400, 'invalid_employee')
    // The company first (FOR SHARE: its closed period and percents do not move meanwhile), then the employee and the account.
    const company = await companyForShare(tx, owner!.legalEntityId)
    const employee = await usableEmployee(tx, input.employeeId, company.id)
    const period = `${input.period}-01`
    assertPeriodOpen(company.expensesClosedUntil, lastDayOf(input.period))
    const figures = withDefaults(input, { workerCassPercent: company.payrollWorkerCassPercent, employerCassPercent: company.payrollEmployerCassPercent })
    const a = payrollAmounts(figures)
    checkNet(input.net, a.net)
    checkConcept(a.other, input.otherDeductionsConcept)
    if (input.paidOn && input.bankAccountId) await checkPayment(tx, company, input.paidOn, input.bankAccountId)
    const kind = input.kind ?? 'ordinary'
    await checkDuplicate(tx, employee.id, period, kind)
    const [row] = await insertOrDuplicate(() => tx.insert(payrolls).values({
      legalEntityId: company.id, employeeId: employee.id, period, kind, ...figureStrings(figures, a),
      otherDeductionsConcept: a.other === 0n ? null : input.otherDeductionsConcept, paidOn: input.paidOn ?? null,
      bankAccountId: input.bankAccountId ?? null, notes: input.notes ?? null, createdBy: actor.userId,
    }).returning({ id: payrolls.id }))
    // Never an amount nor the employee's data.
    await audit(tx, actor, 'payroll.create', 'payroll', row!.id, { legalEntityId: company.id, employeeId: employee.id, period: input.period, kind, paidOn: input.paidOn ?? null, bankAccountId: input.bankAccountId ?? null })
    return load(tx, row!.id)
  })
}

/** PATCH /payrolls/{id}. An amount not sent is kept, but a CASS amount is computed again when its base or percent change. */
export async function updatePayroll(actor: Actor, payrollId: string, patch: z.output<typeof PayrollPatch>) {
  requireAccounting(actor)
  const { version, net: sentNet, ...set } = patch
  return getDb().transaction(async (tx) => {
    const [cur] = await tx.select().from(payrolls).where(eq(payrolls.id, payrollId)).for('update')
    if (!cur) notFound()
    if (cur!.version !== version) fail(409, 'stale')
    const company = await companyForShare(tx, cur!.legalEntityId)

    const gross = set.gross ?? cur!.gross
    // null: the base is the gross again; omitted, a base equal to the gross follows it and one of its own stays.
    const cassBase = set.cassBase === null ? gross : set.cassBase ?? (toCents(cur!.cassBase) === toCents(cur!.gross) ? gross : cur!.cassBase)
    const workerCassPercent = set.workerCassPercent ?? cur!.workerCassPercent
    const employerCassPercent = set.employerCassPercent ?? cur!.employerCassPercent
    const baseMoved = toCents(cassBase) !== toCents(cur!.cassBase)
    const samePercent = (a: string, b: string) => scaled(a, 3) === scaled(b, 3)
    // A CASS amount: sent, it is the payslip's; null, base × percent; omitted, kept unless its base or percent change.
    const cass = (sent: string | null | undefined, kept: string, percentMoved: boolean) =>
      (sent !== undefined ? sent : baseMoved || percentMoved ? null : kept)
    const figures: PayrollFigures = {
      gross, cassBase, workerCassPercent, employerCassPercent,
      workerCass: cass(set.workerCass, cur!.workerCass, !samePercent(workerCassPercent, cur!.workerCassPercent)),
      employerCass: cass(set.employerCass, cur!.employerCass, !samePercent(employerCassPercent, cur!.employerCassPercent)),
      irpfWithholding: set.irpfWithholding ?? cur!.irpfWithholding, otherDeductions: set.otherDeductions ?? cur!.otherDeductions,
    }
    const a = payrollAmounts(figures)
    checkNet(sentNet, a.net)
    const concept = a.other === 0n ? null : (set.otherDeductionsConcept === undefined ? cur!.otherDeductionsConcept : set.otherDeductionsConcept)
    checkConcept(a.other, concept)
    const next = {
      employeeId: set.employeeId ?? cur!.employeeId, period: set.period ? `${set.period}-01` : cur!.period, kind: set.kind ?? cur!.kind,
      ...figureStrings(figures, a), otherDeductionsConcept: concept,
    }
    // What changes in the books (decision 13): anything but the payment and the notes.
    const fiscal = next.employeeId !== cur!.employeeId || next.period !== cur!.period || next.kind !== cur!.kind || (next.otherDeductionsConcept ?? null) !== cur!.otherDeductionsConcept
      || (['gross', 'cassBase', 'workerCass', 'employerCass', 'irpfWithholding', 'otherDeductions'] as const).some(k => toCents(next[k]) !== toCents(cur![k]))
      || !samePercent(next.workerCassPercent, cur!.workerCassPercent) || !samePercent(next.employerCassPercent, cur!.employerCassPercent)
    if (fiscal) assertPeriodOpen(company.expensesClosedUntil, lastDayOf(cur!.period.slice(0, 7)), lastDayOf(next.period.slice(0, 7)))
    if (next.employeeId !== cur!.employeeId) await usableEmployee(tx, next.employeeId, company.id)

    const paidOn = set.paidOn === undefined ? cur!.paidOn : set.paidOn
    const bankAccountId = set.bankAccountId === undefined ? cur!.bankAccountId : set.bankAccountId
    const paidChanged = paidOn !== cur!.paidOn || bankAccountId !== cur!.bankAccountId
    if (paidOn && bankAccountId && paidChanged) await checkPayment(tx, company, paidOn, bankAccountId)
    if (next.kind !== cur!.kind || next.employeeId !== cur!.employeeId || next.period !== cur!.period) await checkDuplicate(tx, next.employeeId, next.period, next.kind, payrollId)

    await insertOrDuplicate(() => tx.update(payrolls).set({
      ...next, paidOn, bankAccountId, notes: set.notes === undefined ? cur!.notes : set.notes, version: version + 1, updatedAt: new Date(),
    }).where(eq(payrolls.id, payrollId)))
    await audit(tx, actor, 'payroll.update', 'payroll', payrollId, {
      fields: Object.keys(set).filter(k => set[k as keyof typeof set] !== undefined),
      ...(paidChanged ? { paidOn: { from: cur!.paidOn, to: paidOn }, bankAccountId: { from: cur!.bankAccountId, to: bankAccountId } } : {}),
    })
    return load(tx, payrollId)
  })
}

/** DELETE /payrolls/{id}: recorded by mistake; the account gets its net back. Not in the closed period. Audited. */
export async function deletePayroll(actor: Actor, payrollId: string) {
  requireAccounting(actor)
  return getDb().transaction(async (tx) => {
    const [cur] = await tx.select().from(payrolls).where(eq(payrolls.id, payrollId)).for('update')
    if (!cur) notFound()
    const company = await companyForShare(tx, cur!.legalEntityId)
    assertPeriodOpen(company.expensesClosedUntil, lastDayOf(cur!.period.slice(0, 7)))
    await tx.delete(payrolls).where(eq(payrolls.id, payrollId))
    await audit(tx, actor, 'payroll.delete', 'payroll', payrollId, { legalEntityId: cur!.legalEntityId, employeeId: cur!.employeeId, period: cur!.period.slice(0, 7), kind: cur!.kind, paidOn: cur!.paidOn, bankAccountId: cur!.bankAccountId })
    return { ok: true as const }
  })
}

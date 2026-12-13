import { beforeEach, afterEach, vi, describe, expect, it } from 'vitest'
import { periodFor } from '../server/services/accounting/recurring-calendar'
import { runRecurringInvoices } from '../server/services/accounting/recurring-invoice-job'
import { createTaxRate } from '../server/services/accounting/taxes'
import { saveClient } from '../server/services/clients'
import { updateUser } from '../server/services/users'
import { saveLegalEntity } from '../server/services/settings'
import { expectFail, makeUser, resetDb } from './helpers'
import {
  RecurringInvoiceAction, actRecurringInvoice, RecurringInvoiceInput, createRecurringInvoice, getRecurringInvoice, listRecurringInvoices, previewRecurringInvoice,
} from '../server/services/accounting/recurring-invoices'

const schedule = {
  amount: '300.00', startOn: '2032-01-31', endOn: null, count: null,
  every: 1, unit: 'month', alignment: 'anniversary', timing: 'advance',
} as const

describe('recurring service periods', () => {
  it('preserves the original anchor and counts the last day of service, even when billed later', () => {
    expect(periodFor(schedule, 1)).toEqual({ startOn: '2032-02-29', endOn: '2032-03-30', issueOn: '2032-02-29', amount: '300.00' })
    expect(periodFor({ ...schedule, count: 2 }, 2)).toBeNull()
    const june = { ...schedule, startOn: '2032-05-01', endOn: '2032-06-30', timing: 'arrears' } as const
    expect(periodFor(june, 1)).toEqual({ startOn: '2032-06-01', endOn: '2032-06-30', issueOn: '2032-07-01', amount: '300.00' })
    expect(periodFor(june, 2)).toBeNull()
  })

  it('prorates the first and last calendar month, including a first and last partial within the same month', () => {
    const r = { ...schedule, alignment: 'calendar', startOn: '2032-04-16', endOn: '2032-05-01' } as const
    expect(periodFor(r, 0)).toEqual({ startOn: '2032-04-16', endOn: '2032-04-30', issueOn: '2032-04-16', amount: '150.00' })
    expect(periodFor(r, 1)).toMatchObject({ amount: '9.68', endOn: '2032-05-01' })
    expect(periodFor({ ...r, endOn: '2032-04-20' }, 0)?.amount).toBe('50.00')
    expect(periodFor({ ...r, amount: '0.01' }, 0)?.amount).toBe('0.01')
    expect(periodFor({ ...schedule, every: 12, startOn: '2032-02-29' }, 4)?.startOn).toBe('2036-02-29')
    expect(periodFor({ ...schedule, unit: 'week', every: 2, endOn: '2032-02-20' }, 1)).toMatchObject({ amount: '150.00', startOn: '2032-02-14' })
  })
})

async function world() {
  const admin = await makeUser('admin')
  const entity = await saveLegalEntity(admin, { name: 'Estudi', country: 'AD', currency: 'EUR' })
  const tax = await createTaxRate(admin, entity.id, { name: 'IGI', percent: '4.5', isDefault: true })
  const client = await saveClient(admin, { name: 'Botiga', status: 'active', country: 'AD', locale: 'ca', email: 'info@example.test', billingEmail: 'f@example.test' })
  const input = RecurringInvoiceInput.parse({ ...schedule, description: 'Manteniment', legalEntityId: entity.id, clientId: client.id })
  return { admin, tax, client, input }
}

describe('contract administration', () => {
  beforeEach(async () => {
    await resetDb()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2032-01-20T12:00:00Z'))
  })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs() })

  it('previews without writing and creates a draft-only contract once with the default tax', async () => {
    const { admin, input, tax } = await world()
    const preview = await previewRecurringInvoice(admin, input)
    expect(preview).toMatchObject({ currency: 'EUR', recipient: 'f@example.test', taxName: 'IGI', taxPercent: '4.500' })
    expect(preview.upcoming).toHaveLength(3)
    expect(await listRecurringInvoices(admin)).toEqual({ items: [], total: 0 })
    const [first, duplicate] = await Promise.all([1, 2].map(() => createRecurringInvoice(admin, input, 'once')))
    expect(duplicate).toEqual(first)
    expect(first).toMatchObject({ ...preview, nextOn: input.startOn, status: 'active', mode: 'draft', canRun: false, taxRateId: tax.id, taxName: 'IGI', taxPercent: '4.500', version: 1, history: [] })
    expect(await getRecurringInvoice(admin, first!.id)).toEqual(first)
    expect(await listRecurringInvoices(admin, { status: 'active' })).toEqual({ items: [first], total: 1 })
    expect(await listRecurringInvoices(admin, { offset: 1 })).toEqual({ items: [], total: 1 })
    expect((await listRecurringInvoices(admin, { clientId: input.legalEntityId })).total).toBe(0)
    const member = await makeUser('member')
    await expectFail(listRecurringInvoices(member), 403, 'accounting_forbidden')
    await expectFail(getRecurringInvoice(member, first!.id), 403, 'accounting_forbidden')
    await expectFail(createRecurringInvoice(member, input), 403, 'accounting_forbidden')
    await expectFail(previewRecurringInvoice(member, input), 403, 'accounting_forbidden')
  })

  it('rechecks the accounting permission under the lock before a stale actor can authorize', async () => {
    const { admin, input } = await world()
    const r = await createRecurringInvoice(admin, input)
    await updateUser(await makeUser('admin'), admin.userId, { canManageAccounting: false })
    await expectFail(actRecurringInvoice(admin, r.id, { action: 'authorize', version: 1, mode: 'issue' }), 403, 'accounting_forbidden')
    await expectFail(createRecurringInvoice(admin, input), 403, 'accounting_forbidden')
  })

  it('requires personal approval, checks the recipient and invalidates automation on a new price', async () => {
    const { admin, input } = await world()
    const r = await createRecurringInvoice(admin, input)
    const send = RecurringInvoiceAction.parse({ version: r.version, action: 'authorize', mode: 'send', email: r.recipient })
    await expectFail(actRecurringInvoice({ ...admin, kind: 'agent' }, r.id, send), 403, 'approval_required')
    await expectFail(actRecurringInvoice({ ...admin, oauth: { grantId: 'grant', clientName: 'client' } }, r.id, send), 403, 'approval_required')
    await expectFail(actRecurringInvoice(admin, r.id, { version: 1, action: 'run' }), 409, 'recurring_not_due')
    vi.stubEnv('SMTP_HOST', '')
    await expectFail(actRecurringInvoice(admin, r.id, send), 409, 'mail_unavailable')
    vi.stubEnv('SMTP_HOST', 'example.test')
    await expectFail(actRecurringInvoice(admin, r.id, { version: 1, action: 'authorize', mode: 'send', email: 'info@example.test' }), 409, 'recipient_changed')
    const auto = await actRecurringInvoice(admin, r.id, send)
    expect(auto).toMatchObject({ version: 2, mode: 'send', nextMode: 'send', nextReview: null, authorizedEmail: r.recipient })
    vi.setSystemTime(new Date('2032-02-01T12:00:00Z'))
    expect(await getRecurringInvoice(admin, r.id)).toMatchObject({ nextMode: 'draft', nextReview: 'late', mode: 'send' })
    const changed = await actRecurringInvoice(admin, r.id, { version: auto.version, action: 'update', amount: '75.10' })
    expect(changed).toMatchObject({ version: 3, amount: '75.10', mode: 'draft', authorizedEmail: null })
    await expectFail(actRecurringInvoice(admin, r.id, send), 409, 'stale')
  })

  it('consumes skips and paused periods once and clears a one-time extra on the omitted period', async () => {
    const { admin, input } = await world()
    const r = await createRecurringInvoice(admin, { ...input, count: 4 })
    const action = (version: number, value: 'pause' | 'resume' | 'skip', key?: string) => actRecurringInvoice(admin, r.id, { action: value, version }, key)
    const extra = await actRecurringInvoice(admin, r.id, { action: 'extra', version: 1, extra: { amount: '11', description: 'Intervenció' } })
    expect(extra).toMatchObject({ nextMode: 'draft', nextReview: 'extra' })
    expect(extra.extra).toEqual({ amount: '11.00', description: 'Intervenció' })
    const paused = await action(extra.version, 'pause')
    await expectFail(action(paused.version, 'pause'), 409, 'recurring_state')
    vi.setSystemTime(new Date('2032-03-31T12:00:00Z'))
    const resumed = await action(paused.version, 'resume', 'resume-once')
    expect(await action(paused.version, 'resume', 'resume-once')).toEqual(resumed)
    expect(resumed).toMatchObject({ status: 'active', canRun: true, extra: null, nextOn: '2032-03-31' })
    expect(resumed.history.map(p => [p.issueOn, p.status])).toEqual([['2032-02-29', 'skipped'], ['2032-01-31', 'skipped']])
    const skipped = await action(resumed.version, 'skip')
    expect(skipped.nextOn).toBe('2032-04-30')
    const done = await action(skipped.version, 'skip')
    expect(done).toMatchObject({ status: 'completed', nextOn: null, upcoming: [] })
    expect(done.history).toHaveLength(4)
    await expectFail(action(done.version, 'resume'), 409, 'recurring_state')
  })

  it('rejects mixed action parameters and contradictory contract terms', () => {
    for (const invalid of [
      { action: 'authorize', mode: 'issue', amount: '9' },
      { action: 'authorize', mode: 'draft', email: 'personal@example.test' },
      { action: 'pause', extra: null },
      { action: 'update', count: 2, endOn: '2032-01-01' },
      { action: 'extra', extra: null, count: 1 },
      { action: 'authorize', mode: 'send' },
      { action: 'run', mode: 'send' },
    ]) expect(RecurringInvoiceAction.safeParse({ version: 1, ...invalid }).success).toBe(false)
  })

  it('keeps history across term edits and rejects truncating an already consumed period', async () => {
    const { admin, input } = await world()
    const r = await createRecurringInvoice(admin, { ...input, timing: 'arrears', count: 2 })
    const skipped = await actRecurringInvoice(admin, r.id, { action: 'skip', version: r.version })
    await expectFail(actRecurringInvoice(admin, r.id, { action: 'update', version: skipped.version, count: 1 }), 400, 'invalid_date_range')
    await expectFail(actRecurringInvoice(admin, r.id, { action: 'update', version: skipped.version, count: null, endOn: '2032-02-15' }), 400, 'invalid_date_range')
    const changed = await actRecurringInvoice(admin, r.id, { action: 'update', version: skipped.version, count: null, endOn: '2032-03-15' })
    expect(changed.nextOn).toBe('2032-03-16')
    expect(changed.history).toEqual(skipped.history)
    expect(changed.upcoming).toHaveLength(1)
    const cancelled = await actRecurringInvoice(admin, r.id, { action: 'cancel', version: changed.version })
    expect(cancelled).toMatchObject({ status: 'cancelled', nextOn: null, upcoming: [], history: changed.history })
    await expectFail(actRecurringInvoice(admin, r.id, { action: 'update', version: cancelled.version, count: 4 }), 409, 'recurring_state')
  })

  it('can extend a final prepaid service while it is covered, without reusing its previous authorization', async () => {
    const { admin, input } = await world()
    const r = await createRecurringInvoice(admin, { ...input, startOn: '2032-01-01', count: 1 })
    const auto = await actRecurringInvoice(admin, r.id, { action: 'authorize', version: 1, mode: 'issue' })
    const billed = await actRecurringInvoice(admin, r.id, { action: 'run', version: auto.version })
    expect(billed).toMatchObject({ status: 'completed', nextOn: null, canExtend: true })
    const extended = await actRecurringInvoice(admin, r.id, { action: 'update', version: billed.version, count: 2 })
    expect(extended).toMatchObject({ status: 'active', nextOn: '2032-02-01', history: billed.history, mode: 'draft' })
    const end = await actRecurringInvoice(admin, r.id, { action: 'skip', version: extended.version })
    vi.setSystemTime(new Date('2032-03-01T12:00:00Z'))
    await expectFail(actRecurringInvoice(admin, r.id, { action: 'update', version: end.version, count: 3 }), 409, 'recurring_state')
  })

  it('a manual run and scheduler racing for the same date can only make a single draft', async () => {
    const { admin, input } = await world()
    const r = await createRecurringInvoice(admin, { ...input, startOn: '2032-01-20' })
    const manual = () => actRecurringInvoice(admin, r.id, { action: 'run', version: r.version }, 'one')
    const [a, b] = await Promise.allSettled([manual(), manual(), runRecurringInvoices()])
    if (a.status === 'fulfilled') expect(b).toEqual(a)
    else expect(a.reason).toMatchObject({ data: { code: 'stale' } })
    const current = await getRecurringInvoice(admin, r.id)
    expect(current.history).toMatchObject([{ status: 'draft', issueOn: '2032-01-20' }])
    expect(current.version).toBe(2)
  })
})

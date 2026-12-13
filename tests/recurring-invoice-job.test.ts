import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents, clientAccounts, emailOutbox, internalMemberships } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
import { deleteInvoice, getInvoice, listInvoices, updateInvoice } from '../server/services/accounting/invoices'
import { actRecurringInvoice, createRecurringInvoice, getRecurringInvoice, RecurringInvoiceInput } from '../server/services/accounting/recurring-invoices'
import { runRecurringInvoices } from '../server/services/accounting/recurring-invoice-job'
import { createTaxRate, updateTaxRate } from '../server/services/accounting/taxes'
import { createAgent, updateAgent } from '../server/services/agents'
import { saveClient } from '../server/services/clients'
import { listNotifications } from '../server/services/notifications'
import { saveLegalEntity } from '../server/services/settings'
import { updateUser } from '../server/services/users'
import { expectFail, makeUser, resetDb } from './helpers'

const smtp = { SMTP_HOST: 'smtp.test', SMTP_PORT: '2525', SMTP_FROM: 'Factures <no-reply@example.test>' }
const email = 'factures@example.test'
const day = '2030-01-31'
const run = (date = day, time = '12:00') => runRecurringInvoices(new Date(`${date}T${time}:00Z`))
const mail = () => getDb().select().from(emailOutbox).where(eq(emailOutbox.kind, 'invoice'))

beforeEach(async () => {
  await resetDb()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2030-01-01T12:00:00Z'))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

async function world(mode: 'send' | 'issue' | 'draft' = 'send') {
  for (const [key, value] of Object.entries(smtp)) vi.stubEnv(key, value)
  const actor = await makeUser('admin')
  const address = { country: 'AD', addressLine1: 'Carrer 1', postalCode: 'AD500', city: 'Andorra la Vella' }
  const entity = await saveLegalEntity(actor, { ...address, name: 'Servei', currency: 'EUR', legalName: 'Servei SL', taxId: 'L-123456-A', active: true })
  const tax = await createTaxRate(actor, entity.id, { name: 'IGI', percent: '4.5', isDefault: true })
  const client = await saveClient(actor, { ...address, name: 'Client', isBusiness: false, billingEmail: email, locale: 'ca', status: 'active' })
  const contract = await createRecurringInvoice(actor, RecurringInvoiceInput.parse({
    clientId: client.id, legalEntityId: entity.id, description: 'Manteniment', amount: '100', startOn: day,
    every: 1, unit: 'month', alignment: 'anniversary', timing: 'advance', count: 2,
  }))
  const { id, version } = contract
  if (mode !== 'draft') await actRecurringInvoice(actor, id, { version, action: 'authorize', mode, ...(mode === 'send' ? { email } : {}) })
  return { id, actor, client, tax, current: () => getRecurringInvoice(actor, id) }
}

describe('recurring invoice scheduler', () => {
  it('warns people and agents once, only while they have the accounting flag', async () => {
    const { actor, id } = await world('draft')
    const bot = await createAgent(actor, { name: 'Bot', scope: 'read', expiresInDays: null })
    await updateAgent(actor, bot.agent.id, { canManageAccounting: true })
    const agent = await loadActor(bot.agent.id)
    await run('2030-01-27')
    expect(await listNotifications(agent, {})).toHaveLength(0)
    await run('2030-01-28')
    await run('2030-01-29')
    for (const recipient of [actor, agent]) {
      const notices = await listNotifications(recipient, {})
      expect(notices).toMatchObject([{ kind: 'invoice_recurring_due', resourceId: id, title: '31/01/2030' }])
      expect(JSON.stringify(notices)).not.toContain('Manteniment')
    }
    await updateAgent(actor, bot.agent.id, { canManageAccounting: false })
    expect(await listNotifications(agent, {})).toHaveLength(0)
  })

  it('keeps the client and currency of a generated draft, even after editing it, and never recreates a deleted period', async () => {
    const { actor, current, id } = await world('draft')
    await run()
    const draft = (await current()).history[0]!
    expect(draft.status).toBe('draft')
    const invoice = await getInvoice(actor, draft.invoiceId!)
    expect(invoice.recurringInvoiceId).toBe(id)
    expect((await listInvoices(actor)).items[0]!.recurringInvoiceId).toBe(id)
    await expectFail(updateInvoice(actor, invoice.id, { version: invoice.version, currency: 'USD' }), 400, 'linked_invoice_fixed')
    await deleteInvoice(actor, invoice.id)
    await run()
    expect((await current()).history).toMatchObject([{ status: 'deleted', invoiceId: null }])
    expect((await listInvoices(actor)).items).toHaveLength(0)
  })
  it('runs after 08:00 local, issues only once across replicas and queues the authorized PDF', async () => {
    const { actor, current, id } = await world()
    await run(day, '05:00')
    expect((await current()).history).toHaveLength(0)
    await Promise.all([run(), run()])
    await run()
    const next = await current()
    expect(next.nextOn).toBe('2030-02-28')
    expect(next.history).toHaveLength(1)
    const invoice = await getInvoice(actor, next.history[0]!.invoiceId!)
    expect(invoice).toMatchObject({ recurringInvoiceId: id, status: 'issued', total: '104.50', sentTo: [email], issueDate: day, issuedBy: actor.userId })
    expect(invoice.lines[0]!.description).toContain('2030-02-27')
    expect((await listInvoices(actor)).items).toMatchObject([{ recurringInvoiceId: id }])
    expect(await mail()).toMatchObject([{ to: email, status: 'pending', attachmentFileId: expect.any(String) }])
    const audits = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'recurring_invoice.generate'))
    expect(audits).toMatchObject([{ actorId: null, changes: { invoiceId: invoice.id, authorizedBy: actor.userId } }])
    expect(JSON.stringify(audits)).not.toContain(email)
  })

  it('catches up missed installments as drafts and stops exactly at the term', async () => {
    const { current, actor } = await world()
    await run('2030-04-01')
    expect(await current()).toMatchObject({
      status: 'completed', nextOn: null, upcoming: [],
      history: [{ issueOn: '2030-02-28', status: 'draft' }, { issueOn: day, status: 'draft' }],
    })
    expect(await mail()).toHaveLength(0)
    expect((await listNotifications(actor, {})).filter(n => n.kind === 'invoice_recurring_completed')).toHaveLength(1)
  })

  it('routes an extra to manual review once, without changing the next automatic installment', async () => {
    const { id, actor, current } = await world()
    await actRecurringInvoice(actor, id, { version: (await current()).version, action: 'extra', extra: { description: 'Instal·lació', amount: '75.00' } })
    expect(await current()).toMatchObject({ nextNetTotal: '175.00' })
    await run()
    const first = await current()
    expect(first).toMatchObject({ extra: null, nextNetTotal: '100.00' })
    expect(await getInvoice(actor, first.history[0]!.invoiceId!)).toMatchObject({ status: 'draft', netTotal: '175.00' })
    await run('2030-02-28')
    expect(await getInvoice(actor, (await current()).history[0]!.invoiceId!)).toMatchObject({ status: 'issued', netTotal: '100.00' })
    expect(await mail()).toHaveLength(1)
  })

  it('disarms an authorization when the billing email changes, without disclosing the PDF', async () => {
    const { current, client } = await world()
    await getDb().update(clientAccounts).set({ billingEmail: 'new@example.test' }).where(eq(clientAccounts.id, client.id))
    await run()
    expect(await current()).toMatchObject({ mode: 'draft', authorizedEmail: null, error: 'recipient_changed', history: [{ status: 'draft' }] })
    expect(await mail()).toHaveLength(0)
  })

  it('does not issue at a new tax rate under an old authorization', async () => {
    const { actor, current, tax } = await world('issue')
    await updateTaxRate(actor, tax.id, { version: tax.version, percent: '5' })
    await run()
    expect(await current()).toMatchObject({ mode: 'draft', error: 'tax_rate_changed', history: [{ status: 'draft' }] })
  })

  it('blocks when the approver loses access, reports once and needs a new approval for automation', async () => {
    const { actor, id } = await world()
    const other = await makeUser('admin')
    await getDb().update(internalMemberships).set({ canManageAccounting: false }).where(eq(internalMemberships.userId, actor.userId))
    await run()
    const first = await getRecurringInvoice(other, id)
    expect(first).toMatchObject({ nextOn: day, mode: 'draft', error: 'authorization_revoked', history: [] })
    await run()
    expect(await getRecurringInvoice(other, id)).toEqual(first)
    expect((await listNotifications(other, {})).filter(n => n.kind === 'invoice_recurring_failed')).toHaveLength(1)
    expect(await mail()).toHaveLength(0)
    await actRecurringInvoice(other, id, { action: 'authorize', version: first.version, mode: 'issue' })
    await run()
    expect(await getRecurringInvoice(other, id)).toMatchObject({ error: null, history: [{ status: 'issued' }] })
  })

  it.each(['active', 'canManageAccounting'] as const)('restoring %s never revives an automatic authorization', async (flag) => {
    const { actor, id, current } = await world()
    const admin = await makeUser('admin')
    const before = await current()
    await updateUser(admin, actor.userId, { [flag]: false })
    const revoked = await getRecurringInvoice(admin, id)
    expect(revoked).toMatchObject({ version: before.version + 1, mode: 'draft', error: 'authorization_revoked', authorizedEmail: null })
    await expectFail(actRecurringInvoice(actor, id, { action: 'authorize', version: revoked.version, mode: 'issue' }), flag === 'active' ? 401 : 403)
    await updateUser(admin, actor.userId, { [flag]: true })
    await run()
    expect(await current()).toMatchObject({ history: [{ status: 'draft' }] })
    expect(await mail()).toHaveLength(0)
  })

  it('reports a new failure after revocation on the same installment only once', async () => {
    const { actor, client, current } = await world()
    const admin = await makeUser('admin')
    const failures = async () => (await listNotifications(admin, {})).filter(n => n.kind === 'invoice_recurring_failed')
    await updateUser(admin, actor.userId, { canManageAccounting: false })
    expect(await failures()).toHaveLength(1)
    await updateUser(admin, actor.userId, { canManageAccounting: true })
    await getDb().update(clientAccounts).set({ status: 'inactive' }).where(eq(clientAccounts.id, client.id))
    await run()
    await run()
    expect(await current()).toMatchObject({ error: 'invalid_client', history: [] })
    expect(await failures()).toHaveLength(2)
  })

  it('serializes a new approval with the simultaneous revocation of the approver', async () => {
    const { actor, id, current } = await world('draft')
    const admin = await makeUser('admin')
    const version = (await current()).version
    const [authorization] = await Promise.all([
      actRecurringInvoice(actor, id, { action: 'authorize', version, mode: 'send', email })
        .then(() => 'approved', (err: { data?: { code?: string } }) => err.data?.code),
      updateUser(admin, actor.userId, { canManageAccounting: false }),
    ])
    // Approval either committed first and was revoked, or was denied after the access change.
    expect(['approved', 'accounting_forbidden']).toContain(authorization)
    expect(await getRecurringInvoice(admin, id)).toMatchObject({ mode: 'draft', authorizedEmail: null })
    await updateUser(admin, actor.userId, { canManageAccounting: true })
    await run()
    expect((await current()).history).toMatchObject([{ status: 'draft' }])
    expect(await mail()).toHaveLength(0)
  })

  it('leaves an inactive client pending and retries the same installment when repaired', async () => {
    const { client, current } = await world()
    await getDb().update(clientAccounts).set({ status: 'inactive' }).where(eq(clientAccounts.id, client.id))
    await run()
    expect(await current()).toMatchObject({ error: 'invalid_client', history: [], nextOn: day })
    await getDb().update(clientAccounts).set({ status: 'active' }).where(eq(clientAccounts.id, client.id))
    await run('2030-02-01')
    expect(await current()).toMatchObject({ error: null, history: [{ issueOn: day, status: 'draft' }] })
    expect(await mail()).toHaveLength(0)
  })

  it('keeps an issued invoice when SMTP goes down and never retries the send on its own', async () => {
    const { current } = await world()
    vi.stubEnv('SMTP_HOST', '')
    await run()
    const state = await current()
    expect(state).toMatchObject({ error: 'mail_unavailable', history: [{ status: 'issued', number: expect.any(String), sentAt: null }] })
    vi.stubEnv('SMTP_HOST', smtp.SMTP_HOST)
    await run()
    expect((await current()).history).toEqual(state.history)
    expect(await mail()).toHaveLength(0)
  })

  it('preserves a reviewable draft and the number when PDF generation fails', async () => {
    const { current } = await world()
    vi.stubEnv('TYPST_BIN', '/nonexistent/typst')
    await run()
    expect(await current()).toMatchObject({ error: 'pdf_unavailable', history: [{ status: 'draft', number: null }] })
    expect(await mail()).toHaveLength(0)
    vi.unstubAllEnvs()
    for (const [key, value] of Object.entries(smtp)) vi.stubEnv(key, value)
    await run('2030-02-28')
    const after = await current()
    expect(after.history[0]).toMatchObject({ status: 'issued', number: expect.stringMatching(/0001$/) })
  })
})

import { beforeEach, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { loadActor } from '../server/services/access/actor'
import { recurringNotice } from '../server/services/accounting/recurring-invoice-notices'
import { createAgent, updateAgent } from '../server/services/agents'
import { listNotifications } from '../server/services/notifications'
import { makeUser, resetDb } from './helpers'

beforeEach(resetDb)

it('each accounting person and agent gets one safe notice per event and period, only while authorised', async () => {
  const admin = await makeUser('admin')
  const member = await makeUser('member')
  const { agent } = await createAgent(admin, { name: 'Accounting', scope: 'read', expiresInDays: null })
  await updateAgent(admin, agent.id, { canManageAccounting: true })
  const bot = await loadActor(agent.id)
  const contract = { version: 1, id: crypto.randomUUID(), periodIndex: 0, nextOn: '2027-01-31' }
  const send = () => recurringNotice(getDb(), contract, 'due')
  await Promise.all([send(), send()])
  const inbox = async (actor: typeof bot) => (await listNotifications(actor, {})).filter(n => n.kind === 'invoice_recurring_due')
  for (const actor of [admin, bot]) {
    expect(await inbox(actor)).toMatchObject([{ title: '31/01/2027', resourceId: contract.id, path: `/accounting/sales?tab=recurring&recurringId=${contract.id}` }])
  }
  expect(await inbox(member)).toEqual([])
  await updateAgent(admin, agent.id, { canManageAccounting: false })
  await recurringNotice(getDb(), { ...contract, periodIndex: 1, nextOn: '2027-02-28' }, 'due')
  expect(await inbox(await loadActor(agent.id))).toEqual([])
  expect(await inbox(admin)).toHaveLength(2)
})

it('distinguishes two incidents on the same period without repeating the same alert', async () => {
  const admin = await makeUser('admin')
  const row = { id: crypto.randomUUID(), periodIndex: 0, nextOn: '2027-01-31' }
  for (const version of [2, 2, 4]) await recurringNotice(getDb(), { ...row, version }, 'failed')
  expect((await listNotifications(admin, {})).filter(n => n.kind === 'invoice_recurring_failed')).toHaveLength(2)
})

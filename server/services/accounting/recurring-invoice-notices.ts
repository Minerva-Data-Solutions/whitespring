import type { DbOrTx } from '../../database'
import type { recurringInvoices } from '../../database/schema'
import { notifyAccounting } from './overdue-notices'

type Schedule = Pick<typeof recurringInvoices.$inferSelect, 'id' | 'nextOn' | 'periodIndex' | 'version'>

/** The date is safe to display on a lock screen. Follow the link to read the current, permission-checked detail. */
export function recurringNotice(db: DbOrTx, row: Schedule, kind: 'due' | 'created' | 'failed' | 'completed') {
  return notifyAccounting(db, [{
    kind: `invoice_recurring_${kind}`,
    title: row.nextOn?.split('-').reverse().join('/') ?? '',
    resourceType: 'recurring_invoice', resourceId: row.id,
    path: `/accounting/sales?tab=recurring&recurringId=${row.id}`,
    dedupeKey: `recurring-invoice:${row.id}:${row.periodIndex}:${kind}` + (kind === 'failed' ? `:${row.version}` : ''),
  }], { includeAgents: true })
}

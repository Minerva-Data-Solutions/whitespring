import { routes } from '../../../contracts/routes'
import { listRecurringInvoices } from '../../../services/accounting/recurring-invoices'

export default defineApi(routes.listRecurringInvoices, ({ actor, query }) => listRecurringInvoices(actor!, query))

import { routes } from '../../../contracts/routes'
import { createRecurringInvoice } from '../../../services/accounting/recurring-invoices'

export default defineApi(routes.createRecurringInvoice, ({ actor, body, key }) => createRecurringInvoice(actor!, body, key))

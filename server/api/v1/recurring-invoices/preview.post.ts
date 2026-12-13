import { routes } from '../../../contracts/routes'
import { previewRecurringInvoice } from '../../../services/accounting/recurring-invoices'

export default defineApi(routes.previewRecurringInvoice, ({ actor, body }) => previewRecurringInvoice(actor!, body))

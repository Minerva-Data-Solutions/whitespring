import { routes } from '../../../contracts/routes'
import { getRecurringInvoice } from '../../../services/accounting/recurring-invoices'

export default defineApi(routes.getRecurringInvoice, ({ actor, params }) => getRecurringInvoice(actor!, params.id))

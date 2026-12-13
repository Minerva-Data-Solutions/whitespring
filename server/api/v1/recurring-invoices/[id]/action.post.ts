import { routes } from '../../../../contracts/routes'
import { actRecurringInvoice } from '../../../../services/accounting/recurring-invoices'

export default defineApi(routes.actRecurringInvoice, ({ actor, params, body, key }) => actRecurringInvoice(actor!, params.id, body, key))

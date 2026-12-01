import { routes } from '../../../contracts/routes'
import { createInvoice } from '../../../services/accounting/invoices'

export default defineApi(routes.createInvoice, ({ actor, body, key }) => createInvoice(actor!, body, key))

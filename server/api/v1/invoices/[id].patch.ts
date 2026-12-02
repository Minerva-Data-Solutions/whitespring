import { routes } from '../../../contracts/routes'
import { updateInvoice } from '../../../services/accounting/invoices'

export default defineApi(routes.updateInvoice, ({ actor, params, body }) => updateInvoice(actor!, params.id, body))

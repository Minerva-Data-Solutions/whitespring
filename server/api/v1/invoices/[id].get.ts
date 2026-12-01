import { routes } from '../../../contracts/routes'
import { getInvoice } from '../../../services/accounting/invoices'

export default defineApi(routes.getInvoice, ({ actor, params }) => getInvoice(actor!, params.id))

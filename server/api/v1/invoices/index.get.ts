import { routes } from '../../../contracts/routes'
import { listInvoices } from '../../../services/accounting/invoices'

export default defineApi(routes.listInvoices, ({ actor, query }) => listInvoices(actor!, query))

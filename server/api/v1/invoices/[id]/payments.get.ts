import { routes } from '../../../../contracts/routes'
import { listInvoicePayments } from '../../../../services/accounting/payments'

export default defineApi(routes.listInvoicePayments, ({ actor, params }) => listInvoicePayments(actor!, params.id))

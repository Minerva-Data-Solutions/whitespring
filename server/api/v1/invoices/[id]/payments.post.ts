import { routes } from '../../../../contracts/routes'
import { createInvoicePayment } from '../../../../services/accounting/payments'

export default defineApi(routes.createInvoicePayment, ({ actor, params, body, key }) => createInvoicePayment(actor!, params.id, body, key))

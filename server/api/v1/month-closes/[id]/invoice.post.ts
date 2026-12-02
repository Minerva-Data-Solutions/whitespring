import { routes } from '../../../../contracts/routes'
import { invoiceMonthClose } from '../../../../services/accounting/month-close-invoice'

export default defineApi(routes.invoiceMonthClose, ({ actor, params, key }) => invoiceMonthClose(actor!, params.id, key))

import { routes } from '../../../../contracts/routes'
import { sendInvoice } from '../../../../services/accounting/send'

export default defineApi(routes.sendInvoice, ({ actor, params, body, key }) => sendInvoice(actor!, params.id, body, key))

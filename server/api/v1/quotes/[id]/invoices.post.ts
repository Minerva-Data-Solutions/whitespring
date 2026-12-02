import { routes } from '../../../../contracts/routes'
import { createQuoteInvoice } from '../../../../services/accounting/quote-billing'

export default defineApi(routes.createQuoteInvoice, ({ actor, params, body, key }) => createQuoteInvoice(actor!, params.id, body, key))

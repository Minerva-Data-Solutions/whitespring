import { routes } from '../../../../contracts/routes'
import { sendQuote } from '../../../../services/accounting/quote-actions'

export default defineApi(routes.sendQuote, ({ actor, params, body, key }) => sendQuote(actor!, params.id, body, key))

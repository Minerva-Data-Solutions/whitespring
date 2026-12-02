import { routes } from '../../../../contracts/routes'
import { acceptQuote } from '../../../../services/accounting/quote-actions'

export default defineApi(routes.acceptQuote, ({ actor, params, body, key }) => acceptQuote(actor!, params.id, body, key))

import { routes } from '../../../../contracts/routes'
import { rejectQuote } from '../../../../services/accounting/quote-actions'

export default defineApi(routes.rejectQuote, ({ actor, params, body }) => rejectQuote(actor!, params.id, body))

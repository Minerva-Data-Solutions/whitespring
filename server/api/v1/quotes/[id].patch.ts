import { routes } from '../../../contracts/routes'
import { updateQuote } from '../../../services/accounting/quotes'

export default defineApi(routes.updateQuote, ({ actor, params, body }) => updateQuote(actor!, params.id, body))

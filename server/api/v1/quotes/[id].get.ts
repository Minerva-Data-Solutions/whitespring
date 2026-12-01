import { routes } from '../../../contracts/routes'
import { getQuote } from '../../../services/accounting/quotes'

export default defineApi(routes.getQuote, ({ actor, params }) => getQuote(actor!, params.id))

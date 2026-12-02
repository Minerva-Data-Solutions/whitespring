import { routes } from '../../../contracts/routes'
import { createQuote } from '../../../services/accounting/quotes'

export default defineApi(routes.createQuote, ({ actor, body, key }) => createQuote(actor!, body, key))

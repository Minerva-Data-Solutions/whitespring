import { routes } from '../../../contracts/routes'
import { listQuotes } from '../../../services/accounting/quotes'

export default defineApi(routes.listQuotes, ({ actor, query }) => listQuotes(actor!, query))

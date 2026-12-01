import { routes } from '../../../../contracts/routes'
import { listQuoteRevisions } from '../../../../services/accounting/quotes'

export default defineApi(routes.listQuoteRevisions, ({ actor, params }) => listQuoteRevisions(actor!, params.id))

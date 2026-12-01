import { routes } from '../../../../contracts/routes'
import { suggestQuoteLines } from '../../../../services/accounting/suggest'

export default defineApi(routes.suggestQuoteLines, ({ actor, params }) => suggestQuoteLines(actor!, params.id))

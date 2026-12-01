import { routes } from '../../../../contracts/routes'
import { getQuoteMailDraft } from '../../../../services/accounting/quote-actions'

export default defineApi(routes.getQuoteMailDraft, ({ actor, params }) => getQuoteMailDraft(actor!, params.id))

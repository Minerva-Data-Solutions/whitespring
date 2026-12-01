import { routes } from '../../../../contracts/routes'
import { createShareLink } from '../../../../services/accounting/share-links'

export default defineApi(routes.createQuoteShareLink, ({ actor, params, body }) => createShareLink(actor!, 'quote', params.id, body))

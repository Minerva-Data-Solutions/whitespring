import { routes } from '../../../../contracts/routes'
import { listShareLinks } from '../../../../services/accounting/share-links'

export default defineApi(routes.listQuoteShareLinks, ({ actor, params }) => listShareLinks(actor!, 'quote', params.id))

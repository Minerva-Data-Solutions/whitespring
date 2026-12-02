import { routes } from '../../../../contracts/routes'
import { createShareLink } from '../../../../services/accounting/share-links'

export default defineApi(routes.createInvoiceShareLink, ({ actor, params, body }) => createShareLink(actor!, 'invoice', params.id, body))

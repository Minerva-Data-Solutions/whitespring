import { routes } from '../../../../contracts/routes'
import { listShareLinks } from '../../../../services/accounting/share-links'

export default defineApi(routes.listInvoiceShareLinks, ({ actor, params }) => listShareLinks(actor!, 'invoice', params.id))

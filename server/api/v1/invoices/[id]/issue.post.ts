import { routes } from '../../../../contracts/routes'
import { issueInvoice } from '../../../../services/accounting/issue'

export default defineApi(routes.issueInvoice, ({ actor, params, body, key }) => issueInvoice(actor!, params.id, body, key))

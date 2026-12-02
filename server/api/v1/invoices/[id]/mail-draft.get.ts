import { routes } from '../../../../contracts/routes'
import { getInvoiceMailDraft } from '../../../../services/accounting/send'

export default defineApi(routes.getInvoiceMailDraft, ({ actor, params }) => getInvoiceMailDraft(actor!, params.id))

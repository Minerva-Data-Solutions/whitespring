import { routes } from '../../../../../contracts/routes'
import { previewCreditNote } from '../../../../../services/accounting/issue'

export default defineApi(routes.previewCreditNote, ({ actor, params, body }) => previewCreditNote(actor!, params.id, body))

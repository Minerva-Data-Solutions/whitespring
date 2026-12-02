import { routes } from '../../../../contracts/routes'
import { createCreditNote } from '../../../../services/accounting/issue'

export default defineApi(routes.createCreditNote, ({ actor, params, body, key }) => createCreditNote(actor!, params.id, body, key))

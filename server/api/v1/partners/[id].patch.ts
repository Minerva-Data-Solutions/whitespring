import { routes } from '../../../contracts/routes'
import { updatePartner } from '../../../services/accounting/partners'

export default defineApi(routes.updatePartner, ({ actor, params, body }) => updatePartner(actor!, params.id, body))

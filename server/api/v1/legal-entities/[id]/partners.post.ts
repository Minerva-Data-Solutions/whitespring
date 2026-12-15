import { routes } from '../../../../contracts/routes'
import { createPartner } from '../../../../services/accounting/partners'

export default defineApi(routes.createPartner, ({ actor, params, body, key }) => createPartner(actor!, params.id, body, key))

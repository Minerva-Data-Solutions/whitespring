import { routes } from '../../../contracts/routes'
import { updateSupplier } from '../../../services/accounting/suppliers'

export default defineApi(routes.updateSupplier, ({ actor, params, body }) => updateSupplier(actor!, params.id, body))

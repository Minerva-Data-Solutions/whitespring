import { routes } from '../../../contracts/routes'
import { getSupplier } from '../../../services/accounting/suppliers'

export default defineApi(routes.getSupplier, ({ actor, params }) => getSupplier(actor!, params.id))

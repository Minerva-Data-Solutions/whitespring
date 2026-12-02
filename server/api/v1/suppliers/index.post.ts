import { routes } from '../../../contracts/routes'
import { createSupplier } from '../../../services/accounting/suppliers'

export default defineApi(routes.createSupplier, ({ actor, body, key }) => createSupplier(actor!, body, key))

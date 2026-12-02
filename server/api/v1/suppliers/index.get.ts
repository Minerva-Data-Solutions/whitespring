import { routes } from '../../../contracts/routes'
import { listSuppliers } from '../../../services/accounting/suppliers'

export default defineApi(routes.listSuppliers, ({ actor, query }) => listSuppliers(actor!, query))

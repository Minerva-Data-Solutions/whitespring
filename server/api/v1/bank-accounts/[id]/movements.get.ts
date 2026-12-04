import { routes } from '../../../../contracts/routes'
import { listAccountMovements } from '../../../../services/accounting/treasury'

export default defineApi(routes.listAccountMovements, ({ actor, params, query }) => listAccountMovements(actor!, params.id, query))

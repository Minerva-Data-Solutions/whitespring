import { routes } from '../../../../contracts/routes'
import { listEmployees } from '../../../../services/accounting/employees'

export default defineApi(routes.listEmployees, ({ actor, params, query }) => listEmployees(actor!, params.id, query))

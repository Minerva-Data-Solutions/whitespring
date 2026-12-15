import { routes } from '../../../contracts/routes'
import { updateEmployee } from '../../../services/accounting/employees'

export default defineApi(routes.updateEmployee, ({ actor, params, body }) => updateEmployee(actor!, params.id, body))

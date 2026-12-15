import { routes } from '../../../../contracts/routes'
import { createEmployee } from '../../../../services/accounting/employees'

export default defineApi(routes.createEmployee, ({ actor, params, body, key }) => createEmployee(actor!, params.id, body, key))

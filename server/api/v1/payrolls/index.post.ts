import { routes } from '../../../contracts/routes'
import { createPayroll } from '../../../services/accounting/payroll'

export default defineApi(routes.createPayroll, ({ actor, body, key }) => createPayroll(actor!, body, key))

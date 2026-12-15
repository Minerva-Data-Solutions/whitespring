import { routes } from '../../../contracts/routes'
import { getPayroll } from '../../../services/accounting/payroll'

export default defineApi(routes.getPayroll, ({ actor, params }) => getPayroll(actor!, params.id))

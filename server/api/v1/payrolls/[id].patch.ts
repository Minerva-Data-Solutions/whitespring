import { routes } from '../../../contracts/routes'
import { updatePayroll } from '../../../services/accounting/payroll'

export default defineApi(routes.updatePayroll, ({ actor, params, body }) => updatePayroll(actor!, params.id, body))

import { routes } from '../../../contracts/routes'
import { deletePayroll } from '../../../services/accounting/payroll'

export default defineApi(routes.deletePayroll, ({ actor, params }) => deletePayroll(actor!, params.id))

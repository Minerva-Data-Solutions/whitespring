import { routes } from '../../../../contracts/routes'
import { getPayrollSettings } from '../../../../services/accounting/payroll'

export default defineApi(routes.getPayrollSettings, ({ actor, params }) => getPayrollSettings(actor!, params.id))

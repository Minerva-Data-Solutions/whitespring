import { routes } from '../../../../contracts/routes'
import { setPayrollSettings } from '../../../../services/accounting/payroll'

export default defineApi(routes.setPayrollSettings, ({ actor, params, body }) => setPayrollSettings(actor!, params.id, body))

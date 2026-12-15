import { routes } from '../../../contracts/routes'
import { previewPayroll } from '../../../services/accounting/payroll'

export default defineApi(routes.previewPayroll, ({ actor, body }) => previewPayroll(actor!, body))

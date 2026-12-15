import { routes } from '../../../contracts/routes'
import { listPayrolls } from '../../../services/accounting/payroll'

export default defineApi(routes.listPayrolls, ({ actor, query }) => listPayrolls(actor!, query))

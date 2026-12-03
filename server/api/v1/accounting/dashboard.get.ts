import { routes } from '../../../contracts/routes'
import { accountingDashboard } from '../../../services/accounting/dashboard'

export default defineApi(routes.accountingDashboard, ({ actor, query }) => accountingDashboard(actor!, query))

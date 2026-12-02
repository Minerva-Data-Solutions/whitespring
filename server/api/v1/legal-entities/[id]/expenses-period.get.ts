import { routes } from '../../../../contracts/routes'
import { getExpensesPeriod } from '../../../../services/accounting/expenses-period'

export default defineApi(routes.getExpensesPeriod, ({ actor, params }) => getExpensesPeriod(actor!, params.id))

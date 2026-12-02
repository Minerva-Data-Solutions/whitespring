import { routes } from '../../../../contracts/routes'
import { setExpensesPeriod } from '../../../../services/accounting/expenses-period'

export default defineApi(routes.setExpensesPeriod, ({ actor, params, body }) => setExpensesPeriod(actor!, params.id, body))

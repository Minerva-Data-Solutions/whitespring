import { routes } from '../../../../contracts/routes'
import { restoreExpense } from '../../../../services/accounting/expenses'

export default defineApi(routes.restoreExpense, ({ actor, params, body }) => restoreExpense(actor!, params.id, body))

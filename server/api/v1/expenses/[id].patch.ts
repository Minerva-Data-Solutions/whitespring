import { routes } from '../../../contracts/routes'
import { updateExpense } from '../../../services/accounting/expenses'

export default defineApi(routes.updateExpense, ({ actor, params, body }) => updateExpense(actor!, params.id, body))

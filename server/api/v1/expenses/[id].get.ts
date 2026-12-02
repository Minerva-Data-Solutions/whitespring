import { routes } from '../../../contracts/routes'
import { getExpense } from '../../../services/accounting/expenses'

export default defineApi(routes.getExpense, ({ actor, params }) => getExpense(actor!, params.id))

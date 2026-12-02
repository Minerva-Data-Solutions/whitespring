import { routes } from '../../../contracts/routes'
import { getRecurringExpense } from '../../../services/accounting/recurring'

export default defineApi(routes.getRecurringExpense, ({ actor, params }) => getRecurringExpense(actor!, params.id))

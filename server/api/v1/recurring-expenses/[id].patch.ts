import { routes } from '../../../contracts/routes'
import { updateRecurringExpense } from '../../../services/accounting/recurring'

export default defineApi(routes.updateRecurringExpense, ({ actor, params, body }) => updateRecurringExpense(actor!, params.id, body))

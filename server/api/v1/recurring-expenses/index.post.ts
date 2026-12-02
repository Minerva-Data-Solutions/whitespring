import { routes } from '../../../contracts/routes'
import { createRecurringExpense } from '../../../services/accounting/recurring'

export default defineApi(routes.createRecurringExpense, ({ actor, body, key }) => createRecurringExpense(actor!, body, key))

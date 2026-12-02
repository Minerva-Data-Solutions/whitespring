import { routes } from '../../../contracts/routes'
import { createExpense } from '../../../services/accounting/expenses'

export default defineApi(routes.createExpense, ({ actor, body, key }) => createExpense(actor!, body, key))

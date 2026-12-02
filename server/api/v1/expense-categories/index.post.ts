import { routes } from '../../../contracts/routes'
import { createExpenseCategory } from '../../../services/accounting/expense-categories'

export default defineApi(routes.createExpenseCategory, ({ actor, body, key }) => createExpenseCategory(actor!, body, key))

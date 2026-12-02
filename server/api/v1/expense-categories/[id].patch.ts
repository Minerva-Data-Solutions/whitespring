import { routes } from '../../../contracts/routes'
import { updateExpenseCategory } from '../../../services/accounting/expense-categories'

export default defineApi(routes.updateExpenseCategory, ({ actor, params, body }) => updateExpenseCategory(actor!, params.id, body))

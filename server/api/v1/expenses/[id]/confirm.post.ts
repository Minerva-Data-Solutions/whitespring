import { routes } from '../../../../contracts/routes'
import { confirmExpense } from '../../../../services/accounting/expenses'

export default defineApi(routes.confirmExpense, ({ actor, params, body, key }) => confirmExpense(actor!, params.id, body, key))

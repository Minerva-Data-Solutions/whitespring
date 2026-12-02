import { routes } from '../../../../contracts/routes'
import { payExpense } from '../../../../services/accounting/expenses'

export default defineApi(routes.payExpense, ({ actor, params, body, key }) => payExpense(actor!, params.id, body, key))

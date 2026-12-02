import { routes } from '../../../../contracts/routes'
import { reviewExpense } from '../../../../services/accounting/expenses'

export default defineApi(routes.reviewExpense, ({ actor, params, body }) => reviewExpense(actor!, params.id, body))

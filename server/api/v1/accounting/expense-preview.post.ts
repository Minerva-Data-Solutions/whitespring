import { routes } from '../../../contracts/routes'
import { previewExpense } from '../../../services/accounting/expenses'

export default defineApi(routes.previewExpense, ({ actor, body }) => previewExpense(actor!, body))

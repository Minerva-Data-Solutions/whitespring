import { routes } from '../../../../contracts/routes'
import { archiveExpense } from '../../../../services/accounting/expenses'

export default defineApi(routes.archiveExpense, ({ actor, params, body }) => archiveExpense(actor!, params.id, body))

import { routes } from '../../../../contracts/routes'
import { unpayExpense } from '../../../../services/accounting/expenses'

export default defineApi(routes.unpayExpense, ({ actor, params, query }) => unpayExpense(actor!, params.id, query))

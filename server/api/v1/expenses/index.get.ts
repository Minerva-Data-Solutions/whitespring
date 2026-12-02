import { routes } from '../../../contracts/routes'
import { listExpenses } from '../../../services/accounting/expenses'

export default defineApi(routes.listExpenses, ({ actor, query }) => listExpenses(actor!, query))
